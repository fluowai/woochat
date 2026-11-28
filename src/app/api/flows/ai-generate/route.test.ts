import { beforeEach, describe, expect, it, vi } from 'vitest';
import { validateFlowForActivation } from '@/lib/flows/validate';

const mocks = vi.hoisted(() => ({
  requireRole: vi.fn(),
  loadAiConfig: vi.fn(),
  generateReply: vi.fn(),
}));

vi.mock('@/lib/auth/account', () => ({
  requireRole: mocks.requireRole,
  toErrorResponse: vi.fn((err: unknown) =>
    Response.json({ error: (err as Error).message || 'auth error' }, { status: 500 })
  ),
}));

vi.mock('@/lib/ai/config', () => ({
  loadAiConfig: mocks.loadAiConfig,
}));

vi.mock('@/lib/ai/generate', () => ({
  generateReply: mocks.generateReply,
}));

import { POST } from './route';

describe('POST /api/flows/ai-generate', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireRole.mockResolvedValue({
      supabase: {},
      accountId: 'acc-123',
      user: { id: 'usr-123', email: 'test@example.com' },
    });
    mocks.loadAiConfig.mockResolvedValue(null);
  });

  it('returns a strategic brief before generating the funnel', async () => {
    const request = new Request('http://localhost:3000/api/flows/ai-generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: 'strategy',
        prompt: 'funil para assessoria de marketing para imobiliárias com diagnóstico e agendamento',
      }),
    });

    const response = await POST(request);
    expect(response.status).toBe(200);
    const data = await response.json();
    expect(data.strategy.segment).toBe('Serviços B2B');
    expect(data.strategy.architecture).toBe('diagnosis');
    expect(data.strategy.qualificationCriteria).toContain('principal gargalo');
  });

  it('generates marketing agency funnel when asked for marketing advisory for real estate agencies and NEVER consumer apartment sales', async () => {
    const userPrompt = 'funil para qualificar leads para assessoria de marketing para imobiliarias';

    const request = new Request('http://localhost:3000/api/flows/ai-generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: userPrompt }),
    });

    const response = await POST(request);
    expect(response.status).toBe(200);

    const data = await response.json();

    // 1. O nome deve ser de Assessoria de Marketing e não venda de imóveis
    expect(data.name).toContain('Assessoria de Marketing');

    // 2. Não deve perguntar sobre comprar/alugar imóveis para consumidor final
    const allTexts = JSON.stringify(data.nodes);
    expect(allTexts).not.toContain('Comprar Imóvel');
    expect(allTexts).not.toContain('Alugar Imóvel');
    expect(allTexts).not.toContain('orcamento_imovel');

    // 3. Deve qualificar a imobiliária (corretores, investimento em anúncios, gargalos)
    expect(allTexts).toContain('corretores');
    expect(allTexts).toContain('anúncios');
    expect(allTexts).toContain('nome_empresa');

    // 4. Validação do WhatsApp deve ter 0 erros
    const issues = validateFlowForActivation(
      {
        name: data.name,
        trigger_type: 'keyword',
        trigger_config: data.trigger_config,
        entry_node_id: data.nodes[0]?.node_key || 'start',
      },
      data.nodes
    );
    const errors = issues.filter((i) => i.severity === 'error');
    expect(errors).toHaveLength(0);
  });

  it('generates consumer real estate flow when explicitly asked for apartment sales', async () => {
    const userPrompt = 'funil para imobiliária vender apartamentos e casas para compradores';

    const request = new Request('http://localhost:3000/api/flows/ai-generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: userPrompt }),
    });

    const response = await POST(request);
    expect(response.status).toBe(200);

    const data = await response.json();
    expect(data.name).toContain('Qualificação Imobiliária');
  });

  it('generates the complete Tarot flow conducted by AI with 0 validation errors', async () => {
    const userPrompt = `Crie um funil no Typebot para vender e entregar consultas de tarô por IA.`;

    const request = new Request('http://localhost:3000/api/flows/ai-generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: userPrompt }),
    });

    const response = await POST(request);
    expect(response.status).toBe(200);

    const data = await response.json();
    expect(data.name).toContain('Tarô');
    expect(data.name).not.toContain('Clínica');

    const issues = validateFlowForActivation(
      {
        name: data.name,
        trigger_type: 'keyword',
        trigger_config: data.trigger_config,
        entry_node_id: data.nodes[0]?.node_key || 'start',
      },
      data.nodes
    );
    const errors = issues.filter((i) => i.severity === 'error');
    expect(errors).toHaveLength(0);
  });
});
