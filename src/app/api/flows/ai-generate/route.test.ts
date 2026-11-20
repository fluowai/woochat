import { beforeEach, describe, expect, it, vi } from 'vitest';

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
    // Simula fallback determinístico caso AI config seja nula
    mocks.loadAiConfig.mockResolvedValue(null);
  });

  it('generates the complete Tarot flow when user requests tarot consultation and NEVER medical clinic', async () => {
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

    // 1. O nome e o conteúdo NUNCA devem ser clínica médica
    expect(data.name).toContain('Tarô');
    expect(data.name).not.toContain('Clínica');
    expect(data.name).not.toContain('Médica');

    // 2. Nós essenciais de todas as 6 fases devem estar presentes
    const nodeTypes = data.nodes.map((n: any) => n.node_type);
    expect(nodeTypes).toContain('start');
    expect(nodeTypes).toContain('send_message');
    expect(nodeTypes).toContain('send_buttons');
    expect(nodeTypes).toContain('payment');
    expect(nodeTypes).toContain('webhook');
    expect(nodeTypes).toContain('ai_chat');
    expect(nodeTypes).toContain('send_media');

    // 3. Verifica o prompt do bloco de IA do Tarô
    const aiNode = data.nodes.find((n: any) => n.node_type === 'ai_chat');
    expect(aiNode).toBeDefined();
    expect(aiNode.config.system_prompt).toContain('Receba o tema, a pergunta e as cartas');

    // 4. Verifica geração automática do esquema Typebot compatível
    expect(data.typebot_json).toBeDefined();
    expect(Array.isArray(data.typebot_json.groups)).toBe(true);
    expect(data.typebot_json.groups.length).toBeGreaterThan(0);
  });

  it('generates real estate flow when requested', async () => {
    const request = new Request('http://localhost:3000/api/flows/ai-generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: 'Quero um funil para corretores de imóveis e apartamentos' }),
    });

    const response = await POST(request);
    const data = await response.json();
    expect(data.name).toContain('Imobiliária');
  });

  it('generates medical clinic only when real medical health context is requested', async () => {
    const request = new Request('http://localhost:3000/api/flows/ai-generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: 'Agendamento de exames e consultas para pacientes de clínica médica' }),
    });

    const response = await POST(request);
    const data = await response.json();
    expect(data.name).toContain('Clínica Médica');
  });
});
