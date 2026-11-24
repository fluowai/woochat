import { createClient } from '@supabase/supabase-js';
import { ProspectingError } from './errors';

export type CnpjProvider =
  | 'auto'
  | 'brasilapi'
  | 'minhareceita'
  | 'opencnpj'
  | 'cnpja'
  | 'cnpjtoday'
  | 'receitaws';

export interface QsaMember {
  nome: string;
  qualificacao: string;
  pais_origem?: string;
  nome_representante_legal?: string;
  is_decisor: boolean;
}

export interface CnaeItem {
  codigo: string;
  descricao: string;
}

export interface EnrichedCompany {
  cnpj: string;
  razaoSocial: string;
  nomeFantasia?: string;
  cnaePrincipal?: string;
  cnaePrincipalDesc?: string;
  cnaesSecundarios: CnaeItem[];
  naturezaJuridica?: string;
  porte?: string;
  situacaoCadastral: string;
  dataAbertura?: string;
  capitalSocial: number;
  logradouro?: string;
  numero?: string;
  complemento?: string;
  bairro?: string;
  municipio?: string;
  uf?: string;
  cep?: string;
  telefone?: string;
  email?: string;
  qsa: QsaMember[];
  providerUsed?: string;
}

export interface FetchCnpjOptions {
  provider?: string;
  apiKey?: string;
  baseUrl?: string;
  forceRefresh?: boolean;
}

function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('Supabase credentials missing.');
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}

// Compliance guard: serialize CNPJ.Today calls in this process instead of
// rotating identities or attempting to bypass provider controls.
let cnpjTodayQueue: Promise<void> = Promise.resolve();
let cnpjTodayLastRequest = 0;
async function waitForCnpjTodaySlot(): Promise<void> {
  const previous = cnpjTodayQueue;
  let release!: () => void;
  cnpjTodayQueue = new Promise<void>((resolve) => { release = resolve; });
  await previous;
  const waitMs = Math.max(0, 1000 - (Date.now() - cnpjTodayLastRequest));
  if (waitMs > 0) await new Promise((resolve) => setTimeout(resolve, waitMs));
  cnpjTodayLastRequest = Date.now();
  release();
}

export function cleanCnpj(raw: string): string {
  const digits = (raw || '').replace(/\D/g, '');
  if (!digits || digits.length > 14) return digits;
  return digits.padStart(14, '0').slice(-14);
}

export function formatCnpj(clean: string): string {
  if (clean.length !== 14) return clean;
  return `${clean.slice(0, 2)}.${clean.slice(2, 5)}.${clean.slice(5, 8)}/${clean.slice(8, 12)}-${clean.slice(12)}`;
}

/**
 * Identify if a QSA qualification represents an executive decision maker.
 */
export function isDecisionMaker(qualificacao: string): boolean {
  const q = (qualificacao || '').toLowerCase();
  return (
    q.includes('administrador') ||
    q.includes('diretor') ||
    q.includes('presidente') ||
    q.includes('gerente') ||
    q.includes('socio-administrador') ||
    q.includes('sócio-administrador') ||
    q.includes('titular')
  );
}

