import { Pool } from 'pg';
import { formatCnpj, isDecisionMaker, type EnrichedCompany, type QsaMember, type CnaeItem } from './cnpj-service';
import {
  formatCurrencyBRL,
  normalizeDecisorRole,
  parseReceitaPhone,
  type RadarLeadResult,
  type RadarPartner,
  type RadarSearchParams,
  type RadarSearchResponse,
} from './radar-presets';

let pool: Pool | null = null;
let poolUrl: string | null = null;

function getCnpjPool(): Pool | null {
  const url = (process.env.CNPJ_DATABASE_URL || '').trim();
  if (!url) return null;

  if (!pool || poolUrl !== url) {
    pool = new Pool({
      connectionString: url,
      max: 5,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 8000,
    });
    poolUrl = url;
  }

  return pool;
}

export function isLocalCnpjDbConfigured(): boolean {
  return Boolean((process.env.CNPJ_DATABASE_URL || '').trim());
}

function mapPorteCode(code?: string | null): string {
  const clean = String(code || '').trim();
  if (clean === '01' || clean === '1') return 'ME';
  if (clean === '03' || clean === '3') return 'EPP';
  if (clean === '05' || clean === '5') return 'DEMAIS';
  return clean || 'ME';
}

function normalizeCityPattern(city: string): string {
  return city
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function formatDateIso(raw: unknown): string {
  if (!raw) return '';
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    return raw.toISOString().slice(0, 10);
  }
  const str = String(raw).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) return str.slice(0, 10);
  if (/^\d{8}$/.test(str)) {
    return `${str.slice(0, 4)}-${str.slice(4, 6)}-${str.slice(6, 8)}`;
  }
  return str;
}

/**
 * Search active companies directly in a dedicated PostgreSQL database
 * populated by `caiopizzol/cnpj-data-pipeline` (`CNPJ_DATABASE_URL`).
 */
