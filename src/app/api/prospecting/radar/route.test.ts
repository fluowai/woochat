import { describe, it, expect, vi } from 'vitest';
import { POST } from './route';

vi.mock('@/lib/auth/account', () => ({
  getCurrentAccount: vi.fn(async () => ({
    accountId: 'acc-test-123',
    userId: 'user-test-123',
    role: 'owner',
    supabase: {},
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

describe('POST /api/prospecting/radar', () => {
  it('returns filtered radar leads with capital social and decision maker', async () => {
    const req = new Request('http://localhost:3000/api/prospecting/radar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        cnae: '5611201',
        uf: 'SP',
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
