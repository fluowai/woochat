import { describe, it, expect, vi } from 'vitest';
import { evaluateLeadWithIcp, type IcpDefinition } from './scoring-engine';

describe('ICP Definition and Lead Scoring Engine (0-100)', () => {
  const accountId = 'a0000000-0000-0000-0000-000000000001';

  const mockIcp: IcpDefinition = {
    id: 'icp-001',
    accountId,
    name: 'Clínicas e Saúde B2B',
    targetCnaes: ['8630504', '8630501'], // Atividade médica ambulatorial
    excludedCnaes: ['4711301'], // Comércio varejista
    targetStates: ['SP', 'RJ', 'PR'],
    targetCities: ['São Paulo', 'Curitiba'],
    targetCompanySizes: ['ME', 'EPP'],
    minCapitalSocial: 10000,
    positiveKeywords: ['odontologia', 'implantes', 'estética'],
    negativeKeywords: ['atacado', 'distribuidora'],
    weights: {
      cnae: 30,
      sizeAndCapital: 25,
      location: 15,
      aiSemantic: 30,
    },
  };

  it('immediately disqualifies companies with baixada/inapta status (0 score, Tier C)', async () => {
    const lead = {
      id: 'lead-001',
      name: 'Clínica Antiga Ltda',
      situacaoCadastral: 'BAIXADA',
      cnae: '8630504',
      state: 'SP',
    };

    const result = await evaluateLeadWithIcp(accountId, lead, mockIcp, { persist: false });

    expect(result.score).toBe(0);
    expect(result.tier).toBe('C');
    expect(result.status).toBe('disqualified');
    expect(result.summary).toMatch(/baixada/i);
  });

  it('immediately disqualifies companies with excluded CNAE', async () => {
    const lead = {
      id: 'lead-002',
      name: 'Supermercado Popular',
      situacaoCadastral: 'ATIVA',
      cnae: '4711301',
      state: 'SP',
    };

    const result = await evaluateLeadWithIcp(accountId, lead, mockIcp, { persist: false });

    expect(result.score).toBe(0);
    expect(result.tier).toBe('C');
    expect(result.status).toBe('disqualified');
    expect(result.summary).toMatch(/CNAE excluído/i);
  });

  it('scores high fit Tier A (>= 75) for perfectly matched target lead', async () => {
    const lead = {
      id: 'lead-003',
      name: 'Clínica Sorriso SP',
      situacaoCadastral: 'ATIVA',
      cnae: '8630504',
      porte: 'EPP',
      capitalSocial: 50000,
      state: 'SP',
      city: 'São Paulo',
    };

    const result = await evaluateLeadWithIcp(accountId, lead, mockIcp, { persist: false });

    expect(result.score).toBeGreaterThanOrEqual(75);
    expect(result.tier).toBe('A');
    expect(result.status).toBe('qualified');
    expect(result.breakdown.cnaeScore).toBe(30);
    expect(result.breakdown.sizeScore).toBe(25);
    expect(result.breakdown.locationScore).toBe(15);
  });

  it('handles snake_case weights from PostgreSQL JSONB without producing NaN', async () => {
    const dbIcp = {
      ...mockIcp,
      weights: {
        cnae: 30,
        size_and_capital: 25,
        location: 15,
        ai_semantic: 30,
      } as unknown as IcpDefinition['weights'],
    };

    const result = await evaluateLeadWithIcp(
      accountId,
      {
        id: 'lead-004',
        name: 'Clínica Modelo',
        situacaoCadastral: 'ATIVA',
        cnae: '8630504',
        porte: 'EPP',
        capitalSocial: 50000,
        state: 'SP',
        city: 'São Paulo',
      },
      dbIcp,
      { persist: false }
    );

    expect(Number.isFinite(result.score)).toBe(true);
    expect(result.score).toBe(85);
    expect(result.tier).toBe('A');
  });
});