export async function searchLocalCnpjPostgres(
  params: RadarSearchParams
): Promise<RadarSearchResponse> {
  const pgPool = getCnpjPool();
  const limit = Math.min(params.limit || 20, 100);

  if (!pgPool) {
    return {
      leads: [],
      total: 0,
      limit,
      providerUsed: 'none',
      notice: 'CNPJ_DATABASE_URL não configurada.',
    };
  }

  const cnaes = (
    params.cnaes && params.cnaes.length > 0
      ? params.cnaes
      : params.cnae
        ? [params.cnae]
        : []
  )
    .map((c) => c.replace(/\D/g, ''))
    .filter(Boolean);

  const values: unknown[] = [];
  const where: string[] = [`e.situacao_cadastral IN ('02', '2', 'ATIVA')`];

  if (cnaes.length > 0) {
    values.push(cnaes);
    const idx = values.length;
    where.push(
      `(e.cnae_fiscal_principal = ANY($${idx}::text[]) OR EXISTS (SELECT 1 FROM unnest($${idx}::text[]) AS c WHERE e.cnae_fiscal_secundaria LIKE '%' || c || '%'))`
    );
  }

  if (params.uf && params.uf !== 'ALL' && params.uf.trim().length === 2) {
    values.push(params.uf.trim().toUpperCase());
    where.push(`e.uf = $${values.length}`);
  }

  if (params.city && params.city.trim()) {
    values.push(`%${normalizeCityPattern(params.city)}%`);
    where.push(`UPPER(COALESCE(mun.descricao, '')) LIKE UPPER($${values.length})`);
  }

  if (typeof params.days === 'number' && params.days > 0) {
    values.push(Math.floor(params.days));
    where.push(`e.data_inicio_atividade >= (CURRENT_DATE - ($${values.length}::int * INTERVAL '1 day'))`);
  }

  if (typeof params.minCapital === 'number' && params.minCapital > 0) {
    values.push(params.minCapital);
    where.push(`COALESCE(emp.capital_social, 0) >= $${values.length}`);
  }

  if (typeof params.maxCapital === 'number' && params.maxCapital > 0) {
    values.push(params.maxCapital);
    where.push(`COALESCE(emp.capital_social, 0) <= $${values.length}`);
  }

  if (params.excludeMei) {
    where.push(`COALESCE(ds.opcao_pelo_mei, 'N') <> 'S'`);
  }

  if (params.onlyCellPhone) {
    where.push(
      `((LENGTH(REGEXP_REPLACE(COALESCE(e.telefone_1, ''), '\\D', '', 'g')) >= 8 AND LEFT(REGEXP_REPLACE(COALESCE(e.telefone_1, ''), '\\D', '', 'g'), 1) = '9') OR (LENGTH(REGEXP_REPLACE(COALESCE(e.telefone_2, ''), '\\D', '', 'g')) >= 8 AND LEFT(REGEXP_REPLACE(COALESCE(e.telefone_2, ''), '\\D', '', 'g'), 1) = '9'))`
    );
  }

  values.push(limit);
  const limitIdx = values.length;

  const sql = `
    SELECT
      e.cnpj_basico,
      e.cnpj_ordem,
      e.cnpj_dv,
      e.nome_fantasia,
      e.situacao_cadastral,
      e.data_inicio_atividade,
      e.cnae_fiscal_principal,
      cnae.descricao AS cnae_descricao,
      e.tipo_logradouro,
      e.logradouro,
      e.numero,
      e.complemento,
      e.bairro,
      e.cep,
      e.uf,
      mun.descricao AS municipio_nome,
      e.ddd_1,
      e.telefone_1,
      e.ddd_2,
      e.telefone_2,
      e.correio_eletronico AS email,
      emp.razao_social,
      emp.capital_social,
      emp.porte_empresa,
      COALESCE(ds.opcao_pelo_mei, 'N') AS opcao_pelo_mei,
      COALESCE(
        (
          SELECT json_agg(
            json_build_object(
              'nome', s.nome_socio,
              'qualificacao', COALESCE(qs.descricao, s.qualificacao_socio::text, '')
            )
          )
          FROM socios s
          LEFT JOIN qualificacoes_socios qs ON qs.codigo = s.qualificacao_socio
          WHERE s.cnpj_basico = e.cnpj_basico
        ),
        '[]'::json
      ) AS socios_json
    FROM estabelecimentos e
    JOIN empresas emp ON emp.cnpj_basico = e.cnpj_basico
    LEFT JOIN municipios mun ON mun.codigo = e.municipio
    LEFT JOIN cnaes cnae ON cnae.codigo = e.cnae_fiscal_principal
    LEFT JOIN dados_simples ds ON ds.cnpj_basico = e.cnpj_basico
    WHERE ${where.join(' AND ')}
    ORDER BY e.data_inicio_atividade DESC NULLS LAST
    LIMIT $${limitIdx}
  `;

  const result = await pgPool.query(sql, values);
  const leads: RadarLeadResult[] = [];

  for (const row of result.rows) {
    const rawCnpj = `${String(row.cnpj_basico || '')}${String(row.cnpj_ordem || '')}${String(row.cnpj_dv || '')}`
      .replace(/[^0-9A-Za-z]/g, '')
      .toUpperCase();
    if (!rawCnpj) continue;

    const rawSocios = Array.isArray(row.socios_json) ? row.socios_json : [];
    const socios: RadarPartner[] = rawSocios
      .filter((s: Record<string, unknown>) => s && s.nome)
      .map((s: Record<string, unknown>) => {
        const qual = String(s.qualificacao || '');
        return {
          nome: String(s.nome || ''),
          qualificacao: qual,
          cargo: normalizeDecisorRole(qual),
          isDecisor: isDecisionMaker(qual),
        };
      });

    const decisor = socios.find((s) => s.isDecisor) || socios[0];
    if (params.onlyDecisionMaker && socios.length > 0 && !socios.some((s) => s.isDecisor)) {
      continue;
    }

    const parsed1 = parseReceitaPhone(
      row.telefone_1 ? String(row.telefone_1) : undefined,
      row.ddd_1 ? String(row.ddd_1) : undefined
    );
    const parsed2 = parseReceitaPhone(
      row.telefone_2 ? String(row.telefone_2) : undefined,
      row.ddd_2 ? String(row.ddd_2) : undefined
    );
    const mobilePhone = parsed1.isMobile ? parsed1 : parsed2.isMobile ? parsed2 : undefined;
    const anyPhone = parsed1.display ? parsed1 : parsed2.display ? parsed2 : undefined;
    const whatsapp = mobilePhone?.whatsapp;
    const telefone = mobilePhone?.display || anyPhone?.display;
    const cap = Number(row.capital_social || 0) || 0;
    const addressParts = [
      [row.tipo_logradouro, row.logradouro].filter(Boolean).join(' '),
      row.numero,
      row.bairro,
      row.municipio_nome ? `${row.municipio_nome} - ${row.uf || ''}` : row.uf,
      row.cep,
    ]
      .map((v) => String(v || '').trim())
      .filter(Boolean);

    leads.push({
      cnpj: rawCnpj,
      cnpjFormatted: formatCnpj(rawCnpj),
      razaoSocial: String(row.razao_social || ''),
      nomeFantasia: row.nome_fantasia ? String(row.nome_fantasia) : undefined,
      cnaePrincipal: String(row.cnae_fiscal_principal || ''),
      cnaeDescricao: row.cnae_descricao ? String(row.cnae_descricao) : undefined,
      capitalSocial: cap,
      capitalSocialFormatted: formatCurrencyBRL(cap),
      dataAbertura: formatDateIso(row.data_inicio_atividade),
      situacao: 'ATIVA',
      porte: mapPorteCode(row.porte_empresa),
      uf: String(row.uf || ''),
      municipio: row.municipio_nome ? String(row.municipio_nome) : undefined,
      enderecoCompleto: addressParts.join(', ') || undefined,
      telefone,
      whatsapp,
      email: row.email ? String(row.email).toLowerCase() : undefined,
      isMei: String(row.opcao_pelo_mei || '').toUpperCase() === 'S',
      decisor,
      socios,
      source: 'radar_receita_federal',
      providerUsed: 'cnpj-data-pipeline (PostgreSQL)',
    });
  }

  return {
    leads,
    total: leads.length,
    limit,
    providerUsed: 'cnpj-data-pipeline',
    notice: 'Resultados consultados no banco PostgreSQL dedicado da Receita Federal (caiopizzol/cnpj-data-pipeline).',
  };
}

