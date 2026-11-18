import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';
import { GET, POST } from './route';

const mockHeaders = {
  Cookie: 'woodesk-mock-auth=true',
};

describe('/api/woocalls/session route', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    vi.resetAllMocks();
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('returns offline status if WaCalls daemon is unreachable', async () => {
    global.fetch = vi.fn().mockRejectedValue(new Error('Connection refused'));

    const req = new NextRequest('http://localhost:3000/api/woocalls/session', {
      headers: mockHeaders,
    });
    const res = await GET(req);
    const data = await res.json();

    expect(data.engineOnline).toBe(false);
    expect(data.status).toBe('offline');
    expect(data.phone).toBeNull();
  });

  it('returns connected status if a session is already paired', async () => {
    global.fetch = vi.fn().mockImplementation((url: string) => {
      if (url.includes('/api/events')) {
        return Promise.resolve({
          ok: true,
          body: {
            getReader: () => ({
              read: () => Promise.resolve({ value: undefined, done: true }),
            }),
          },
        });
      }
      return Promise.resolve({
        ok: true,
        json: () =>
          Promise.resolve({
            sessions: [
              {
                id: 'sess-123',
                name: 'Linha Principal',
                jid: '5511999887766:1@s.whatsapp.net',
                paired: true,
                state: 'open',
              },
            ],
          }),
      });
    });

    const req = new NextRequest('http://localhost:3000/api/woocalls/session', {
      headers: mockHeaders,
    });
    const res = await GET(req);
    const data = await res.json();

    expect(data.engineOnline).toBe(true);
    expect(data.status).toBe('connected');
    expect(data.sessionId).toBe('sess-123');
    expect(data.phone).toBe('+5511999887766');
  });

  it('creates session and handles pairing request in POST', async () => {
    global.fetch = vi.fn().mockImplementation((url: string, opts?: RequestInit) => {
      if (url.includes('/api/events')) {
        return Promise.resolve({
          ok: true,
          body: {
            getReader: () => {
              let delivered = false;
              return {
                read: () => {
                  if (!delivered) {
                    delivered = true;
                    const eventData = JSON.stringify({
                      type: 'session-qr',
                      sessionId: 'sess-new',
                      qr: '2@fake-qr-code-payload-for-testing',
                    });
                    return Promise.resolve({
                      value: new TextEncoder().encode(`data: ${eventData}\n\n`),
                      done: false,
                    });
                  }
                  return Promise.resolve({ value: undefined, done: true });
                },
              };
            },
          },
        });
      }

      if (url.endsWith('/api/sessions') && opts?.method === 'POST') {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ id: 'sess-new' }),
        });
      }

      if (url.endsWith('/api/sessions')) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ sessions: [] }),
        });
      }

      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ id: 'sess-new' }),
      });
    });

    const req = new NextRequest('http://localhost:3000/api/woocalls/session', {
      method: 'POST',
      headers: mockHeaders,
      body: JSON.stringify({ action: 'start_session' }),
    });

    const res = await POST(req);
    const data = await res.json();

    expect(data.success).toBe(true);
    expect(data.sessionId).toBe('sess-new');
    expect(data.status).toBe('scan_qr');
    expect(data.qrCode).toContain('data:image/');
  });
});