function parseBrasilApiLike(
  cnpjClean: string,
  data: Record<string, unknown>,
  providerLabel: string
): EnrichedCompany {
  const rawQsa = Array.isArray(data.qsa) ? (data.qsa as Array<Record<string, unknown>>) : [];
  const qsa: QsaMember[] = rawQsa.map((m) => {
    const qual = String(m.qualificacao_socio || m.qualificacao || m.codigo_qualificacao_socio || '');
    return {
      nome: String(m.nome_socio || m.nome || ''),
      qualificacao: qual,
      pais_origem: m.pais ? String(m.pais) : undefined,
      nome_representante_legal: m.nome_representante_legal ? String(m.nome_representante_legal) : undefined,
      is_decisor: isDecisionMaker(qual),
    };
  });

  const rawCnaes = Array.isArray(data.cnaes_secundarios)
    ? (data.cnaes_secundarios as Array<Record<string, unknown>>)
    : [];
  const cnaesSec: CnaeItem[] = rawCnaes.map((c) => ({
    codigo: String(c.codigo || ''),
    descricao: String(c.descricao || ''),
  }));

  const phone = [data.ddd_telefone_1, data.ddd_telefone_2, data.telefone]
    .map((v) => String(v || '').trim())
    .find(Boolean);

  return {
    cnpj: cnpjClean,
    razaoSocial: String(data.razao_social || data.nome || ''),
    nomeFantasia: data.nome_fantasia ? String(data.nome_fantasia) : undefined,
    cnaePrincipal: data.cnae_fiscal ? String(data.cnae_fiscal) : undefined,
    cnaePrincipalDesc: data.cnae_fiscal_descricao ? String(data.cnae_fiscal_descricao) : undefined,
    cnaesSecundarios: cnaesSec,
    naturezaJuridica: data.natureza_juridica ? String(data.natureza_juridica) : undefined,
    porte: String(data.descricao_porte || data.porte || '') || undefined,
    situacaoCadastral: String(data.descricao_situacao_cadastral || data.situacao_cadastral || 'ATIVA'),
    dataAbertura: data.data_inicio_atividade ? String(data.data_inicio_atividade) : undefined,
    capitalSocial: Number(data.capital_social || 0) || 0,
    logradouro: data.logradouro ? String(data.logradouro) : undefined,
    numero: data.numero ? String(data.numero) : undefined,
    complemento: data.complemento ? String(data.complemento) : undefined,
    bairro: data.bairro ? String(data.bairro) : undefined,
    municipio: data.municipio ? String(data.municipio) : undefined,
    uf: data.uf ? String(data.uf) : undefined,
    cep: data.cep ? String(data.cep) : undefined,
    telefone: phone || undefined,
    email: data.email ? String(data.email) : undefined,
    qsa,
    providerUsed: providerLabel,
  };
}

async function fetchFromBrasilApi(cnpjClean: string): Promise<EnrichedCompany> {
  const url = `https://brasilapi.com.br/api/cnpj/v1/${cnpjClean}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
  if (!res.ok) {
    if (res.status === 404) {
      throw new ProspectingError(`CNPJ ${formatCnpj(cnpjClean)} não encontrado.`, 404);
    }
    throw new ProspectingError(`BrasilAPI retornou HTTP ${res.status}`, res.status === 429 ? 429 : 502);
  }
  const data = (await res.json()) as Record<string, unknown>;
  return parseBrasilApiLike(cnpjClean, data, 'brasilapi');
}

async function fetchFromMinhaReceita(cnpjClean: string, baseUrl?: string): Promise<EnrichedCompany> {
  const host = (baseUrl || process.env.MINHA_RECEITA_URL || 'https://minhareceita.org').replace(/\/+$/, '');
  const url = `${host}/${cnpjClean}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
  if (!res.ok) {
    if (res.status === 404) {
      throw new ProspectingError(`CNPJ ${formatCnpj(cnpjClean)} não encontrado na Minha Receita.`, 404);
    }
    throw new ProspectingError(`Minha Receita retornou HTTP ${res.status}`, res.status === 429 ? 429 : 502);
  }
  const data = (await res.json()) as Record<string, unknown>;
  return parseBrasilApiLike(cnpjClean, data, 'minhareceita');
}

