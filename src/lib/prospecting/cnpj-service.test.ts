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
      expect(company.qsa).toHaveLength(2);
      expect(company.qsa[0].is_decisor).toBe(true);
      expect(company.qsa[1].is_decisor).toBe(false);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
