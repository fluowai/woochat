import { describe, it, expect, vi, beforeEach } from 'vitest';
import { POST } from './route';

const insertMock = vi.fn(async () => ({ error: null }));

vi.mock('@/lib/auth/account', () => ({
  getCurrentAccount: vi.fn(async () => ({
    accountId: 'acc-test-123',
    userId: 'user-test-123',
    role: 'owner',
    supabase: {
      from: vi.fn(() => ({
        insert: insertMock,
      })),
    },
  })),
  toErrorResponse: vi.fn((err) => {
    return new Response(JSON.stringify({ error: err?.message || 'Erro' }), {
      status: 500,
    });
  }),
}));

vi.mock('@/lib/saas/modules', () => ({
  requireModule: vi.fn(async () => undefined),
}));

vi.mock('@/lib/platform/plan-quotas', () => ({
  checkAccountQuota: vi.fn(async (_accountId: string, resource: string) => ({
    allowed: true,
    resource,
    limit: 100,
    current: 0,
    remaining: 100,
  })),
}));

vi.mock('@/lib/prospecting/radar-service', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/prospecting/radar-service')>();
  return {
    ...actual,
    searchRadarCompanies: vi.fn(async () => ({
      leads: [
        {
          cnpj: '12345678000199',
          cnpjFormatted: '12.345.678/0001-99',
          razaoSocial: 'PET SHOP SAO JOSE LTDA',
          nomeFantasia: 'PET SAO JOSE',
          cnaePrincipal: '4789004',
          capitalSocial: 80000,
          capitalSocialFormatted: 'R$ 80.000',
          dataAbertura: '2026-09-01',
          situacao: 'ATIVA',
          porte: 'ME',
          uf: 'SC',
          municipio: 'São José',
          whatsapp: '5548999990000',
          isMei: false,
          decisor: {
            nome: 'MARIA SILVA',
            qualificacao: 'Sócio-Administrador',
            cargo: 'Sócio-Administrador',
            isDecisor: true,
          },
          socios: [],
          source: 'radar_receita_federal',
          providerUsed: 'cnpj-data-pipeline',
        },
      ],
      total: 1,
      limit: 25,
      providerUsed: 'cnpj-data-pipeline',
    })),
  };
});

describe('POST /api/prospecting/radar', () => {
  beforeEach(() => {
    insertMock.mockClear();
  });

  it('returns filtered radar leads with capital social and decision maker', async () => {
    const req = new Request('http://localhost:3000/api/prospecting/radar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        cnae: '4789004',
        uf: 'SC',
        days: 90,
        minCapital: 50000,
        onlyDecisionMaker: true,
        onlyCellPhone: true,
        excludeMei: true,
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);

    const json = await res.json();
    expect(json.leads).toBeDefined();
    expect(Array.isArray(json.leads)).toBe(true);
    expect(json.leads.length).toBeGreaterThan(0);

    const first = json.leads[0];
    expect(first.cnpj).toBeDefined();
    expect(first.capitalSocial).toBeGreaterThanOrEqual(50000);
    expect(first.decisor).toBeDefined();
    expect(first.decisor.isDecisor).toBe(true);
    expect(first.whatsapp).toBeDefined();
    expect(insertMock).toHaveBeenCalledTimes(1);
  });

  it('rejects invalid JSON payload', async () => {
    const req = new Request('http://localhost:3000/api/prospecting/radar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: 'invalid-json',
    });

    const res = await POST(req);
    expect(res.status).toBe(400);
  });
});