/**
 * Lookup a single CNPJ in the dedicated PostgreSQL database (`CNPJ_DATABASE_URL`).
 */
export async function lookupLocalCnpjPostgres(cnpjClean: string): Promise<EnrichedCompany | null> {
  const pgPool = getCnpjPool();
  if (!pgPool || cnpjClean.length !== 14) return null;

  const basico = cnpjClean.slice(0, 8);
  const ordem = cnpjClean.slice(8, 12);
  const dv = cnpjClean.slice(12, 14);

  const sql = `
    SELECT
      e.cnpj_basico,
      e.cnpj_ordem,
      e.cnpj_dv,
      e.nome_fantasia,
      e.situacao_cadastral,
      e.data_inicio_atividade,
      e.cnae_fiscal_principal,
      cnae.descricao AS cnae_descricao,
      e.cnae_fiscal_secundaria,
      e.tipo_logradouro,
      e.logradouro,
      e.numero,
      e.complemento,
      e.bairro,
      e.cep,
      e.uf,
      mun.descricao AS municipio_nome,
      e.ddd_1,
      e.telefone_1,
      e.correio_eletronico AS email,
      emp.razao_social,
      emp.capital_social,
      emp.porte_empresa,
      nj.descricao AS natureza_descricao,
      COALESCE(
        (
          SELECT json_agg(
            json_build_object(
              'nome', s.nome_socio,
              'qualificacao', COALESCE(qs.descricao, s.qualificacao_socio::text, ''),
              'nome_representante_legal', s.nome_do_representante
            )
          )
          FROM socios s
          LEFT JOIN qualificacoes_socios qs ON qs.codigo = s.qualificacao_socio
          WHERE s.cnpj_basico = e.cnpj_basico
        ),
        '[]'::json
      ) AS socios_json
    FROM estabelecimentos e
    JOIN empresas emp ON emp.cnpj_basico = e.cnpj_basico
    LEFT JOIN municipios mun ON mun.codigo = e.municipio
    LEFT JOIN cnaes cnae ON cnae.codigo = e.cnae_fiscal_principal
    LEFT JOIN naturezas_juridicas nj ON nj.codigo = emp.natureza_juridica
    WHERE e.cnpj_basico = $1 AND e.cnpj_ordem = $2 AND e.cnpj_dv = $3
    LIMIT 1
  `;

  const result = await pgPool.query(sql, [basico, ordem, dv]);
  const row = result.rows[0];
  if (!row) return null;

  const rawSocios = Array.isArray(row.socios_json) ? row.socios_json : [];
  const qsa: QsaMember[] = rawSocios
    .filter((s: Record<string, unknown>) => s && s.nome)
    .map((s: Record<string, unknown>) => {
      const qual = String(s.qualificacao || '');
      return {
        nome: String(s.nome || ''),
        qualificacao: qual,
        nome_representante_legal: s.nome_representante_legal
          ? String(s.nome_representante_legal)
          : undefined,
        is_decisor: isDecisionMaker(qual),
      };
    });

  const secCodes = String(row.cnae_fiscal_secundaria || '')
    .split(',')
    .map((c) => c.trim())
    .filter(Boolean);
  const cnaesSecundarios: CnaeItem[] = secCodes.map((codigo) => ({ codigo, descricao: '' }));

  const situacaoRaw = String(row.situacao_cadastral || '02').trim();
  const situacaoCadastral =
    situacaoRaw === '02' || situacaoRaw === '2'
      ? 'ATIVA'
      : situacaoRaw === '08' || situacaoRaw === '8'
        ? 'BAIXADA'
        : situacaoRaw;

  return {
    cnpj: cnpjClean,
    razaoSocial: String(row.razao_social || ''),
    nomeFantasia: row.nome_fantasia ? String(row.nome_fantasia) : undefined,
    cnaePrincipal: row.cnae_fiscal_principal ? String(row.cnae_fiscal_principal) : undefined,
    cnaePrincipalDesc: row.cnae_descricao ? String(row.cnae_descricao) : undefined,
    cnaesSecundarios,
    naturezaJuridica: row.natureza_descricao ? String(row.natureza_descricao) : undefined,
    porte: mapPorteCode(row.porte_empresa),
    situacaoCadastral,
    dataAbertura: formatDateIso(row.data_inicio_atividade) || undefined,
    capitalSocial: Number(row.capital_social || 0) || 0,
    logradouro: [row.tipo_logradouro, row.logradouro].filter(Boolean).join(' ') || undefined,
    numero: row.numero ? String(row.numero) : undefined,
    complemento: row.complemento ? String(row.complemento) : undefined,
    bairro: row.bairro ? String(row.bairro) : undefined,
    municipio: row.municipio_nome ? String(row.municipio_nome) : undefined,
    uf: row.uf ? String(row.uf) : undefined,
    cep: row.cep ? String(row.cep) : undefined,
    telefone: [row.ddd_1, row.telefone_1].filter(Boolean).join('') || undefined,
    email: row.email ? String(row.email).toLowerCase() : undefined,
    qsa,
    providerUsed: 'pg_local',
  };
}
