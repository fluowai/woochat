import { afterEach, describe, expect, it, vi } from 'vitest';
import { wahaProvider } from './waha-provider';

afterEach(() => vi.restoreAllMocks());

describe('waha provider', () => {
  it('sends text using a WAHA session and chat id', async () => {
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
});