async function fetchFromOpenCnpj(cnpjClean: string): Promise<EnrichedCompany> {
  const url = `https://api.opencnpj.org/${cnpjClean}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
  if (!res.ok) {
    if (res.status === 404) {
      throw new ProspectingError(`CNPJ ${formatCnpj(cnpjClean)} não encontrado no OpenCNPJ.`, 404);
    }
    throw new ProspectingError(`OpenCNPJ retornou HTTP ${res.status}`, res.status === 429 ? 429 : 502);
  }

  const data = (await res.json()) as Record<string, unknown>;
  const rawCnaes = Array.isArray(data.cnaes_secundarios)
    ? (data.cnaes_secundarios as Array<Record<string, unknown>>)
    : [];
  const rawQsa = Array.isArray(data.QSA || data.qsa)
    ? ((data.QSA || data.qsa) as Array<Record<string, unknown>>)
    : [];

  return {
    cnpj: cnpjClean,
    razaoSocial: String(data.razao_social || ''),
    nomeFantasia: data.nome_fantasia ? String(data.nome_fantasia) : undefined,
    cnaePrincipal: String(data.cnae_principal || data.cnae_fiscal || '') || undefined,
    cnaePrincipalDesc: String(data.cnae_principal_descricao || data.cnae_fiscal_descricao || '') || undefined,
    cnaesSecundarios: rawCnaes.map((c) => ({
      codigo: String(c.codigo || ''),
      descricao: String(c.descricao || ''),
    })),
    naturezaJuridica: data.natureza_juridica ? String(data.natureza_juridica) : undefined,
    porte: data.porte ? String(data.porte) : undefined,
    situacaoCadastral: String(data.situacao_cadastral || 'ATIVA').toUpperCase(),
    dataAbertura: data.data_inicio_atividade ? String(data.data_inicio_atividade) : undefined,
    capitalSocial: Number(data.capital_social || 0) || 0,
    logradouro: data.logradouro ? String(data.logradouro) : undefined,
    numero: data.numero ? String(data.numero) : undefined,
    complemento: data.complemento ? String(data.complemento) : undefined,
    bairro: data.bairro ? String(data.bairro) : undefined,
    municipio: data.municipio ? String(data.municipio) : undefined,
    uf: data.uf ? String(data.uf) : undefined,
    cep: data.cep ? String(data.cep) : undefined,
    telefone: String(data.ddd_telefone_1 || data.telefone || '').trim() || undefined,
    email: data.email ? String(data.email) : undefined,
    qsa: rawQsa.map((m) => {
      const qual = String(m.qualificacao_socio || m.qualificacao || '');
      return {
        nome: String(m.nome_socio || m.nome || ''),
        qualificacao: qual,
        is_decisor: isDecisionMaker(qual),
      };
    }),
    providerUsed: 'opencnpj',
  };
}

async function fetchFromCnpjToday(cnpjClean: string, apiKey?: string): Promise<EnrichedCompany> {
  await waitForCnpjTodaySlot();
  const token = apiKey || process.env.CNPJ_TODAY_API_KEY;
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`https://cnpj.today/v1/cnpj/${cnpjClean}`, {
    headers,
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) {
    if (res.status === 404) {
      throw new ProspectingError(`CNPJ ${formatCnpj(cnpjClean)} não encontrado no CNPJ.Today.`, 404);
    }
    if (res.status === 429) {
      const retryAfter = res.headers.get('retry-after');
      throw new ProspectingError(`CNPJ.Today limitou a consulta${retryAfter ? `; tente novamente em ${retryAfter}s` : '.'}`, 429);
    }
    throw new ProspectingError(`CNPJ.Today retornou HTTP ${res.status}`, 502);
  }

  const data = (await res.json()) as Record<string, unknown>;
  const status = String(data.status || data.situacao_cadastral || 'ATIVA').toUpperCase();
  const address = (data.endereco || data.address || {}) as Record<string, unknown>;
  return {
    cnpj: cnpjClean,
    razaoSocial: String(data.razao_social || data.nome || ''),
    nomeFantasia: data.nome_fantasia ? String(data.nome_fantasia) : undefined,
    cnaePrincipal: data.cnae_principal ? String(data.cnae_principal) : undefined,
    cnaePrincipalDesc: data.cnae_principal_descricao ? String(data.cnae_principal_descricao) : undefined,
    cnaesSecundarios: [],
    naturezaJuridica: data.natureza_juridica ? String(data.natureza_juridica) : undefined,
    porte: data.porte ? String(data.porte) : undefined,
    situacaoCadastral: status,
    dataAbertura: data.data_inicio_atividade ? String(data.data_inicio_atividade) : undefined,
    capitalSocial: Number(data.capital_social || 0) || 0,
    logradouro: String(address.logradouro || address.street || '') || undefined,
    numero: String(address.numero || address.number || '') || undefined,
    bairro: String(address.bairro || address.district || '') || undefined,
    municipio: String(address.municipio || address.city || data.municipio || '') || undefined,
    uf: String(address.uf || address.state || data.uf || '') || undefined,
    cep: String(address.cep || address.zip || '') || undefined,
    telefone: data.telefone ? String(data.telefone) : undefined,
    email: data.email ? String(data.email) : undefined,
    qsa: [],
    providerUsed: 'cnpjtoday',
  };
}

