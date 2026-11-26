import { safeFetch, SsrfBlockedError } from '@/lib/net/ssrf-guard';
import { formatCnpj, isDecisionMaker } from './cnpj-service';
import { isLocalCnpjDbConfigured, searchLocalCnpjPostgres } from './cnpj-pg-service';
import { ProspectingError } from './errors';
import { resolveIbgeMunicipalityCode } from './ibge-municipios';
import {
  formatCurrencyBRL,
  normalizeDecisorRole,
  parseReceitaPhone,
  type RadarLeadResult,
  type RadarPartner,
  type RadarSearchParams,
  type RadarSearchResponse,
} from './radar-presets';

export * from './radar-presets';

export interface RadarTenantOptions {
  provider?: string;
  apiKey?: string;
  baseUrl?: string;
}

function normalizeCityText(value: string): string {
  return (value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function extractCnaeDigits(raw: string): string {
  const digits = String(raw || '').replace(/\D/g, '');
  return digits.length >= 4 && digits.length <= 7 ? digits : '';
}

function mapPorteFromMinhaReceita(codigoPorte: unknown, porteText: unknown): string {
  const code = Number(codigoPorte);
  if (code === 1) return 'ME';
  if (code === 3) return 'EPP';
  if (code === 5) return 'DEMAIS';
  const txt = String(porteText || '').toUpperCase();
  if (txt.includes('MICRO')) return 'ME';
  if (txt.includes('PEQUENO')) return 'EPP';
  if (txt.includes('DEMAIS')) return 'DEMAIS';
  return txt || 'ME';
}

function computeCutoffIso(days?: number): string | null {
  if (typeof days !== 'number' || !Number.isFinite(days) || days <= 0) return null;
  const dt = new Date();
  dt.setUTCHours(0, 0, 0, 0);
  dt.setUTCDate(dt.getUTCDate() - Math.floor(days));
  return dt.toISOString().slice(0, 10);
}

/**
 * BigQuery SQL Builder for Receita Federal public dataset.
 */
export function buildBigQuerySql(params: RadarSearchParams, limit: number): string {
  const rawCnaes =
    params.cnaes && params.cnaes.length > 0
      ? params.cnaes
      : params.cnae
        ? [params.cnae]
        : [];
  const cnaes = rawCnaes
    .map((c) => String(c).match(/^\s*(\d{4,7})/)?.[1] || '')
    .filter(Boolean)
    .slice(0, 50);

  const days =
    typeof params.days === 'number' && Number.isInteger(params.days) && params.days > 0
      ? Math.min(params.days, 3650)
      : 90;
  const safeLimit = Number.isInteger(limit) ? Math.min(Math.max(limit, 1), 100) : 25;
  const whereClauses: string[] = [];

  whereClauses.push(`e.situacao_cadastral = '02'`);
  whereClauses.push(`e.data_inicio_atividade >= DATE_SUB(CURRENT_DATE(), INTERVAL ${days} DAY)`);

  if (cnaes.length > 0) {
    const cnaesList = cnaes.map((c) => `'${c}'`).join(', ');
    whereClauses.push(`e.cnae_fiscal_principal IN (${cnaesList})`);
  }

  const uf = typeof params.uf === 'string' ? params.uf.trim().toUpperCase() : '';
  if (/^[A-Z]{2}$/.test(uf)) {
    whereClauses.push(`e.sigla_uf = '${uf}'`);
  }

  if (typeof params.minCapital === 'number' && Number.isFinite(params.minCapital) && params.minCapital > 0) {
    whereClauses.push(`m.capital_social >= ${Math.min(params.minCapital, 1e12)}`);
  }

  if (typeof params.maxCapital === 'number' && Number.isFinite(params.maxCapital) && params.maxCapital > 0) {
    whereClauses.push(`m.capital_social <= ${Math.min(params.maxCapital, 1e12)}`);
  }

  if (params.onlyCellPhone === true) {
    whereClauses.push(`(LENGTH(e.telefone_1) = 8 AND STARTS_WITH(e.telefone_1, '9'))`);
  }

  const whereString = whereClauses.join(' AND ');

  return `
    SELECT 
      e.cnpj,
      m.razao_social,
      e.nome_fantasia,
      e.cnae_fiscal_principal AS cnae_principal,
      e.sigla_uf AS uf,
      e.id_municipio,
      e.ddd_1,
      e.telefone_1,
      e.correio_eletronico AS email,
      e.data_inicio_atividade AS data_abertura,
      m.capital_social,
      m.porte,
      s.nome_socio,
      s.qualificacao_socio
    FROM \`basedosdados.br_me_cnpj.estabelecimento\` AS e
    JOIN \`basedosdados.br_me_cnpj.empresas\` AS m ON e.cnpj_basico = m.cnpj_basico
    LEFT JOIN \`basedosdados.br_me_cnpj.socios\` AS s ON e.cnpj_basico = s.cnpj_basico
    WHERE ${whereString}
    ORDER BY e.data_inicio_atividade DESC
    LIMIT ${safeLimit};
  `.trim();
}

function isDefaultMinhaReceitaHost(urlStr: string): boolean {
  try {
    return new URL(urlStr).hostname.toLowerCase() === 'minhareceita.org';
  } catch {
    return false;
  }
}

async function fetchMinhaReceitaPage(
  requestUrl: string,
  useSafeFetch: boolean
): Promise<Response> {
  const maxAttempts = 2;
  let lastError: unknown;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    if (attempt > 0) {
      await new Promise((r) => setTimeout(r, 500));
    }

    try {
      const init: RequestInit = {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'WooChat-Prospecting/1.0 (https://wootech.com.br)',
        },
        signal: AbortSignal.timeout(15000),
      };
      const res = useSafeFetch ? await safeFetch(requestUrl, init) : await fetch(requestUrl, init);
      if (res.status >= 500 && res.status <= 504 && attempt + 1 < maxAttempts) {
        lastError = new Error(`HTTP ${res.status}`);
        continue;
      }
      return res;
    } catch (err) {
      if (err instanceof SsrfBlockedError) throw err;
      lastError = err;
      if (attempt + 1 < maxAttempts) continue;
    }
  }

  throw lastError instanceof Error ? lastError : new Error(String(lastError));
}

