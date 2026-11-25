import { describe, it, expect, vi, beforeEach } from 'vitest';
import { __resetRateLimitForTests } from '@/lib/rate-limit';
import { POST as postWebchatMessage } from './route';

vi.mock('@/lib/ai/admin-client', () => ({
  supabaseAdmin: vi.fn(),
}));

vi.mock('@/lib/ai/config', () => ({
  loadAiConfig: vi.fn(),
}));

vi.mock('@/lib/ai/context', () => ({
  buildConversationContext: vi.fn().mockResolvedValue([]),
}));

vi.mock('@/lib/ai/knowledge', () => ({
  retrieveKnowledge: vi.fn().mockResolvedValue([{ title: 'Doc', content: 'Conhecimento teste' }]),
}));

vi.mock('@/lib/ai/generate', () => ({
  generateReply: vi.fn().mockResolvedValue({
    text: 'Olá! Sou seu assistente de webchat. Como posso ajudar você hoje?',
    usage: { promptTokens: 50, completionTokens: 20 },
  }),
}));

vi.mock('@/lib/ai/usage', () => ({
  logAiUsage: vi.fn(),
}));

describe('Webchat Message API (Omnichannel)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    __resetRateLimitForTests();
    process.env.WEBCHAT_API_KEY = 'webchat-test-key';
  });

  it('validates required fields (accountId and message)', async () => {
    const req = new Request('http://localhost/api/webchat/message', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-webchat-key': 'webchat-test-key' },
      body: JSON.stringify({ message: 'Olá' }),
    });

    const res = await postWebchatMessage(req);
    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data.error).toBeDefined();
  });

  it('rejects requests without a valid widget key', async () => {
    const req = new Request('http://localhost/api/webchat/message', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-webchat-key': 'wrong-key' },
      body: JSON.stringify({ accountId: 'acc-123', message: 'Olá' }),
    });

    const res = await postWebchatMessage(req);
    expect(res.status).toBe(401);
  });

  it('creates contact, conversation with channel_type=webchat and returns reply with typingDelayMs', async () => {
    const { supabaseAdmin } = await import('@/lib/ai/admin-client');
    const { loadAiConfig } = await import('@/lib/ai/config');

    (loadAiConfig as any).mockResolvedValue({
      isActive: true,
      provider: 'freellm',
      model: 'auto',
      systemPrompt: 'Assistente webchat',
    });

    let insertedContact: any = null;
    let insertedConversation: any = null;
    let insertedMessages: any[] = [];

    const mockDb = {
      from: vi.fn((table: string) => {
        if (table === 'contacts') {
          return {
            select: () => ({
              eq: () => ({
                eq: () => ({
                  maybeSingle: () => Promise.resolve({ data: null }),
                }),
              }),
            }),
            insert: (payload: any) => {
              insertedContact = payload;
              return {
                select: () => ({
                  single: () => Promise.resolve({ data: { id: 'contact-web-1' }, error: null }),
                }),
              };
            },
          };
        }

        if (table === 'conversations') {
          return {
            select: () => ({
              eq: () => ({
                eq: () => ({
                  maybeSingle: () => Promise.resolve({ data: null }),
                }),
              }),
            }),
            insert: (payload: any) => {
              insertedConversation = payload;
              return {
                select: () => ({
                  single: () => Promise.resolve({ data: { id: 'conv-web-1' }, error: null }),
                }),
              };
            },
            update: () => ({
              eq: () => Promise.resolve({ error: null }),
            }),
          };
        }

        if (table === 'messages') {
          return {
            insert: (payload: any) => {
              insertedMessages.push(payload);
              return Promise.resolve({ error: null });
            },
          };
        }

        if (table === 'ai_agent_presets') {
          return {
            select: () => ({
              eq: () => ({
                eq: () => ({
                  contains: () => ({
                    limit: () => ({
                      maybeSingle: () =>
                        Promise.resolve({
                          data: {
                            id: 'agent-web-1',
                            name: 'Agente Webchat Especialista',
                            avatar_emoji: '💬',
                            niche: 'Vendas Web',
                            system_prompt: 'Você atende pelo site',
                            human_delay_enabled: true,
                            typing_speed_wpm: 50,
                          },
                        }),
                    }),
                  }),
                }),
              }),
            }),
          };
        }

        return {};
      }),
    };

    (supabaseAdmin as any).mockReturnValue(mockDb);

    const req = new Request('http://localhost/api/webchat/message', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-webchat-key': 'webchat-test-key' },
      body: JSON.stringify({
        accountId: '22222222-2222-4222-8222-222222222222',
        visitorId: 'visitor-abc-1',
        visitorName: 'Carlos Silva',
        message: 'Gostaria de saber mais sobre a plataforma',
      }),
    });

    const res = await postWebchatMessage(req);
    expect(res.status).toBe(200);
    const data = await res.json();

    expect(data.conversationId).toBe('conv-web-1');
    expect(data.reply).toContain('assistente de webchat');
    expect(data.agent.name).toBe('Agente Webchat Especialista');
    expect(data.agent.avatarEmoji).toBe('💬');
    expect(typeof data.typingDelayMs).toBe('number');
    expect(data.typingDelayMs).toBeGreaterThan(0);

    expect(insertedContact).toBeDefined();
    expect(insertedContact.name).toBe('Carlos Silva');
    expect(insertedConversation).toBeDefined();
    expect(insertedConversation.channel_type).toBe('webchat');
    expect(insertedMessages.length).toBe(2); // Inbound + Outbound
  });
});
