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

vi.mock('@/lib/integrations/tenant-integrations', () => ({
  getTenantIntegrationCredentials: vi.fn(async () => null),
}));

vi.mock('@/lib/platform/plan-quotas', () => ({
  checkAccountQuota: vi.fn(async (_accountId: string, resource: string) => ({
    allowed: true,
    resource,
    limit: Infinity,
    current: 0,
    remaining: Infinity,
  })),
}));

const searchRadarMock = vi.fn(async (params: { limit?: number }) => ({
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
      providerUsed: 'minhareceita',
    },
  ],
  total: 1,
  limit: params.limit ?? 25,
  providerUsed: 'minhareceita',
  scannedCount: 50,
  hasMore: false,
}));

vi.mock('@/lib/prospecting/radar-service', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/prospecting/radar-service')>();
  return {
    ...actual,
    searchRadarCompanies: (params: { limit?: number }) => searchRadarMock(params),
  };
});

describe('POST /api/prospecting/radar', () => {
  beforeEach(() => {
    insertMock.mockClear();
    searchRadarMock.mockClear();
  });

  it('returns filtered radar leads and handles unlimited quota (Infinity) properly', async () => {
    const req = new Request('http://localhost:3000/api/prospecting/radar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        cnae: '4789004',
        uf: 'SC',
        days: 0,
        minCapital: 50000,
        onlyDecisionMaker: true,
        onlyCellPhone: true,
        excludeMei: true,
        limit: 30,
        cursor: 'abc-123',
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);

    const json = await res.json();
    expect(json.leads).toBeDefined();
    expect(Array.isArray(json.leads)).toBe(true);
    expect(json.leads.length).toBeGreaterThan(0);
    expect(json.providerUsed).toBe('minhareceita');
    expect(searchRadarMock).toHaveBeenCalledWith(expect.objectContaining({ limit: 30, days: 0, cursor: 'abc-123' }));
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

  it('rejects negative days and out-of-range limit', async () => {
    const req = new Request('http://localhost:3000/api/prospecting/radar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ days: -1, limit: 101 }),
    });

    const res = await POST(req);
    expect(res.status).toBe(400);
    expect(insertMock).not.toHaveBeenCalled();
  });

  it('rejects unknown fields and non-numeric capital values', async () => {
    const req = new Request('http://localhost:3000/api/prospecting/radar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ minCapital: '50000', injected: true }),
    });

    const res = await POST(req);
    expect(res.status).toBe(400);
  });

  it('rejects malformed cnaes arrays', async () => {
    const req = new Request('http://localhost:3000/api/prospecting/radar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cnaes: ['5611201', "5611201' OR 1=1 --"] }),
    });

    const res = await POST(req);
    expect(res.status).toBe(400);
  });
});
