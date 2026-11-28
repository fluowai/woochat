import { afterEach, describe, expect, it, vi } from 'vitest';
import { wahaProvider, wahaSessions } from './waha-provider';

afterEach(() => vi.restoreAllMocks());

describe('waha provider', () => {
  it('sends text using a WAHA session and chat id', async () => {
    vi.stubEnv('WAHA_BASE_URL', 'http://localhost:3000');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ id: 'waha-message-1' }), { status: 200 })));
    const result = await wahaProvider.sendText({ phoneNumberId: 'account_demo', accessToken: '', to: '5511999999999', text: 'Olá' });
    expect(result.messageId).toBe('waha-message-1');
    expect(fetch).toHaveBeenCalledWith('http://localhost:3000/api/sendText', expect.objectContaining({ method: 'POST' }));
    expect(JSON.parse((fetch as unknown as ReturnType<typeof vi.fn>).mock.calls[0][1].body)).toMatchObject({ session: 'account_demo', chatId: '5511999999999@c.us' });
  });

  it('normalizes authentication and transient errors', () => {
    expect(wahaProvider.normalizeError(Object.assign(new Error('unauthorized'), { status: 401 })).category).toBe('auth');
    expect(wahaProvider.normalizeError(Object.assign(new Error('busy'), { status: 503 })).retryable).toBe(true);
  });

  it('creates sessions with webhook events as an array of strings', async () => {
    vi.stubEnv('WAHA_WEBHOOK_URL', 'https://example.test/api/whatsapp/webhooks/waha');
    vi.stubEnv('WAHA_WEBHOOK_EVENTS', 'session.status,message');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { status: 201 })));

    await wahaSessions.create('account_demo');

    const body = JSON.parse((fetch as unknown as ReturnType<typeof vi.fn>).mock.calls[0][1].body);
    expect(body.config.webhooks[0].events).toEqual(['session.status', 'message']);
    expect(body.config.webhooks[0].events.every((event: unknown) => typeof event === 'string')).toBe(true);
  });

  it('accepts a JSON array from the webhook events environment variable', async () => {
    vi.stubEnv('WAHA_WEBHOOK_EVENTS', '["session.status","message"]');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { status: 201 })));

    await wahaSessions.create('account_demo');

    const body = JSON.parse((fetch as unknown as ReturnType<typeof vi.fn>).mock.calls[0][1].body);
    expect(body.config.webhooks[0].events).toEqual(['session.status', 'message']);
    expect(body.config.webhooks[0].url).toMatch(/^https?:\/\/.+\/api\/whatsapp\/webhooks\/waha/);
  });

  it('converts binary PNG QR responses into base64 data URLs', async () => {
    const pngBytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(pngBytes, {
          status: 200,
          headers: { 'content-type': 'image/png' },
        })
      )
    );

    const qr = await wahaSessions.qr('account_demo');
    expect(qr.mimetype).toBe('image/png');
    expect(qr.data).toMatch(/^data:image\/png;base64,/);
  });

  it('sends audio via /api/sendVoice with convert=true for native PTT voice notes', async () => {
    vi.stubEnv('WAHA_BASE_URL', 'http://localhost:3000');
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ id: 'waha-voice-1' }), { status: 200 })
      )
    );

    const result = await wahaProvider.sendMedia({
      phoneNumberId: 'account_demo',
      accessToken: '',
      to: '5511999999999',
      kind: 'audio',
      link: 'https://storage.wootech.com.br/woochat/voice.ogg',
    });

    expect(result.messageId).toBe('waha-voice-1');
    expect(fetch).toHaveBeenCalledWith(
      'http://localhost:3000/api/sendVoice',
      expect.objectContaining({ method: 'POST' })
    );
    const body = JSON.parse(
      (fetch as unknown as ReturnType<typeof vi.fn>).mock.calls[0][1].body
    );
    expect(body).toEqual({
      session: 'account_demo',
      chatId: '5511999999999@c.us',
      file: { url: 'https://storage.wootech.com.br/woochat/voice.ogg' },
      convert: true,
    });
  });

  it('sends documents/images via /api/sendFile', async () => {
    vi.stubEnv('WAHA_BASE_URL', 'http://localhost:3000');
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ id: 'waha-file-1' }), { status: 200 })
      )
    );

    const result = await wahaProvider.sendMedia({
      phoneNumberId: 'account_demo',
      accessToken: '',
      to: '5511999999999',
      kind: 'image',
      link: 'https://storage.wootech.com.br/woochat/photo.jpg',
      caption: 'Foto do imóvel',
    });

    expect(result.messageId).toBe('waha-file-1');
    expect(fetch).toHaveBeenCalledWith(
      'http://localhost:3000/api/sendFile',
      expect.objectContaining({ method: 'POST' })
    );
  });

  it('sends interactive buttons through WAHA', async () => {
    vi.stubEnv('WAHA_BASE_URL', 'http://localhost:3000');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ id: 'waha-buttons-1' }), { status: 201 })));

    const result = await wahaProvider.sendInteractiveButtons({
      phoneNumberId: 'account_demo',
      accessToken: '',
      to: '5511999999999',
      bodyText: 'Escolha uma opção',
      buttons: [{ id: 'sales', title: 'Vendas' }],
    });

    expect(result.messageId).toBe('waha-buttons-1');
    expect(fetch).toHaveBeenCalledWith('http://localhost:3000/api/sendButtons', expect.objectContaining({ method: 'POST' }));
    expect(JSON.parse((fetch as unknown as ReturnType<typeof vi.fn>).mock.calls[0][1].body)).toMatchObject({
      session: 'account_demo',
      chatId: '5511999999999@c.us',
      body: 'Escolha uma opção',
      buttons: [{ type: 'reply', text: 'Vendas', id: 'sales' }],
    });
  });

  it('sends interactive lists through WAHA', async () => {
    vi.stubEnv('WAHA_BASE_URL', 'http://localhost:3000');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ id: 'waha-list-1' }), { status: 201 })));

    const result = await wahaProvider.sendInteractiveList({
      phoneNumberId: 'account_demo',
      accessToken: '',
      to: '5511999999999',
      bodyText: 'Escolha uma opção',
      buttonLabel: 'Abrir menu',
      sections: [{ title: 'Menu', rows: [{ id: 'support', title: 'Suporte' }] }],
    });

    expect(result.messageId).toBe('waha-list-1');
    expect(fetch).toHaveBeenCalledWith('http://localhost:3000/api/sendList', expect.objectContaining({ method: 'POST' }));
    expect(JSON.parse((fetch as unknown as ReturnType<typeof vi.fn>).mock.calls[0][1].body).message).toMatchObject({
      description: 'Escolha uma opção',
      button: 'Abrir menu',
      sections: [{ title: 'Menu', rows: [{ title: 'Suporte', rowId: 'support' }] }],
    });
  });

  it('sends typing indicator via /api/startTyping with session and recipient', async () => {
    vi.stubEnv('WAHA_BASE_URL', 'http://localhost:3000');
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response('{}', { status: 200 }))
    );

    await wahaProvider.sendTypingIndicator({
      phoneNumberId: 'session_sales',
      accessToken: '',
      messageId: 'msg-123',
      to: '5511988887777',
    });

    expect(fetch).toHaveBeenCalledWith(
      'http://localhost:3000/api/startTyping',
      expect.objectContaining({ method: 'POST' })
    );
    const body = JSON.parse(
      (fetch as unknown as ReturnType<typeof vi.fn>).mock.calls[0][1].body
    );
    expect(body).toEqual({
      session: 'session_sales',
      chatId: '5511988887777@c.us',
    });
  });
});
