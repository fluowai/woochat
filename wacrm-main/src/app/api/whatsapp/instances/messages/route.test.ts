import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const mocks = vi.hoisted(() => ({
  getUser: vi.fn(),
  adminFrom: vi.fn(),
}));

vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(() => ({
    auth: { getUser: mocks.getUser },
  })),
}));

vi.mock('@supabase/supabase-js', () => ({
  createClient: vi.fn(() => ({
    from: mocks.adminFrom,
  })),
}));

import { GET, POST } from './route';

describe('/api/whatsapp/instances/messages', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('GET', () => {
    it('returns 401 if user is not authenticated', async () => {
      mocks.getUser.mockResolvedValueOnce({ data: { user: null } });

      const req = new NextRequest('http://localhost:3000/api/whatsapp/instances/messages');
      const res = await GET(req);

      expect(res.status).toBe(401);
      const json = await res.json();
      expect(json.error).toBe('Unauthorized');
    });

    it('returns formatted messages and instance counts when authenticated', async () => {
      mocks.getUser.mockResolvedValueOnce({
        data: {
          user: { id: 'user-123', email: 'test@example.com' },
        },
      });

      mocks.adminFrom.mockImplementation((table: string) => {
        if (table === 'profiles') {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: async () => ({
                  data: { account_id: 'account-123' },
                }),
              }),
            }),
          };
        }

        if (table === 'conversations') {
          return {
            select: (fields?: string) => {
              if (fields === 'id') {
                return {
                  eq: () => ({
                    data: [{ id: 'conv-1' }],
                    error: null,
                  }),
                };
              }
              return {
                eq: () => ({ count: 5 }),
              };
            },
          };
        }

        if (table === 'messages') {
          return {
            select: (_fields: string, opts?: { count?: string; head?: boolean }) => {
              if (opts?.count === 'exact') {
                const countObj = {
                  count: 12,
                  eq: (_col2: string, val2: string) => {
                    if (val2 === 'customer') return { count: 8 };
                    return { count: 12 };
                  },
                  in: (_col: string, _vals: string[]) => {
                    const inObj = {
                      count: 4,
                      eq: (_col2: string, val2: string) => {
                        if (val2 === 'customer') return { count: 8 };
                        return { count: 4 };
                      },
                      in: (_col3: string, _vals3: string[]) => ({ count: 4 }),
                    };
                    return inObj;
                  },
                };
                return {
                  in: () => countObj,
                };
              }

              // Messages list query
              const rangeFn = async () => ({
                data: [
                  {
                    id: 'msg-1',
                    message_id: 'wamid-1',
                    conversation_id: 'conv-1',
                    sender_type: 'customer',
                    content_type: 'text',
                    content_text: 'Olá, gostaria de saber mais.',
                    status: 'delivered',
                    created_at: '2026-10-23T18:00:00Z',
                    conversations: {
                      id: 'conv-1',
                      status: 'open',
                      unread_count: 1,
                      contacts: {
                        id: 'contact-1',
                        full_name: 'Mariana Silva',
                        phone: '+5511999999999',
                      },
                    },
                  },
                ],
                error: null,
              });
              return {
                order: () => ({
                  in: () => ({
                    range: rangeFn,
                  }),
                  range: rangeFn,
                }),
                in: () => ({
                  order: () => ({
                    range: rangeFn,
                  }),
                  range: rangeFn,
                }),
              };
            },
          };
        }

        return {
          select: () => ({
            eq: () => ({ count: 0 }),
          }),
        };
      });

      const req = new NextRequest('http://localhost:3000/api/whatsapp/instances/messages');
      const res = await GET(req);

      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.messages).toHaveLength(1);
      expect(json.messages[0]).toMatchObject({
        id: 'msg-1',
        contactName: 'Mariana Silva',
        contactPhone: '+5511999999999',
        contentText: 'Olá, gostaria de saber mais.',
        direction: 'inbound',
      });
      expect(json.total).toBe(12);
      expect(json.inboundCount).toBe(8);
      expect(json.outboundCount).toBe(4);
    });
  });

  describe('POST', () => {
    it('returns 401 if user is not authenticated', async () => {
      mocks.getUser.mockResolvedValueOnce({ data: { user: null } });

      const req = new NextRequest('http://localhost:3000/api/whatsapp/instances/messages', {
        method: 'POST',
        body: JSON.stringify({ action: 'sync' }),
      });
      const res = await POST(req);
      expect(res.status).toBe(401);
    });

    it('returns sync success response when authenticated', async () => {
      mocks.getUser.mockResolvedValueOnce({
        data: {
          user: { id: 'user-123', email: 'test@example.com' },
        },
      });

      mocks.adminFrom.mockImplementation((table: string) => {
        if (table === 'profiles') {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: async () => ({
                  data: { account_id: 'account-123' },
                }),
              }),
            }),
          };
        }

        if (table === 'messages') {
          return {
            select: () => ({
              eq: () => ({ count: 5 }),
            }),
          };
        }

        return {
          select: () => ({
            eq: () => ({ count: 0 }),
          }),
        };
      });

      const req = new NextRequest('http://localhost:3000/api/whatsapp/instances/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'sync' }),
      });

      const res = await POST(req);
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.success).toBe(true);
      expect(typeof json.totalMessages).toBe('number');
    });
  });
});