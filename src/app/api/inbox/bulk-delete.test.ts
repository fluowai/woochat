import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockRequireRole = vi.fn();
const mockAdminFrom = vi.fn();

vi.mock('@/lib/auth/account', () => ({
  requireRole: (...args: unknown[]) => mockRequireRole(...args),
  toErrorResponse: (err: unknown) =>
    new Response(JSON.stringify({ error: (err as Error).message }), { status: 500 }),
}));

vi.mock('@/lib/flows/admin-client', () => ({
  supabaseAdmin: () => ({ from: (...args: unknown[]) => mockAdminFrom(...args) }),
}));

import { POST as deleteMessagesPost } from './messages/bulk-delete/route';
import { POST as deleteConversationsPost } from './conversations/bulk-delete/route';

describe('Inbox Bulk Delete APIs', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('rejects empty messageIds when deleteAll is false', async () => {
    mockRequireRole.mockResolvedValue({
      accountId: 'acc-1',
      userId: 'user-1',
      supabase: { from: vi.fn() },
    });

    const req = new Request('http://localhost/api/inbox/messages/bulk-delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ conversationId: 'conv-1', messageIds: [], deleteAll: false }),
    });

    const res = await deleteMessagesPost(req);
    expect(res.status).toBe(400);
  });

  it('deletes all messages for owned conversation and updates preview to null', async () => {
    const convSelectChain = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({
        data: { id: 'conv-1', account_id: 'acc-1' },
        error: null,
      }),
    };

    mockRequireRole.mockResolvedValue({
      accountId: 'acc-1',
      userId: 'user-1',
      supabase: { from: vi.fn().mockReturnValue(convSelectChain) },
    });

    const messagesDeleteChain = {
      delete: vi.fn().mockReturnThis(),
      eq: vi.fn().mockResolvedValue({ count: 5, error: null }),
    };
    const messagesLatestChain = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      order: vi.fn().mockReturnThis(),
      limit: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
    };
    const convUpdateChain = {
      update: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
    };
    convUpdateChain.eq.mockReturnValueOnce(convUpdateChain).mockResolvedValueOnce({ error: null });

    let msgCall = 0;
    mockAdminFrom.mockImplementation((table: string) => {
      if (table === 'messages') {
        msgCall++;
        return msgCall === 1 ? messagesDeleteChain : messagesLatestChain;
      }
      return convUpdateChain;
    });

    const req = new Request('http://localhost/api/inbox/messages/bulk-delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ conversationId: 'conv-1', deleteAll: true }),
    });

    const res = await deleteMessagesPost(req);
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.success).toBe(true);
    expect(json.deletedCount).toBe(5);
    expect(json.lastMessageText).toBeNull();
  });

  it('deletes selected conversations scoped to account', async () => {
    mockRequireRole.mockResolvedValue({
      accountId: 'acc-1',
      userId: 'user-1',
      supabase: { from: vi.fn() },
    });

    const convOwnedChain = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      in: vi.fn().mockResolvedValue({
        data: [{ id: 'conv-1' }, { id: 'conv-2' }],
        error: null,
      }),
    };
    const msgDelChain = {
      delete: vi.fn().mockReturnThis(),
      in: vi.fn().mockResolvedValue({ error: null }),
    };
    const convDelChain = {
      delete: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      in: vi.fn().mockResolvedValue({ count: 2, error: null }),
    };

    let convCall = 0;
    mockAdminFrom.mockImplementation((table: string) => {
      if (table === 'messages') return msgDelChain;
      convCall++;
      return convCall === 1 ? convOwnedChain : convDelChain;
    });

    const req = new Request('http://localhost/api/inbox/conversations/bulk-delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ conversationIds: ['conv-1', 'conv-2'] }),
    });

    const res = await deleteConversationsPost(req);
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.success).toBe(true);
    expect(json.deletedCount).toBe(2);
  });
});