/**
 * Query real Receita Federal open data via Minha Receita paginated API
 * (`https://minhareceita.org/?uf=...&cnae=...&municipio=...&limit=250`).
 */
export async function searchMinhaReceitaRadar(
  params: RadarSearchParams,
  options?: { baseUrl?: string }
): Promise<RadarSearchResponse> {
  const limit = Math.min(Math.max(params.limit || 25, 1), 100);
  const defaultHost = 'https://minhareceita.org';
  const customBaseUrl = options?.baseUrl?.trim();
  const baseUrl = (customBaseUrl || process.env.MINHA_RECEITA_URL || defaultHost).replace(/\/+$/, '');
  const useSafeFetch = Boolean(customBaseUrl) && !isDefaultMinhaReceitaHost(baseUrl);

  const requestedCnaes = (
    params.cnaes && params.cnaes.length > 0
      ? params.cnaes
      : params.cnae
        ? [params.cnae]
        : []
  )
    .map(extractCnaeDigits)
    .filter(Boolean);

  const rawUf = typeof params.uf === 'string' ? params.uf.trim().toUpperCase() : '';
  const uf = /^[A-Z]{2}$/.test(rawUf) ? rawUf : '';
  const cityInput = typeof params.city === 'string' ? params.city.trim() : '';

  const resolvedCity = cityInput ? await resolveIbgeMunicipalityCode(cityInput, uf || undefined) : null;

  if (requestedCnaes.length === 0 && !uf && !resolvedCity) {
    throw new ProspectingError(
      'Informe ao menos um CNAE, Estado (UF) ou Cidade válida para consultar a Receita Federal.',
      400
    );
  }

  const cutoffIso = computeCutoffIso(params.days);
  const normalizedWantedCity = normalizeCityText(cityInput);

  const leads: RadarLeadResult[] = [];
  const seenCnpjs = new Set<string>();
  let cursor = typeof params.cursor === 'string' && params.cursor.trim() ? params.cursor.trim() : undefined;
  let scannedCount = 0;
  let pagesFetched = 0;
  let hasMore = false;
  const startedAt = Date.now();
  const timeBudgetMs = 15000;

  while (leads.length < limit) {
    const maxPages = leads.length === 0 ? 3 : 2;
    if (pagesFetched >= maxPages) {
      hasMore = Boolean(cursor);
      break;
    }
    if (pagesFetched > 0 && Date.now() - startedAt > timeBudgetMs) {
      hasMore = Boolean(cursor);
      break;
    }

    const qs = new URLSearchParams();
    if (requestedCnaes[0]) qs.set('cnae', requestedCnaes[0]);
    if (uf) qs.set('uf', uf);
    if (resolvedCity?.code) qs.set('municipio', resolvedCity.code);
    qs.set('limit', '250');
    if (cursor) qs.set('cursor', cursor);

    const requestUrl = `${baseUrl}/?${qs.toString()}`;
    let res: Response;
    try {
      res = await fetchMinhaReceitaPage(requestUrl, useSafeFetch);
    } catch (err) {
      if (err instanceof SsrfBlockedError) {
        throw new ProspectingError(`URL da Minha Receita bloqueada pelo guard de SSRF (${err.code}).`, 422);
      }
      if (pagesFetched > 0) {
        hasMore = Boolean(cursor);
        break;
      }
      const msg = err instanceof Error ? err.message : String(err);
      const isTimeout = /timeout|abort/i.test(msg);
      throw new ProspectingError(
        `Falha ao consultar Receita Federal (Minha Receita): ${msg}`,
        isTimeout ? 504 : 502
      );
    }

    if (!res.ok) {
      if (res.status === 429) {
        if (leads.length > 0) {
          hasMore = Boolean(cursor);
          break;
        }
        throw new ProspectingError(
          'A base pública da Receita Federal (Minha Receita) atingiu o limite temporário de consultas. Aguarde alguns segundos e tente novamente.',
          429
        );
      }
      if (pagesFetched > 0) {
        hasMore = Boolean(cursor);
        break;
      }
      throw new ProspectingError(`Minha Receita retornou HTTP ${res.status}.`, 502);
    }

    const payload = (await res.json()) as {
      data?: Array<Record<string, unknown>>;
      cursor?: string | null;
    };

    const rows = Array.isArray(payload.data) ? payload.data : [];
    scannedCount += rows.length;
    pagesFetched++;

    const nextCursorVal =
      typeof payload.cursor === 'string' && payload.cursor.trim() ? payload.cursor.trim() : undefined;
    cursor = nextCursorVal;
    hasMore = Boolean(nextCursorVal);

    for (const item of rows) {
      if (leads.length >= limit) break;

      const situacaoCode = Number(item.situacao_cadastral);
      const situacaoDesc = String(item.descricao_situacao_cadastral || '').toUpperCase();
      if (situacaoCode !== 2 && situacaoDesc !== 'ATIVA') continue;

      const cnpjClean = String(item.cnpj || '').replace(/[^0-9A-Za-z]/g, '').toUpperCase();
      if (cnpjClean.length !== 14 || seenCnpjs.has(cnpjClean)) continue;

      if (requestedCnaes.length > 1) {
        const principal = String(item.cnae_fiscal || '').replace(/\D/g, '');
        const secList = Array.isArray(item.cnaes_secundarios)
          ? (item.cnaes_secundarios as Array<Record<string, unknown>>).map((s) =>
              String(s.codigo || '').replace(/\D/g, '')
            )
          : [];
        const matchesCnae = requestedCnaes.some((c) => c === principal || secList.includes(c));
        if (!matchesCnae) continue;
      }

      if (normalizedWantedCity && !resolvedCity?.code) {
        const itemCity = normalizeCityText(String(item.municipio || ''));
        if (!itemCity.includes(normalizedWantedCity)) continue;
      }

      const isMei = Boolean(item.opcao_pelo_mei);
      if (params.excludeMei && isMei) continue;

      const cap = Number(item.capital_social || 0) || 0;
      if (typeof params.minCapital === 'number' && params.minCapital > 0 && cap < params.minCapital) {
        continue;
      }
      if (typeof params.maxCapital === 'number' && params.maxCapital > 0 && cap > params.maxCapital) {
        continue;
      }

      const dataAbertura = String(item.data_inicio_atividade || '').slice(0, 10);
      if (cutoffIso && (!dataAbertura || dataAbertura < cutoffIso)) continue;

      const rawQsa = Array.isArray(item.qsa) ? (item.qsa as Array<Record<string, unknown>>) : [];
      const socios: RadarPartner[] = rawQsa
        .filter((s) => s && s.nome_socio)
        .map((s) => {
          const qual = String(s.qualificacao_socio || '');
          return {
            nome: String(s.nome_socio || ''),
            qualificacao: qual,
            cargo: normalizeDecisorRole(qual),
            isDecisor: isDecisionMaker(qual),
          };
        });

      const decisor = socios.find((s) => s.isDecisor) || socios[0];
      if (params.onlyDecisionMaker && !socios.some((s) => s.isDecisor)) continue;

      const parsedPhone1 = parseReceitaPhone(
        item.ddd_telefone_1 ? String(item.ddd_telefone_1) : undefined
      );
      const parsedPhone2 = parseReceitaPhone(
        item.ddd_telefone_2 ? String(item.ddd_telefone_2) : undefined
      );

      const mobilePhone = parsedPhone1.isMobile
        ? parsedPhone1
        : parsedPhone2.isMobile
          ? parsedPhone2
          : undefined;
      const anyPhone = parsedPhone1.display
        ? parsedPhone1
        : parsedPhone2.display
          ? parsedPhone2
          : undefined;

      if (params.onlyCellPhone && !mobilePhone?.whatsapp) continue;

      const logradouroFull = [item.descricao_tipo_de_logradouro, item.logradouro]
        .map((v) => String(v || '').trim())
        .filter(Boolean)
        .join(' ');
      const munStr = item.municipio ? String(item.municipio).trim() : '';
      const ufStr = item.uf ? String(item.uf).trim() : '';
      const enderecoParts = [
        logradouroFull,
        item.numero ? String(item.numero).trim() : '',
        item.complemento ? String(item.complemento).trim() : '',
        item.bairro ? String(item.bairro).trim() : '',
        munStr ? `${munStr} - ${ufStr}` : ufStr,
        item.cep ? `CEP ${String(item.cep).trim()}` : '',
      ].filter(Boolean);

      const cnaesSecundarios = Array.isArray(item.cnaes_secundarios)
        ? (item.cnaes_secundarios as Array<Record<string, unknown>>).map((c) => ({
            codigo: String(c.codigo || ''),
            descricao: String(c.descricao || ''),
          }))
        : undefined;

      seenCnpjs.add(cnpjClean);

      leads.push({
        cnpj: cnpjClean,
        cnpjFormatted: formatCnpj(cnpjClean),
        razaoSocial: String(item.razao_social || ''),
        nomeFantasia: item.nome_fantasia ? String(item.nome_fantasia).trim() || undefined : undefined,
        cnaePrincipal: String(item.cnae_fiscal || ''),
        cnaeDescricao: item.cnae_fiscal_descricao ? String(item.cnae_fiscal_descricao) : undefined,
        cnaesSecundarios,
        naturezaJuridica: item.natureza_juridica ? String(item.natureza_juridica) : undefined,
        capitalSocial: cap,
        capitalSocialFormatted: formatCurrencyBRL(cap),
        dataAbertura,
        situacao: 'ATIVA',
        porte: mapPorteFromMinhaReceita(item.codigo_porte, item.porte),
        uf: ufStr,
        municipio: munStr || undefined,
        logradouro: logradouroFull || undefined,
        bairro: item.bairro ? String(item.bairro).trim() || undefined : undefined,
        cep: item.cep ? String(item.cep).trim() || undefined : undefined,
        enderecoCompleto: enderecoParts.join(', ') || undefined,
        telefone: mobilePhone?.display || anyPhone?.display,
        whatsapp: mobilePhone?.whatsapp,
        email: item.email ? String(item.email).trim().toLowerCase() : undefined,
        isMei,
        decisor,
        socios,
        source: 'radar_receita_federal',
        providerUsed: 'minhareceita',
      });
    }

    if (!cursor || rows.length === 0) {
      hasMore = false;
      break;
    }
  }

  let notice: string | undefined;
  let warning: string | undefined;

  if (leads.length === 0) {
    if (scannedCount > 0) {
      const activeHints: string[] = [];
      if (params.days && params.days > 0) {
        activeHints.push(`ampliar o período de abertura (atualmente últimos ${params.days} dias)`);
      }
      if (params.onlyCellPhone) activeHints.push('desmarcar "Celular WhatsApp Válido"');
      if (params.onlyDecisionMaker) activeHints.push('desmarcar "Sócio Decisor Obrigatório"');
      if (params.minCapital && params.minCapital > 0) {
        activeHints.push('reduzir o Capital Social mínimo');
      }
      const hintText =
        activeHints.length > 0 ? ` Sugestão: tente ${activeHints.join(' ou ')}.` : '';
      warning = `Varremos ${scannedCount} registros reais da Receita Federal${resolvedCity ? ` em ${resolvedCity.name}/${uf || ''}` : ''}, mas nenhuma empresa atendeu a todos os filtros simultâneos.${hintText}`;
    } else {
      warning =
        'Nenhum registro encontrado na Receita Federal para o CNAE e localização informados.';
    }
  } else {
    notice = `${leads.length} empresas reais localizadas na Receita Federal (${scannedCount} registros analisados${resolvedCity ? ` em ${resolvedCity.name}` : ''}).`;
  }

  return {
    leads,
    total: leads.length,
    limit,
    providerUsed: 'minhareceita',
    notice,
    warning,
    nextCursor: hasMore ? cursor : undefined,
    scannedCount,
    hasMore,
  };
}

