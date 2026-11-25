import { formatCnpj } from './cnpj-service';
import { isLocalCnpjDbConfigured, searchLocalCnpjPostgres } from './cnpj-pg-service';
import {
  CNAE_PRESETS,
  formatCurrencyBRL,
  normalizeDecisorRole,
  reconstructWhatsAppPhone,
  type RadarLeadResult,
  type RadarPartner,
  type RadarSearchParams,
  type RadarSearchResponse,
} from './radar-presets';

export {
  CNAE_PRESETS,
  formatCurrencyBRL,
  normalizeDecisorRole,
  reconstructWhatsAppPhone,
  type RadarLeadResult,
  type RadarPartner,
  type RadarSearchParams,
  type RadarSearchResponse,
};

/**
 * BigQuery SQL Builder for Receita Federal public dataset.
 */
export function buildBigQuerySql(params: RadarSearchParams, limit: number): string {
  const cnaes = params.cnaes && params.cnaes.length > 0
    ? params.cnaes
    : params.cnae ? [params.cnae] : [];

  const days = params.days && params.days > 0 ? params.days : 90;
  const whereClauses: string[] = [];

  // Active status
  whereClauses.push(`e.situacao_cadastral = '02'`); // 02 = Ativa

  // Recency
  whereClauses.push(`e.data_inicio_atividade >= DATE_SUB(CURRENT_DATE(), INTERVAL ${days} DAY)`);

  // CNAE
  if (cnaes.length > 0) {
    const cnaesList = cnaes.map((c) => `'${c.replace(/\D/g, '')}'`).join(', ');
    whereClauses.push(`e.cnae_fiscal_principal IN (${cnaesList})`);
  }

  // UF
  if (params.uf && params.uf !== 'ALL' && params.uf.length === 2) {
    whereClauses.push(`e.sigla_uf = '${params.uf.toUpperCase()}'`);
  }

  // Min capital social
  if (params.minCapital && params.minCapital > 0) {
    whereClauses.push(`m.capital_social >= ${Number(params.minCapital)}`);
  }

  // Max capital social
  if (params.maxCapital && params.maxCapital > 0) {
    whereClauses.push(`m.capital_social <= ${Number(params.maxCapital)}`);
  }

  // Cell phone only
  if (params.onlyCellPhone) {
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
    LIMIT ${limit};
  `.trim();
}

/**
 * High-fidelity simulator & live enricher for Radar CNPJ leads.
 * Allows instant exploration and pipeline testing with realistic data
 * without imposing any HD storage on the customer's VPS.
 */
/**
 * Main Radar search orchestrator.
 */
export async function searchRadarCompanies(params: RadarSearchParams): Promise<RadarSearchResponse> {
  const limit = Math.min(params.limit || 20, 100);

  // 0. Check dedicated PostgreSQL Receita pipeline (`caiopizzol/cnpj-data-pipeline`)
  if (isLocalCnpjDbConfigured()) {
    try {
      const localRes = await searchLocalCnpjPostgres({ ...params, limit });
      if (localRes.leads.length > 0 || (!process.env.FONTECA_API_URL && !process.env.PROSPECTING_DISCOVERY_URL)) {
        return localRes;
      }
    } catch {
      // Fallback to Fonteca / discovery URL if local DB is temporarily unavailable
    }
  }

  // 1. Check if external Fonteca API is configured in environment
  const fontecaUrl = process.env.FONTECA_API_URL;
  const fontecaKey = process.env.FONTECA_API_KEY;

  if (fontecaUrl) {
    try {
      const cnaes = params.cnaes && params.cnaes.length > 0
        ? params.cnaes
        : params.cnae ? [params.cnae] : ['5611201'];

      const payload = {
        codigo_atividade_principal: cnaes,
        situacao_cadastral: 'ATIVA',
        uf: params.uf && params.uf !== 'ALL' ? [params.uf] : [],
        data_abertura: { ultimos_dias: params.days || 90 },
        mei: { excluir_optante: params.excludeMei ?? true },
        mais_filtros: { somente_celular: params.onlyCellPhone ?? true },
        limite: limit,
      };

      const res = await fetch(`${fontecaUrl.replace(/\/$/, '')}/v1/cnpj/pesquisa`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(fontecaKey ? { 'api-key': fontecaKey } : {}),
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(10000),
      });

      if (res.ok) {
        const data = await res.json();
        const rawResults = Array.isArray(data.resultados) ? data.resultados : [];

        const leads: RadarLeadResult[] = rawResults
          .filter((r: Record<string, unknown>) => {
            const cap = Number(r.capital_social || 0);
            if (params.minCapital && cap < params.minCapital) return false;
            if (params.maxCapital && cap > params.maxCapital) return false;
            return true;
          })
          .map((r: Record<string, unknown>) => {
            const rawCnpj = String(r.cnpj || '').replace(/\D/g, '');
            const cap = Number(r.capital_social || 0);
            return {
              cnpj: rawCnpj,
              cnpjFormatted: formatCnpj(rawCnpj),
              razaoSocial: String(r.razao_social || ''),
              nomeFantasia: r.nome_fantasia ? String(r.nome_fantasia) : undefined,
              cnaePrincipal: String(r.cnae_principal || ''),
              cnaeDescricao: r.cnae_descricao ? String(r.cnae_descricao) : undefined,
              capitalSocial: cap,
              capitalSocialFormatted: formatCurrencyBRL(cap),
              dataAbertura: r.data_inicio ? String(r.data_inicio).split('T')[0] : '',
              situacao: 'ATIVA',
              porte: String(r.porte || 'ME'),
              uf: String(r.uf || ''),
              municipio: r.municipio ? String(r.municipio) : undefined,
              telefone: r.telefone ? String(r.telefone) : undefined,
              whatsapp: r.whatsapp ? String(r.whatsapp) : undefined,
              email: r.email ? String(r.email) : undefined,
              isMei: false,
              socios: [],
              source: 'radar_receita_federal',
              providerUsed: 'Fonteca Private Microservice',
            };
          });

        return {
          leads,
          total: leads.length,
          limit,
          providerUsed: 'Fonteca Microservice',
          notice: 'Resultados consultados em tempo real na sua instância Fonteca isolada.',
        };
      }
    } catch {
      // Fallback if Fonteca container is offline
    }
  }

  // Never fabricate prospects. Discovery requires an explicitly configured
  // provider (for example a CNPJ.Today-compatible or local Receita pipeline).
  const discoveryUrl = process.env.PROSPECTING_DISCOVERY_URL;
  if (!discoveryUrl) {
    return {
      leads: [],
      total: 0,
      limit,
      providerUsed: 'none',
      notice: 'Nenhum provedor de descoberta configurado. Configure PROSPECTING_DISCOVERY_URL para consultar dados reais; o Radar não exibe dados simulados.',
    };
  }

  const discoveryResponse = await fetch(discoveryUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...params, limit }),
    signal: AbortSignal.timeout(15000),
  });
  if (!discoveryResponse.ok) {
    throw new Error(`Provedor de descoberta retornou HTTP ${discoveryResponse.status}.`);
  }
  const discoveryData = (await discoveryResponse.json()) as { leads?: RadarLeadResult[]; providerUsed?: string; notice?: string };
  const leads = Array.isArray(discoveryData.leads) ? discoveryData.leads.slice(0, limit) : [];
  return {
    leads,
    total: leads.length,
    limit,
    providerUsed: discoveryData.providerUsed || 'configured-discovery-provider',
    notice: discoveryData.notice || 'Resultados retornados por um provedor configurado pelo administrador.',
  };
}