async function fetchFromCnpja(cnpjClean: string, apiKey?: string): Promise<EnrichedCompany> {
  const endpoint = apiKey
    ? `https://api.cnpja.com/office/${cnpjClean}`
    : `https://open.cnpja.com/office/${cnpjClean}`;
  const headers: Record<string, string> = {};
  if (apiKey) headers['Authorization'] = apiKey;

  const res = await fetch(endpoint, { headers, signal: AbortSignal.timeout(10000) });
  if (!res.ok) {
    if (res.status === 404) {
      throw new ProspectingError(`CNPJ ${formatCnpj(cnpjClean)} não encontrado no CNPJá.`, 404);
    }
    throw new ProspectingError(`CNPJá retornou HTTP ${res.status}`, res.status === 429 ? 429 : 502);
  }

  const data = (await res.json()) as Record<string, unknown>;
  const company = (data.company as Record<string, unknown>) || {};
  const address = (data.address as Record<string, unknown>) || {};
  const statusObj = (data.status as Record<string, unknown>) || {};
  const mainActivity = (data.mainActivity as Record<string, unknown>) || {};
  const sideActivities = Array.isArray(data.sideActivities)
    ? (data.sideActivities as Array<Record<string, unknown>>)
    : [];
  const phones = Array.isArray(data.phones) ? (data.phones as Array<Record<string, unknown>>) : [];
  const emails = Array.isArray(data.emails) ? (data.emails as Array<Record<string, unknown>>) : [];
  const members = Array.isArray(company.members || data.members)
    ? ((company.members || data.members) as Array<Record<string, unknown>>)
    : [];

  const firstPhone = phones[0]
    ? `${String(phones[0].area || '')}${String(phones[0].number || '')}`.trim()
    : undefined;
  const firstEmail = emails[0]?.address ? String(emails[0].address) : undefined;
  const nature = (company.nature as Record<string, unknown>) || {};
  const size = (company.size as Record<string, unknown>) || {};

  return {
    cnpj: cnpjClean,
    razaoSocial: String(company.name || data.alias || ''),
    nomeFantasia: data.alias ? String(data.alias) : undefined,
    cnaePrincipal: mainActivity.id ? String(mainActivity.id) : undefined,
    cnaePrincipalDesc: mainActivity.text ? String(mainActivity.text) : undefined,
    cnaesSecundarios: sideActivities.map((c) => ({
      codigo: String(c.id || ''),
      descricao: String(c.text || ''),
    })),
    naturezaJuridica: nature.text ? String(nature.text) : undefined,
    porte: String(size.acronym || size.text || '') || undefined,
    situacaoCadastral: String(statusObj.text || 'ATIVA').toUpperCase(),
    dataAbertura: data.founded ? String(data.founded) : undefined,
    capitalSocial: Number(company.equity || 0) || 0,
    logradouro: address.street ? String(address.street) : undefined,
    numero: address.number ? String(address.number) : undefined,
    complemento: address.details ? String(address.details) : undefined,
    bairro: address.district ? String(address.district) : undefined,
    municipio: address.city ? String(address.city) : undefined,
    uf: address.state ? String(address.state) : undefined,
    cep: address.zip ? String(address.zip) : undefined,
    telefone: firstPhone || undefined,
    email: firstEmail || undefined,
    qsa: members.map((m) => {
      const role = (m.role as Record<string, unknown>) || {};
      const person = (m.person as Record<string, unknown>) || {};
      const qual = String(role.text || '');
      return {
        nome: String(person.name || ''),
        qualificacao: qual,
        is_decisor: isDecisionMaker(qual),
      };
    }),
    providerUsed: 'cnpja',
  };
}