/**
 * Commercial CNPJá office search (`GET https://api.cnpja.com/office?...`).
 */
export async function searchCnpjaCommercialRadar(
  params: RadarSearchParams,
  apiKey: string
): Promise<RadarSearchResponse> {
  if (!apiKey) {
    throw new ProspectingError('Chave de API do CNPJá não configurada.', 400);
  }
  const limit = Math.min(Math.max(params.limit || 25, 1), 100);
  const qs = new URLSearchParams();
  qs.set('limit', String(limit));
  qs.set('status.id.in', '2');
  const cnaes = (params.cnaes?.length ? params.cnaes : params.cnae ? [params.cnae] : [])
    .map(extractCnaeDigits)
    .filter(Boolean);
  if (cnaes.length > 0) qs.set('activities.id.in', cnaes.join(','));
  if (params.uf && params.uf !== 'ALL') qs.set('address.state.in', params.uf.toUpperCase());
  if (params.city) {
    const mun = await resolveIbgeMunicipalityCode(params.city, params.uf !== 'ALL' ? params.uf : undefined);
    if (mun?.code) qs.set('address.municipality.in', mun.code);
  }
  if (params.minCapital && params.minCapital > 0) qs.set('company.equity.gte', String(params.minCapital));
  if (params.maxCapital && params.maxCapital > 0) qs.set('company.equity.lte', String(params.maxCapital));
  const cutoffIso = computeCutoffIso(params.days);
  if (cutoffIso) qs.set('founded.gte', cutoffIso);
  if (params.cursor) qs.set('cursor', params.cursor);

  const res = await fetch(`https://api.cnpja.com/office?${qs.toString()}`, {
    headers: { Authorization: apiKey, Accept: 'application/json' },
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) {
    throw new ProspectingError(`CNPJá retornou HTTP ${res.status}.`, res.status === 429 ? 429 : 502);
  }

  const json = (await res.json()) as {
    records?: Array<Record<string, unknown>>;
    next?: string | null;
  };
  const records = Array.isArray(json.records) ? json.records : [];
  const leads: RadarLeadResult[] = [];

  for (const item of records) {
    const cnpjClean = String(item.taxId || '').replace(/\D/g, '');
    if (cnpjClean.length !== 14) continue;

    const company = (item.company as Record<string, unknown>) || {};
    const address = (item.address as Record<string, unknown>) || {};
    const mainActivity = (item.mainActivity as Record<string, unknown>) || {};
    const size = (company.size as Record<string, unknown>) || {};
    const simei = (company.simei as Record<string, unknown>) || {};
    const isMei = Boolean(simei.optant);
    if (params.excludeMei && isMei) continue;

    const members = Array.isArray(company.members) ? (company.members as Array<Record<string, unknown>>) : [];
    const socios: RadarPartner[] = members.map((m) => {
      const role = (m.role as Record<string, unknown>) || {};
      const person = (m.person as Record<string, unknown>) || {};
      const qual = String(role.text || '');
      return {
        nome: String(person.name || ''),
        qualificacao: qual,
        cargo: normalizeDecisorRole(qual),
        isDecisor: isDecisionMaker(qual),
      };
    });
    const decisor = socios.find((s) => s.isDecisor) || socios[0];
    if (params.onlyDecisionMaker && !socios.some((s) => s.isDecisor)) continue;

    const phones = Array.isArray(item.phones) ? (item.phones as Array<Record<string, unknown>>) : [];
    const parsedPhones = phones.map((p) =>
      parseReceitaPhone(String(p.number || ''), String(p.area || ''))
    );
    const mobile = parsedPhones.find((p) => p.isMobile);
    const firstPhone = mobile || parsedPhones.find((p) => p.display);
    if (params.onlyCellPhone && !mobile?.whatsapp) continue;

    const emails = Array.isArray(item.emails) ? (item.emails as Array<Record<string, unknown>>) : [];
    const cap = Number(company.equity || 0) || 0;

    leads.push({
      cnpj: cnpjClean,
      cnpjFormatted: formatCnpj(cnpjClean),
      razaoSocial: String(company.name || item.alias || ''),
      nomeFantasia: item.alias ? String(item.alias) : undefined,
      cnaePrincipal: String(mainActivity.id || ''),
      cnaeDescricao: mainActivity.text ? String(mainActivity.text) : undefined,
      capitalSocial: cap,
      capitalSocialFormatted: formatCurrencyBRL(cap),
      dataAbertura: item.founded ? String(item.founded).slice(0, 10) : '',
      situacao: 'ATIVA',
      porte: String(size.acronym || size.text || 'ME'),
      uf: String(address.state || ''),
      municipio: address.city ? String(address.city) : undefined,
      enderecoCompleto: [address.street, address.number, address.district, address.city, address.state]
        .filter(Boolean)
        .join(', '),
      telefone: firstPhone?.display,
      whatsapp: mobile?.whatsapp,
      email: emails[0]?.address ? String(emails[0].address).toLowerCase() : undefined,
      isMei,
      decisor,
      socios,
      source: 'radar_receita_federal',
      providerUsed: 'cnpja',
    });
  }

  return {
    leads: leads.slice(0, limit),
    total: leads.length,
    limit,
    providerUsed: 'cnpja',
    nextCursor: json.next || undefined,
    hasMore: Boolean(json.next),
    scannedCount: records.length,
    notice:
      leads.length > 0
        ? `${leads.length} empresas consultadas via API CNPJá.`
        : 'Nenhuma empresa encontrada no CNPJá com os filtros informados.',
  };
}

/**
 * Commercial Casa dos Dados v5 search (`POST https://api.casadosdados.com.br/v5/public/cnpj/pesquisa`).
 */
export async function searchCasaDosDadosRadar(
  params: RadarSearchParams,
  apiKey: string
): Promise<RadarSearchResponse> {
  if (!apiKey) {
    throw new ProspectingError('Chave de API da Casa dos Dados não configurada.', 400);
  }
  const limit = Math.min(Math.max(params.limit || 25, 1), 100);
  const cnaes = (params.cnaes?.length ? params.cnaes : params.cnae ? [params.cnae] : [])
    .map(extractCnaeDigits)
    .filter(Boolean);
  const cutoffIso = computeCutoffIso(params.days);
  const pageNum = params.cursor ? Math.max(1, Number(params.cursor) || 1) : 1;

  const body: Record<string, unknown> = {
    codigo_atividade_principal: cnaes,
    situacao_cadastral: ['ATIVA'],
    uf: params.uf && params.uf !== 'ALL' ? [params.uf.toUpperCase()] : [],
    municipio: params.city ? [params.city.toUpperCase()] : [],
    capital_social: {
      minimo: params.minCapital || undefined,
      maximo: params.maxCapital || undefined,
    },
    ...(cutoffIso
      ? {
          data_abertura: {
            inicio: cutoffIso,
            fim: new Date().toISOString().slice(0, 10),
          },
        }
      : {}),
    mei: { excluir_optante: params.excludeMei ?? true },
    mais_filtros: {
      somente_celular: params.onlyCellPhone ?? false,
    },
    limite: limit,
    pagina: pageNum,
  };

  const res = await fetch('https://api.casadosdados.com.br/v5/public/cnpj/pesquisa', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'api-key': apiKey,
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(12000),
  });

  if (!res.ok) {
    throw new ProspectingError(`Casa dos Dados retornou HTTP ${res.status}.`, res.status === 429 ? 429 : 502);
  }

  const data = (await res.json()) as {
    cnpjs?: Array<Record<string, unknown>>;
    resultados?: Array<Record<string, unknown>>;
    total?: number;
  };
  const rawResults = Array.isArray(data.cnpjs)
    ? data.cnpjs
    : Array.isArray(data.resultados)
      ? data.resultados
      : [];

  const leads: RadarLeadResult[] = rawResults.map((r) => {
    const rawCnpj = String(r.cnpj || '').replace(/\D/g, '');
    const cap = Number(r.capital_social || 0) || 0;
    const parsedTel = parseReceitaPhone(
      r.telefone ? String(r.telefone) : r.ddd_telefone_1 ? String(r.ddd_telefone_1) : undefined
    );
    const rawSocios = Array.isArray(r.quadro_societario || r.qsa)
      ? ((r.quadro_societario || r.qsa) as Array<Record<string, unknown>>)
      : [];
    const socios: RadarPartner[] = rawSocios
      .filter((s) => s && (s.nome || s.nome_socio))
      .map((s) => {
        const qual = String(s.qualificacao || s.qualificacao_socio || '');
        return {
          nome: String(s.nome || s.nome_socio || ''),
          qualificacao: qual,
          cargo: normalizeDecisorRole(qual),
          isDecisor: isDecisionMaker(qual),
        };
      });
    const decisor = socios.find((s) => s.isDecisor) || socios[0];

    return {
      cnpj: rawCnpj,
      cnpjFormatted: formatCnpj(rawCnpj),
      razaoSocial: String(r.razao_social || ''),
      nomeFantasia: r.nome_fantasia ? String(r.nome_fantasia) : undefined,
      cnaePrincipal: String(r.cnae_principal || r.atividade_principal || ''),
      cnaeDescricao: r.cnae_descricao ? String(r.cnae_descricao) : undefined,
      capitalSocial: cap,
      capitalSocialFormatted: formatCurrencyBRL(cap),
      dataAbertura: r.data_abertura ? String(r.data_abertura).slice(0, 10) : '',
      situacao: 'ATIVA',
      porte: String(r.porte || 'ME'),
      uf: String(r.uf || ''),
      municipio: r.municipio ? String(r.municipio) : undefined,
      telefone: parsedTel.display,
      whatsapp: parsedTel.whatsapp,
      email: r.email ? String(r.email).toLowerCase() : undefined,
      isMei: false,
      decisor,
      socios,
      source: 'radar_receita_federal',
      providerUsed: 'casadosdados',
    };
  });

  const filtered = params.onlyDecisionMaker
    ? leads.filter((l) => l.socios.length === 0 || l.socios.some((s) => s.isDecisor))
    : leads;

  return {
    leads: filtered.slice(0, limit),
    total: filtered.length,
    limit,
    providerUsed: 'casadosdados',
    scannedCount: rawResults.length,
    nextCursor: rawResults.length >= limit ? String(pageNum + 1) : undefined,
    hasMore: rawResults.length >= limit,
    notice:
      filtered.length > 0
        ? `${filtered.length} empresas consultadas via Casa dos Dados v5.`
        : 'Nenhuma empresa encontrada na Casa dos Dados com os filtros informados.',
  };
}

