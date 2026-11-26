import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  reconstructWhatsAppPhone,
  parseReceitaPhone,
  normalizeDecisorRole,
  buildBigQuerySql,
  searchRadarCompanies,
  type RadarSearchParams,
} from './radar-service';
import { clearIbgeCache } from './ibge-municipios';

describe('Radar CNPJ Service (100% Real Data)', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    clearIbgeCache();
    delete process.env.CNPJ_DATABASE_URL;
    delete process.env.PROSPECTING_DISCOVERY_URL;
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  describe('reconstructWhatsAppPhone', () => {
    it('restores the 9th digit when Receita stores only 8 digits starting with 9', () => {
      const formatted = reconstructWhatsAppPhone('11', '98765432');
      expect(formatted).toBe('5511998765432');
    });

    it('preserves existing 9-digit mobile numbers', () => {
      const formatted = reconstructWhatsAppPhone('11', '998765432');
      expect(formatted).toBe('5511998765432');
    });

    it('formats landlines without adding an extra 9', () => {
      const formatted = reconstructWhatsAppPhone('11', '33445566');
      expect(formatted).toBe('551133445566');
    });
  });

  describe('parseReceitaPhone', () => {
    it('reconstructs missing 9th digit on combined 10-digit mobile string', () => {
      const parsed = parseReceitaPhone('1198765432');
      expect(parsed.isMobile).toBe(true);
      expect(parsed.whatsapp).toBe('5511998765432');
      expect(parsed.display).toBe('(11) 99876-5432');
    });

    it('formats 11-digit mobile numbers without duplicating 9', () => {
      const parsed = parseReceitaPhone('11998765432');
      expect(parsed.isMobile).toBe(true);
      expect(parsed.whatsapp).toBe('5511998765432');
      expect(parsed.display).toBe('(11) 99876-5432');
    });

    it('marks landlines as non-mobile and omits whatsapp link', () => {
      const parsed = parseReceitaPhone('1133445566');
      expect(parsed.isMobile).toBe(false);
      expect(parsed.whatsapp).toBeUndefined();
      expect(parsed.display).toBe('(11) 3344-5566');
    });
  });

  describe('normalizeDecisorRole', () => {
    it('identifies socio-administrador properly', () => {
      expect(normalizeDecisorRole('Socio-Administrador')).toBe('Sócio-Administrador');
      expect(normalizeDecisorRole('diretor presidente')).toBe('Diretor');
      expect(normalizeDecisorRole('administrador')).toBe('Administrador');
    });
  });

  describe('buildBigQuerySql', () => {
    it('builds valid SQL containing filters for active status, CNAE, Capital Social and recency', () => {
      const sql = buildBigQuerySql(
        {
          cnae: '5611201',
          uf: 'SP',
          days: 60,
          minCapital: 50000,
          onlyCellPhone: true,
        },
        25
      );

      expect(sql).toContain("e.situacao_cadastral = '02'");
      expect(sql).toContain("e.cnae_fiscal_principal IN ('5611201')");
      expect(sql).toContain("e.sigla_uf = 'SP'");
      expect(sql).toContain('m.capital_social >= 50000');
      expect(sql).toContain("STARTS_WITH(e.telefone_1, '9')");
      expect(sql).toContain('LIMIT 25');
    });

    it('sanitiza valores hostis usados na interpolação legada', () => {
      const sql = buildBigQuerySql(
        {
          cnae: "5611201' OR 1=1 --",
          uf: "SP' OR 1=1 --",
          days: -10,
          minCapital: Number.NaN,
        } as unknown as RadarSearchParams,
        100000
      );

      expect(sql).not.toContain('OR 1=1');
      expect(sql).toContain("e.cnae_fiscal_principal IN ('5611201')");
      expect(sql).toContain('INTERVAL 90 DAY');
      expect(sql).toContain('LIMIT 100');
    });
  });

  describe('searchRadarCompanies', () => {
    it('queries IBGE + Minha Receita real data and filters active, non-MEI, capital, decisor and mobile', async () => {
      const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('servicodados.ibge.gov.br')) {
          return new Response(
            JSON.stringify([{ id: 3550308, nome: 'São Paulo' }]),
            { status: 200 }
          );
        }
        expect(url).toContain('https://minhareceita.org/');
        expect(url).toContain('municipio=3550308');
        expect(url).toContain('cnae=5611201');
        expect(url).toContain('uf=SP');

        return new Response(
          JSON.stringify({
            cursor: 'next-cursor-123',
            data: [
              // Excluded: BAIXADA
              {
                cnpj: '11111111000111',
                razao_social: 'EMPRESA BAIXADA LTDA',
                situacao_cadastral: 8,
                descricao_situacao_cadastral: 'BAIXADA',
                cnae_fiscal: 5611201,
                capital_social: 100000,
                uf: 'SP',
                municipio: 'SAO PAULO',
                ddd_telefone_1: '11999998888',
                qsa: [{ nome_socio: 'JOAO', qualificacao_socio: 'Sócio-Administrador' }],
              },
              // Excluded: MEI
              {
                cnpj: '22222222000122',
                razao_social: 'MEI RESTAURANTE',
                situacao_cadastral: 2,
                opcao_pelo_mei: true,
                cnae_fiscal: 5611201,
                capital_social: 100000,
                uf: 'SP',
                municipio: 'SAO PAULO',
                ddd_telefone_1: '11999997777',
                qsa: [],
              },
              // Qualified real company
              {
                cnpj: '30209041000668',
                razao_social: 'ZENAIDE BAR E RESTAURANTE LTDA',
                nome_fantasia: 'ZENAIDE BISTRO',
                situacao_cadastral: 2,
                descricao_situacao_cadastral: 'ATIVA',
                opcao_pelo_mei: false,
                codigo_porte: 1,
                cnae_fiscal: 5611201,
                cnae_fiscal_descricao: 'Restaurantes e similares',
                capital_social: 100000,
                data_inicio_atividade: '2025-10-28',
                descricao_tipo_de_logradouro: 'RUA',
                logradouro: 'AUGUSTA',
                numero: '1200',
                bairro: 'CONSOLACAO',
                municipio: 'SAO PAULO',
                uf: 'SP',
                cep: '01304001',
                ddd_telefone_1: '1198765432',
                email: 'CONTATO@ZENAIDE.COM.BR',
                qsa: [
                  { nome_socio: 'MARCO AURELIO', qualificacao_socio: 'Sócio-Administrador' },
                ],
              },
            ],
          }),
          { status: 200 }
        );
      });

      globalThis.fetch = fetchMock as unknown as typeof fetch;

      const res = await searchRadarCompanies({
        cnae: '5611201',
        uf: 'SP',
        city: 'sao paulo',
        days: 0,
        minCapital: 50000,
        excludeMei: true,
        onlyDecisionMaker: true,
        onlyCellPhone: true,
        limit: 1,
      });

      expect(res.providerUsed).toBe('minhareceita');
      expect(res.scannedCount).toBe(3);
      expect(res.nextCursor).toBe('next-cursor-123');
      expect(res.hasMore).toBe(true);
      expect(res.leads).toHaveLength(1);
      expect(res.leads[0].cnpj).toBe('30209041000668');
      expect(res.leads[0].whatsapp).toBe('5511998765432');
      expect(res.leads[0].decisor?.nome).toBe('MARCO AURELIO');
      expect(res.leads[0].email).toBe('contato@zenaide.com.br');
    });

    it('never returns synthetic or mocked leads when Minha Receita returns no matching companies', async () => {
      globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('servicodados.ibge.gov.br')) {
          return new Response(JSON.stringify([]), { status: 200 });
        }
        return new Response(JSON.stringify({ data: [], cursor: null }), { status: 200 });
      }) as unknown as typeof fetch;

      const res = await searchRadarCompanies({
        cnae: '5611201',
        uf: 'SP',
        minCapital: 100000,
        onlyDecisionMaker: true,
        limit: 10,
      });

      expect(res.leads).toEqual([]);
      expect(res.providerUsed).toBe('minhareceita');
      expect(res.warning).toBeTruthy();
    });

    it('retries automatically on transient 502 from Minha Receita and falls back when tenant pg_local is unconfigured', async () => {
      let mrCalls = 0;
      globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('servicodados.ibge.gov.br')) {
          return new Response(JSON.stringify([{ id: 4216602, nome: 'São José' }]), { status: 200 });
        }
        mrCalls++;
        if (mrCalls === 1) {
          return new Response('Bad Gateway', { status: 502 });
        }
        return new Response(
          JSON.stringify({
            cursor: null,
            data: [
              {
                cnpj: '12345678000199',
                razao_social: 'PADARIA KOBRASOL LTDA',
                nome_fantasia: 'PADARIA KOBRASOL',
                situacao_cadastral: 2,
                descricao_situacao_cadastral: 'ATIVA',
                opcao_pelo_mei: false,
                codigo_porte: 1,
                cnae_fiscal: 4721102,
                cnae_fiscal_descricao: 'Padarias e confeitarias',
                capital_social: 60000,
                municipio: 'SAO JOSE',
                uf: 'SC',
                ddd_telefone_1: '48999991111',
                qsa: [{ nome_socio: 'CARLOS PAO', qualificacao_socio: 'Sócio-Administrador' }],
              },
            ],
          }),
          { status: 200 }
        );
      }) as unknown as typeof fetch;

      const res = await searchRadarCompanies(
        {
          cnae: '4721102',
          uf: 'SC',
          city: 'sao jose',
          days: 0,
          limit: 10,
        },
        { provider: 'pg_local' }
      );

      expect(mrCalls).toBe(2);
      expect(res.providerUsed).toBe('minhareceita');
      expect(res.leads).toHaveLength(1);
      expect(res.leads[0].nomeFantasia).toBe('PADARIA KOBRASOL');
    });
  });
});