async function fetchFromReceitaWs(cnpjClean: string, apiKey?: string): Promise<EnrichedCompany> {
  const url = `https://www.receitaws.com.br/v1/cnpj/${cnpjClean}`;
  const headers: Record<string, string> = {};
  if (apiKey) headers['Authorization'] = `Bearer ${apiKey}`;

  const res = await fetch(url, { headers, signal: AbortSignal.timeout(10000) });
  if (!res.ok) {
    if (res.status === 404) {
      throw new ProspectingError(`CNPJ ${formatCnpj(cnpjClean)} não encontrado na ReceitaWS.`, 404);
    }
    throw new ProspectingError(`ReceitaWS retornou HTTP ${res.status}`, res.status === 429 ? 429 : 502);
  }
  const data = await res.json();
  if (data.status === 'ERROR') {
    throw new ProspectingError(data.message || 'CNPJ não encontrado na Receita', 404);
  }

  const qsa: QsaMember[] = (data.qsa || []).map((m: Record<string, string>) => ({
    nome: m.nome,
    qualificacao: m.qual,
    is_decisor: isDecisionMaker(m.qual),
  }));

  const cnaesSec: CnaeItem[] = (data.atividades_secundarias || []).map((c: Record<string, string>) => ({
    codigo: c.code,
    descricao: c.text,
  }));

  return {
    cnpj: cnpjClean,
    razaoSocial: data.nome,
    nomeFantasia: data.fantasia || undefined,
    cnaePrincipal: data.atividade_principal?.[0]?.code,
    cnaePrincipalDesc: data.atividade_principal?.[0]?.text,
    cnaesSecundarios: cnaesSec,
    naturezaJuridica: data.natureza_juridica,
    porte: data.porte,
    situacaoCadastral: data.situacao || 'ATIVA',
    dataAbertura: data.abertura,
    capitalSocial: parseFloat(data.capital_social || '0') || 0,
    logradouro: data.logradouro,
    numero: data.numero,
    complemento: data.complemento,
    bairro: data.bairro,
    municipio: data.municipio,
    uf: data.uf,
    cep: data.cep,
    telefone: data.telefone,
    email: data.email,
    qsa,
    providerUsed: 'receitaws',
  };
}

/**
 * Fetch and normalize company data from BrasilAPI, Minha Receita, OpenCNPJ, CNPJá, or ReceitaWS.
 * When `provider` is omitted or `'auto'`, automatically cascades through all free Receita Federal
 * public bases starting with BrasilAPI.
 */
export async function fetchCnpjOnline(
  cnpjClean: string,
  options: FetchCnpjOptions = {}
): Promise<EnrichedCompany> {
  const provider = (options.provider || 'auto').toLowerCase();

  if (provider === 'brasilapi') return fetchFromBrasilApi(cnpjClean);
  if (provider === 'minhareceita') return fetchFromMinhaReceita(cnpjClean, options.baseUrl);
  if (provider === 'opencnpj') return fetchFromOpenCnpj(cnpjClean);
  if (provider === 'cnpjtoday') return fetchFromCnpjToday(cnpjClean, options.apiKey);
  if (provider === 'cnpja' || provider === 'cnpjws') return fetchFromCnpja(cnpjClean, options.apiKey);
  if (provider === 'receitaws') return fetchFromReceitaWs(cnpjClean, options.apiKey);

  // 'auto': free cascade across Receita Federal open-data providers
  const attempts: Array<() => Promise<EnrichedCompany>> = [
    ...(process.env.CNPJ_TODAY_API_KEY ? [() => fetchFromCnpjToday(cnpjClean)] : []),
    () => fetchFromBrasilApi(cnpjClean),
    () => fetchFromMinhaReceita(cnpjClean, options.baseUrl),
    () => fetchFromOpenCnpj(cnpjClean),
    () => fetchFromCnpja(cnpjClean),
    () => fetchFromReceitaWs(cnpjClean),
  ];

  let allNotFound = true;
  let lastError: unknown;

  for (const attempt of attempts) {
    try {
      return await attempt();
    } catch (err) {
      lastError = err;
      if (!(err instanceof ProspectingError && err.status === 404)) {
        allNotFound = false;
      }
    }
  }

  if (allNotFound) {
    throw new ProspectingError(
      `CNPJ ${formatCnpj(cnpjClean)} não encontrado nas bases da Receita Federal.`,
      404
    );
  }

  if (lastError instanceof ProspectingError) throw lastError;
  const msg = lastError instanceof Error ? lastError.message : String(lastError);
  throw new ProspectingError(`Falha ao consultar CNPJ nas bases da Receita Federal: ${msg}`, 502);
}