/**
 * Main Radar search orchestrator (100% real data, zero simulated/mocked leads).
 */
export async function searchRadarCompanies(
  params: RadarSearchParams,
  tenantOptions?: RadarTenantOptions
): Promise<RadarSearchResponse> {
  const limit = Math.min(Math.max(params.limit || 25, 1), 100);
  const explicitProvider = params.provider ? String(params.provider).toLowerCase() : undefined;
  const tenantProvider = tenantOptions?.provider ? String(tenantOptions.provider).toLowerCase() : undefined;
  const requestedProvider = explicitProvider || tenantProvider || 'auto';

  // 1. Dedicated PostgreSQL Receita pipeline (`CNPJ_DATABASE_URL`)
  if (
    (requestedProvider === 'pg_local' && isLocalCnpjDbConfigured()) ||
    (requestedProvider === 'auto' && isLocalCnpjDbConfigured())
  ) {
    try {
      const localRes = await searchLocalCnpjPostgres({ ...params, limit });
      if (explicitProvider === 'pg_local' || localRes.leads.length > 0) {
        return localRes;
      }
    } catch (err) {
      if (explicitProvider === 'pg_local') {
        const msg = err instanceof Error ? err.message : String(err);
        throw new ProspectingError(`Falha ao consultar PostgreSQL local: ${msg}`, 502);
      }
      // Fallback to live Minha Receita if local PostgreSQL is unavailable
    }
  } else if (explicitProvider === 'pg_local') {
    throw new ProspectingError('CNPJ_DATABASE_URL não configurada para o PostgreSQL local.', 400);
  }

  // 2. Explicit custom discovery URL configured by administrator
  const discoveryUrl = process.env.PROSPECTING_DISCOVERY_URL;
  if (discoveryUrl && (requestedProvider === 'auto' || requestedProvider === 'custom')) {
    try {
      const discoveryResponse = await fetch(discoveryUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...params, limit }),
        signal: AbortSignal.timeout(15000),
      });
      if (discoveryResponse.ok) {
        const discoveryData = (await discoveryResponse.json()) as {
          leads?: RadarLeadResult[];
          providerUsed?: string;
          notice?: string;
          nextCursor?: string;
        };
        const leads = Array.isArray(discoveryData.leads) ? discoveryData.leads.slice(0, limit) : [];
        return {
          leads,
          total: leads.length,
          limit,
          providerUsed: discoveryData.providerUsed || 'configured-discovery-provider',
          notice: discoveryData.notice || 'Resultados retornados pelo provedor configurado pelo administrador.',
          nextCursor: discoveryData.nextCursor,
          hasMore: Boolean(discoveryData.nextCursor),
        };
      }
    } catch {
      if (explicitProvider === 'custom') {
        throw new ProspectingError('Falha ao consultar PROSPECTING_DISCOVERY_URL configurada.', 502);
      }
      // Otherwise fall through to Minha Receita
    }
  }

  // 3. Commercial Casa dos Dados v5 (when configured with API key)
  if (requestedProvider === 'casadosdados' && tenantOptions?.apiKey) {
    try {
      return await searchCasaDosDadosRadar({ ...params, limit }, tenantOptions.apiKey);
    } catch (err) {
      if (explicitProvider === 'casadosdados') throw err;
    }
  }

  // 4. Commercial CNPJá (when configured with API key)
  if (requestedProvider === 'cnpja' && tenantOptions?.apiKey) {
    try {
      return await searchCnpjaCommercialRadar({ ...params, limit }, tenantOptions.apiKey);
    } catch (err) {
      if (explicitProvider === 'cnpja') throw err;
    }
  }

  // 5. Default zero-config real provider: Minha Receita (Receita Federal Open Data)
  return searchMinhaReceitaRadar(
    { ...params, limit },
    {
      baseUrl: requestedProvider === 'minhareceita' ? tenantOptions?.baseUrl : undefined,
    }
  );
}
