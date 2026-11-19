import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GET as getPresets, POST as postPresets } from './route';
import { POST as applyPreset } from './apply/route';

vi.mock('@/lib/auth/account', () => ({
  requireRole: vi.fn(),
  toErrorResponse: (err: any) =>
    new Response(JSON.stringify({ error: err?.message || 'Error' }), { status: 500 }),
}));

describe('AI Agent Presets & Templates API', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('GET /api/ai/presets returns built-in templates and saved presets', async () => {
    const { requireRole } = await import('@/lib/auth/account');
    const mockSelect = vi.fn().mockReturnValue({
      eq: vi.fn().mockReturnValue({
        order: vi.fn().mockReturnValue({
          order: vi.fn().mockResolvedValue({
            data: [
              {
                id: 'preset-1',
                name: 'Meu Agente Teste',
                niche: 'Odonto',
              },
            ],
            error: null,
          }),
        }),
      }),
    });

    (requireRole as any).mockResolvedValue({
      supabase: {
        from: vi.fn().mockReturnValue({
          select: mockSelect,
        }),
      },
      accountId: 'acc-123',
      userId: 'user-123',
    });

    const res = await getPresets();
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(Array.isArray(data.builtIn)).toBe(true);
    expect(data.builtIn.length).toBeGreaterThanOrEqual(20);
    expect(data.saved.length).toBe(1);
    expect(data.saved[0].name).toBe('Meu Agente Teste');
  });

  it('POST /api/ai/presets/apply applies a template to ai_configs and sdr_configurations', async () => {
    const { requireRole } = await import('@/lib/auth/account');

    let updatedAiConfig: any = null;
    let updatedSdr: any = null;

    const mockSupabase = {
      from: (table: string) => {
        if (table === 'ai_configs') {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: () => Promise.resolve({ data: { id: 'ai-cfg-1', provider: 'freellm' } }),
              }),
            }),
            update: (payload: any) => {
              updatedAiConfig = payload;
              return { eq: () => Promise.resolve({ error: null }) };
            },
          };
        }
        if (table === 'sdr_configurations') {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: () => Promise.resolve({ data: { id: 'sdr-cfg-1', handoff_rules: { min_bant_score: 75 } } }),
              }),
            }),
            update: (payload: any) => {
              updatedSdr = payload;
              return { eq: () => Promise.resolve({ error: null }) };
            },
          };
        }
        return {};
      },
    };

    (requireRole as any).mockResolvedValue({
      supabase: mockSupabase,
      accountId: 'acc-123',
      userId: 'user-123',
    });

    const request = new Request('http://localhost/api/ai/presets/apply', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ templateId: 'local_dental_clinic' }),
    });

    const res = await applyPreset(request);
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data.success).toBe(true);
    expect(updatedAiConfig).toBeDefined();
    expect(updatedAiConfig.is_active).toBe(true);
    expect(updatedAiConfig.system_prompt).toContain('Camila');
    expect(updatedSdr).toBeDefined();
    expect(updatedSdr.is_active).toBe(true);
    expect(updatedSdr.agent_name).toContain('Camila');
    expect(updatedSdr.objection_playbook.length).toBeGreaterThanOrEqual(3);
  });
});
