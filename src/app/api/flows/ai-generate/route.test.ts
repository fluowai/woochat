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

  it('generates the complete Tarot flow conducted by AI with 0 validation errors', async () => {
    const userPrompt = `Crie um funil no Typebot para vender e entregar consultas de tarô por IA. Use português do Brasil, mensagens curtas e uma experiência pensada para celular.

1. ABERTURA
Mostre os botões “Fazer consulta”, “Como funciona”, “Já paguei” e “Suporte”. Informe que a leitura é gerada por IA para reflexão e entretenimento.

2. CONSULTA
Peça o tema (amor, trabalho, decisões ou leitura geral) e a pergunta do cliente. Permita seguir sem escrever uma pergunta. Ofereça dois planos com preços editáveis:
- 3 cartas — R$ 19,90: situação atual, ponto de atenção e caminho a considerar.
- 5 cartas — R$ 39,90: situação atual, influência, ponto de atenção, possibilidade e caminho a considerar.
Mostre o resumo do pedido antes de abrir o checkout.

3. PAGAMENTO
Gere um checkout Pix e inclua o botão “Verificar pagamento”. O backend deve validar a confirmação do provedor antes de liberar a consulta. Se estiver pendente, permita verificar de novo. Se expirar, ofereça um novo checkout.

4. SORTEIO
Após o pagamento, sorteie no backend 3 ou 5 cartas de um baralho de 78, sem repetir cartas na mesma tiragem. Salve as cartas e sua ordem uma única vez por pedido. Se o cliente voltar ou a geração falhar, reutilize a tiragem salva.

5. BLOCO DE IA
Use este prompt: “Receba o tema, a pergunta e as cartas já sorteadas com suas posições. Interprete cada carta na ordem recebida e escreva uma síntese com um próximo passo de reflexão. Use linguagem acolhedora, sem certezas sobre o futuro. Retorne os textos de cada posição e a síntese em campos separados para exibição no Typebot.”

6. IMAGEM E ENTREGA
Monte automaticamente um PNG com as imagens reais do baralho, na ordem sorteada, com o nome de cada carta e sua posição. Exiba primeiro o tabuleiro e depois a leitura. Inclua “Abrir imagem”, “Recuperar consulta” por link seguro e “Fazer nova consulta”.`;

    const request = new Request('http://localhost:3000/api/flows/ai-generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: userPrompt }),
    });

    const response = await POST(request);
    expect(response.status).toBe(200);

    const data = await response.json();

    // 1. O nome deve ser Tarô e nunca Clínica
    expect(data.name).toContain('Tarô');
    expect(data.name).not.toContain('Clínica');

    // 2. A consulta deve ser realizada pelo nó de IA (ai_chat)
    const aiNode = data.nodes.find((n: any) => n.node_type === 'ai_chat');
    expect(aiNode).toBeDefined();
    expect(aiNode.config.system_prompt).toContain('Mestra e Oráculo de Tarô');
    expect(aiNode.config.save_to_var).toBe('leitura_taro');

    // 3. Validação estrita do WhatsApp: zero erros!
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

    // 4. Nenhum botão deve ter mais de 20 caracteres
    const buttonNodes = data.nodes.filter((n: any) => n.node_type === 'send_buttons');
    for (const bNode of buttonNodes) {
      const buttons = bNode.config.buttons || [];
      expect(buttons.length).toBeLessThanOrEqual(3);
      for (const btn of buttons) {
        expect(btn.title.length).toBeLessThanOrEqual(20);
      }
    }

    // 5. Verifica typebot_json exportado
    expect(data.typebot_json).toBeDefined();
    expect(data.typebot_json.groups.length).toBeGreaterThan(0);
  });
});
