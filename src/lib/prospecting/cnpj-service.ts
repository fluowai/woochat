import { createClient } from '@supabase/supabase-js';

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
}

function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('Supabase credentials missing.');
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}

export function cleanCnpj(raw: string): string {
  return (raw || '').replace(/\D/g, '').padStart(14, '0').slice(-14);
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

/**
 * Fetch and normalize company data from BrasilAPI or ReceitaWS.
 */
export async function fetchCnpjOnline(
  cnpjClean: string,
  options: { provider?: string; apiKey?: string } = {}
): Promise<EnrichedCompany> {
  const provider = options.provider || 'brasilapi';

  if (provider === 'receitaws') {
    const url = `https://www.receitaws.com.br/v1/cnpj/${cnpjClean}`;
    const headers: Record<string, string> = {};
    if (options.apiKey) headers['Authorization'] = `Bearer ${options.apiKey}`;

    const res = await fetch(url, { headers, signal: AbortSignal.timeout(10000) });
    if (!res.ok) throw new Error(`ReceitaWS retornou HTTP ${res.status}`);
    const data = await res.json();
    if (data.status === 'ERROR') throw new Error(data.message || 'CNPJ não encontrado na Receita');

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
    };
  }

  // Default: BrasilAPI
  const url = `https://brasilapi.com.br/api/cnpj/v1/${cnpjClean}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
  if (!res.ok) {
    if (res.status === 404) throw new Error(`CNPJ ${formatCnpj(cnpjClean)} não encontrado.`);
    throw new Error(`BrasilAPI retornou HTTP ${res.status}`);
  }

  const data = await res.json();

  const qsa: QsaMember[] = (data.qsa || []).map((m: Record<string, string>) => ({
    nome: m.nome_socio || m.nome,
    qualificacao: m.qualificacao_socio || m.qualificacao,
    pais_origem: m.pais,
    nome_representante_legal: m.nome_representante_legal,
    is_decisor: isDecisionMaker(m.qualificacao_socio || m.qualificacao),
  }));

  const cnaesSec: CnaeItem[] = (data.cnaes_secundarios || []).map((c: Record<string, unknown>) => ({
    codigo: String(c.codigo || ''),
    descricao: String(c.descricao || ''),
  }));

  return {
    cnpj: cnpjClean,
    razaoSocial: data.razao_social,
    nomeFantasia: data.nome_fantasia || undefined,
    cnaePrincipal: String(data.cnae_fiscal || ''),
    cnaePrincipalDesc: data.cnae_fiscal_descricao,
    cnaesSecundarios: cnaesSec,
    naturezaJuridica: data.natureza_juridica,
    porte: data.porte,
    situacaoCadastral: data.descricao_situacao_cadastral || 'ATIVA',
    dataAbertura: data.data_inicio_atividade,
    capitalSocial: Number(data.capital_social || 0),
    logradouro: data.logradouro,
    numero: data.numero,
    complemento: data.complemento,
    bairro: data.bairro,
    municipio: data.municipio,
    uf: data.uf,
    cep: data.cep,
    telefone: data.ddd_telefone_1 || data.telefone,
    email: data.email,
    qsa,
  };
}

/**
 * Retrieve enriched company data, prioritizing local database cache (within 30 days).
 */
export async function getOrEnrichCompany(
  accountId: string,
  rawCnpj: string,
  options?: { forceRefresh?: boolean; provider?: string; apiKey?: string }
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
        };
      }
    }
  }

  // Fetch from online provider
  const enriched = await fetchCnpjOnline(clean, options);

  // Persist into companies table cache
  await supabase.from('companies').upsert(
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
  );

  return enriched;
}
