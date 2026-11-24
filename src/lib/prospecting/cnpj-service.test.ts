import { describe, it, expect, vi } from 'vitest';
import {
  cleanCnpj,
  formatCnpj,
  isDecisionMaker,
  fetchCnpjOnline,
} from './cnpj-service';

describe('CNPJ Prospecting & Enrichment Service', () => {
  it('cleans and formats CNPJs correctly', () => {
    expect(cleanCnpj('00.000.000/0001-91')).toBe('00000000000191');
    expect(cleanCnpj('00000000000191')).toBe('00000000000191');
    expect(formatCnpj('00000000000191')).toBe('00.000.000/0001-91');
  });

  it('correctly classifies decision-maker executive roles', () => {
    expect(isDecisionMaker('49-Sócio-Administrador')).toBe(true);
    expect(isDecisionMaker('Diretor Presidente')).toBe(true);
    expect(isDecisionMaker('Gerente Executivo')).toBe(true);
    expect(isDecisionMaker('Sócio Menor de Idade')).toBe(false);
    expect(isDecisionMaker('Procurador')).toBe(false);
  });

  it('parses BrasilAPI response into EnrichedCompany schema', async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        razao_social: 'EMPRESA TESTE SA',
        nome_fantasia: 'TESTE CO',
        cnpj: '12345678000199',
        cnae_fiscal: '6201501',
        cnae_fiscal_descricao: 'Desenvolvimento de programas de computador',
        cnaes_secundarios: [{ codigo: 6202300, descricao: 'Consultoria em TI' }],
        natureza_juridica: '205-4 - Sociedade Anônima Fechada',
        porte: 'DEMAIS',
        descricao_situacao_cadastral: 'ATIVA',
        data_inicio_atividade: '2015-08-10',
        capital_social: 500000,
        logradouro: 'RUA DAS TECNOLOGIAS',
        numero: '100',
        municipio: 'SAO PAULO',
        uf: 'SP',
        cep: '01000-000',
        ddd_telefone_1: '11999998888',
        email: 'contato@empresateste.com.br',
        qsa: [
          { nome_socio: 'MARLOS DIRETOR', qualificacao_socio: 'Diretor' },
          { nome_socio: 'CARLOS COTISTA', qualificacao_socio: 'Sócio' },
        ],
      }),
    } as unknown as Response);

    try {
      const company = await fetchCnpjOnline('12345678000199');
      expect(company.razaoSocial).toBe('EMPRESA TESTE SA');
      expect(company.porte).toBe('DEMAIS');
      expect(company.situacaoCadastral).toBe('ATIVA');
      expect(company.cnaePrincipal).toBe('6201501');
      expect(company.providerUsed).toBe('brasilapi');
      expect(company.qsa).toHaveLength(2);
      expect(company.qsa[0].is_decisor).toBe(true);
      expect(company.qsa[1].is_decisor).toBe(false);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('falls back automatically to Minha Receita / OpenCNPJ when BrasilAPI fails', async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = vi
      .fn()
      // 1st call: BrasilAPI 429 rate limit
      .mockResolvedValueOnce({
        ok: false,
        status: 429,
        json: async () => ({}),
      } as unknown as Response)
      // 2nd call: Minha Receita 200 OK
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          cnpj: '12345678000199',
          razao_social: 'EMPRESA MINHA RECEITA LTDA',
          nome_fantasia: 'MINHA RECEITA CO',
          cnae_fiscal: 4711302,
          cnae_fiscal_descricao: 'Supermercados',
          descricao_situacao_cadastral: 'ATIVA',
          municipio: 'SAO JOSE',
          uf: 'SC',
          ddd_telefone_1: '4833334444',
          qsa: [{ nome_socio: 'ANA SOCIA', qualificacao_socio: 'Sócio-Administrador' }],
        }),
      } as unknown as Response);

    try {
      const company = await fetchCnpjOnline('12345678000199');
      expect(company.razaoSocial).toBe('EMPRESA MINHA RECEITA LTDA');
      expect(company.providerUsed).toBe('minhareceita');
      expect(company.qsa[0].is_decisor).toBe(true);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('parses OpenCNPJ and CNPJá responses correctly', async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          razao_social: 'OPEN CNPJ LTDA',
          situacao_cadastral: 'Ativa',
          cnae_principal: '6201-5-00',
          cnae_principal_descricao: 'Software',
          municipio: 'FLORIANOPOLIS',
          uf: 'SC',
          ddd_telefone_1: '4830001000',
        }),
      } as unknown as Response)
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          alias: 'CNPJA TECH',
          status: { text: 'Ativa' },
          company: {
            name: 'CNPJA TECH LTDA',
            equity: 100000,
            size: { acronym: 'EPP' },
            members: [
              {
                role: { text: 'Diretor' },
                person: { name: 'JOAO DIRETOR' },
              },
            ],
          },
          mainActivity: { id: 6201501, text: 'Desenvolvimento' },
          address: { city: 'SAO JOSE', state: 'SC', zip: '88100000' },
          phones: [{ area: '48', number: '999990000' }],
          emails: [{ address: 'contato@cnpja.test' }],
        }),
      } as unknown as Response);

    try {
      const open = await fetchCnpjOnline('12345678000199', { provider: 'opencnpj' });
      expect(open.razaoSocial).toBe('OPEN CNPJ LTDA');
      expect(open.providerUsed).toBe('opencnpj');

      const cnpja = await fetchCnpjOnline('12345678000199', { provider: 'cnpja' });
      expect(cnpja.razaoSocial).toBe('CNPJA TECH LTDA');
      expect(cnpja.telefone).toBe('48999990000');
      expect(cnpja.email).toBe('contato@cnpja.test');
      expect(cnpja.qsa[0].is_decisor).toBe(true);
      expect(cnpja.providerUsed).toBe('cnpja');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('parses public CNPJ.ws response with estabelecimento and socios', async () => {
    const originalFetch = globalThis.fetch;
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        razao_social: 'PET SHOP SAO JOSE LTDA',
        capital_social: '120000.00',
        porte: { id: '01', descricao: 'Micro Empresa' },
        natureza_juridica: { id: '2062', descricao: 'Sociedade Empresária Limitada' },
        estabelecimento: {
          nome_fantasia: 'PET SAO JOSE',
          situacao_cadastral: 'Ativa',
          data_inicio_atividade: '2021-04-12',
          tipo_logradouro: 'Avenida',
          logradouro: 'Presidente Kennedy',
          numero: '850',
          bairro: 'Campinas',
          cep: '88101001',
          ddd1: '48',
          telefone1: '32415566',
          email: 'contato@petsaojose.com.br',
          atividade_principal: { id: '4789004', descricao: 'Comércio varejista de animais vivos e de artigos para animais de estimação' },
          atividades_secundarias: [{ id: '9609208', descricao: 'Higiene e embelezamento de animais domésticos' }],
          cidade: { nome: 'São José' },
          estado: { sigla: 'SC' },
        },
        socios: [
          {
            nome: 'MARIA SILVA',
            qualificacao_socio: { descricao: 'Sócio-Administrador' },
          },
        ],
      }),
    } as unknown as Response);
    globalThis.fetch = fetchMock;

    try {
      const company = await fetchCnpjOnline('12345678000199', { provider: 'cnpjws' });
      expect(fetchMock).toHaveBeenCalledWith(
        'https://publica.cnpj.ws/cnpj/12345678000199',
        expect.any(Object)
      );
      expect(company.providerUsed).toBe('cnpjws');
      expect(company.razaoSocial).toBe('PET SHOP SAO JOSE LTDA');
      expect(company.nomeFantasia).toBe('PET SAO JOSE');
      expect(company.telefone).toBe('4832415566');
      expect(company.municipio).toBe('São José');
      expect(company.uf).toBe('SC');
      expect(company.cnaePrincipal).toBe('4789004');
      expect(company.qsa[0].is_decisor).toBe(true);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