/**
 * Retrieve enriched company data, prioritizing local database cache (within 30 days).
 */
export async function getOrEnrichCompany(
  accountId: string,
  rawCnpj: string,
  options?: FetchCnpjOptions
): Promise<EnrichedCompany> {
  const clean = cleanCnpj(rawCnpj);
  const supabase = getSupabaseAdmin();

  if (!options?.forceRefresh) {
    // Check local database cache
    const { data: cached } = await supabase
      .from('companies')
      .select('*')
      .eq('account_id', accountId)
      .eq('cnpj', clean)
      .maybeSingle();

    if (cached) {
      const updatedAt = new Date(cached.updated_at).getTime();
      const ageDays = (Date.now() - updatedAt) / (1000 * 60 * 60 * 24);

      if (ageDays < 30) {
        return {
          cnpj: cached.cnpj,
          razaoSocial: cached.razao_social,
          nomeFantasia: cached.nome_fantasia,
          cnaePrincipal: cached.cnae_principal,
          cnaePrincipalDesc: cached.cnae_principal_desc,
          cnaesSecundarios: (cached.cnaes_secundarios as CnaeItem[]) || [],
          naturezaJuridica: cached.natureza_juridica,
          porte: cached.porte,
          situacaoCadastral: cached.situacao_cadastral,
          dataAbertura: cached.data_abertura,
          capitalSocial: Number(cached.capital_social || 0),
          logradouro: cached.logradouro,
          numero: cached.numero,
          complemento: cached.complemento,
          bairro: cached.bairro,
          municipio: cached.municipio,
          uf: cached.uf,
          cep: cached.cep,
          telefone: cached.telefone,
          email: cached.email,
          qsa: (cached.qsa as QsaMember[]) || [],
          providerUsed: 'cache',
        };
      }
    }
  }

  // Fetch from online provider
  const enriched = await fetchCnpjOnline(clean, options);

  // Persist into companies table cache (best-effort)
  await supabase
    .from('companies')
    .upsert(
      {
        account_id: accountId,
        cnpj: clean,
        razao_social: enriched.razaoSocial,
        nome_fantasia: enriched.nomeFantasia,
        cnae_principal: enriched.cnaePrincipal,
        cnae_principal_desc: enriched.cnaePrincipalDesc,
        cnaes_secundarios: enriched.cnaesSecundarios,
        natureza_juridica: enriched.naturezaJuridica,
        porte: enriched.porte,
        situacao_cadastral: enriched.situacaoCadastral,
        data_abertura: enriched.dataAbertura ? new Date(enriched.dataAbertura).toISOString().slice(0, 10) : null,
        capital_social: enriched.capitalSocial,
        logradouro: enriched.logradouro,
        numero: enriched.numero,
        complemento: enriched.complemento,
        bairro: enriched.bairro,
        municipio: enriched.municipio,
        uf: enriched.uf,
        cep: enriched.cep,
        telefone: enriched.telefone,
        email: enriched.email,
        qsa: enriched.qsa,
      },
      { onConflict: 'account_id,cnpj' }
    )
    .then(() => {});

  return enriched;
}
