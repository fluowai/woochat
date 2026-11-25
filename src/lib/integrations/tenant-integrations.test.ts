import { describe, it, expect, vi } from 'vitest';
import { testIntegrationConnection } from './tenant-integrations';

vi.mock('node:dns/promises', () => ({
  lookup: vi.fn(async () => [{ address: '93.184.216.34', family: 4 }]),
}));

describe('Tenant Integrations Service', () => {
  it('validates google_places connection testing with missing key', async () => {
    const res = await testIntegrationConnection('google_places', { apiKey: '' });
    expect(res.ok).toBe(false);
    expect(res.message).toMatch(/ausente/i);
  });

  it('validates calendar connection with valid URL', async () => {
    const res = await testIntegrationConnection('calendar', {
      bookingUrl: 'https://cal.com/paulo-argolo/15min',
    });
    expect(res.ok).toBe(true);
  });

  it('rejects invalid calendar URL', async () => {
    const res = await testIntegrationConnection('calendar', {
      bookingUrl: 'not-a-valid-url',
    });
    expect(res.ok).toBe(false);
  });

  it('validates cnpj_provider with public BrasilAPI', async () => {
    // Mock global fetch to return ok
    const originalFetch = globalThis.fetch;
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ cnpj: '00000000000191', razao_social: 'BANCO DO BRASIL SA' }),
    } as unknown as Response);

    try {
      const res = await testIntegrationConnection('cnpj_provider', {}, { provider: 'brasilapi' });
      expect(res.ok).toBe(true);
      expect(res.message).toMatch(/perfeitamente/i);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('validates cnpj_provider with public CNPJ.ws', async () => {
    const originalFetch = globalThis.fetch;
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ razao_social: 'BANCO DO BRASIL SA' }),
    } as unknown as Response);
    globalThis.fetch = fetchMock;

    try {
      const res = await testIntegrationConnection('cnpj_provider', {}, { provider: 'cnpjws' });
      expect(res.ok).toBe(true);
      expect(fetchMock).toHaveBeenCalledWith(
        'https://publica.cnpj.ws/cnpj/00000000000191',
        expect.any(Object)
      );
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('validates google_places openstreetmap provider without API key', async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => [{ place_id: 1 }],
    } as unknown as Response);

    try {
      const res = await testIntegrationConnection('google_places', {}, { provider: 'openstreetmap' });
      expect(res.ok).toBe(true);
      expect(res.message).toMatch(/WooChat Instantâneo/i);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('validates ai_provider with openai mock', async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ data: [{ id: 'gpt-4o' }] }),
    } as unknown as Response);

    try {
      const res = await testIntegrationConnection('ai_provider', { apiKey: 'sk-test-123' }, { provider: 'openai' });
      expect(res.ok).toBe(true);
      expect(res.message).toMatch(/validada/i);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('blocks localhost custom LLM endpoints before fetching', async () => {
    const originalFetch = globalThis.fetch;
    const fetchMock = vi.fn();
    globalThis.fetch = fetchMock;

    try {
      const res = await testIntegrationConnection(
        'ai_provider',
        { apiKey: 'sk-test' },
        { provider: 'custom', baseUrl: 'http://127.0.0.1:11434/v1' }
      );
      expect(res.ok).toBe(false);
      expect(res.message).toMatch(/SSRF|bloqueada/i);
      expect(fetchMock).not.toHaveBeenCalled();
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('blocks private Minha Receita and Stone base URLs', async () => {
    const originalFetch = globalThis.fetch;
    const fetchMock = vi.fn();
    globalThis.fetch = fetchMock;

    try {
      const cnpj = await testIntegrationConnection(
        'cnpj_provider',
        {},
        { provider: 'minhareceita', baseUrl: 'http://192.168.1.10' }
      );
      const stone = await testIntegrationConnection(
        'payment_provider',
        { accessToken: 'token' },
        { provider: 'stone_infinity_pay', baseUrl: 'http://169.254.169.254' }
      );

      expect(cnpj.ok).toBe(false);
      expect(stone.ok).toBe(false);
      expect(cnpj.message).toMatch(/SSRF|bloqueada/i);
      expect(stone.message).toMatch(/SSRF|bloqueada/i);
      expect(fetchMock).not.toHaveBeenCalled();
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('blocks non-http webhook URLs', async () => {
    const res = await testIntegrationConnection(
      'webhook',
      { url: 'file:///etc/passwd' },
      {}
    );
    expect(res.ok).toBe(false);
    expect(res.message).toMatch(/bloqueada|inválida/i);
  });
});
