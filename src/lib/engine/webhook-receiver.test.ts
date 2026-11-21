import { createHmac } from 'crypto';
import { describe, expect, it, vi } from 'vitest';
import { processEngineWebhookEvent, verifyEngineSignature } from './webhook-receiver';
import type { SupabaseClient } from '@supabase/supabase-js';

vi.mock('@/lib/whatsapp/send-message', () => ({
  sendMessageToConversation: vi.fn().mockResolvedValue({ messageId: 'msg_1' }),
}));

describe('Woodesk Engine Webhook Receiver', () => {
  const secret = 'webhook-test-secret-123';
  const body = JSON.stringify({ event: 'flow.completed', flow_id: '123' });

  it('validates a valid HMAC signature', () => {
    const signature = createHmac('sha256', secret).update(body).digest('hex');
    expect(verifyEngineSignature(body, signature, secret)).toBe(true);
    expect(verifyEngineSignature(body, `sha256=${signature}`, secret)).toBe(true);
  });

  it('rejects an invalid HMAC signature', () => {
    expect(verifyEngineSignature(body, 'invalid_signature', secret)).toBe(false);
    expect(verifyEngineSignature(body, null, secret)).toBe(false);
  });

  it('processes message.send event and inserts into engine logs', async () => {
    const mockInsert = vi.fn().mockResolvedValue({ error: null });
    const mockSupabase = {
      from: vi.fn().mockReturnValue({
        insert: mockInsert,
      }),
    } as unknown as SupabaseClient;

    const res = await processEngineWebhookEvent(mockSupabase, 'acc_123', {
      event: 'message.send',
      contactPhone: '+5511999999999',
      messageContent: 'Olá do Woodesk Engine!',
      metadata: { conversation_id: 'conv_123' },
    });

    expect(res.success).toBe(true);
    expect(res.actionTaken).toBe('message_sent_by_wacrm');
    expect(mockInsert).toHaveBeenCalledWith(
      expect.objectContaining({
        account_id: 'acc_123',
        direction: 'inbound_from_engine',
        event_type: 'message.send',
        status: 'success',
      })
    );
  });

  it('processes human.handover event correctly', async () => {
    const mockInsert = vi.fn().mockResolvedValue({ error: null });
    const mockSupabase = {
      from: vi.fn().mockReturnValue({
        insert: mockInsert,
      }),
    } as unknown as SupabaseClient;

    const res = await processEngineWebhookEvent(mockSupabase, 'acc_123', {
      event: 'human.handover',
      contactPhone: '+5511999999999',
      flowId: 'flow_support',
    });

    expect(res.success).toBe(true);
    expect(res.actionTaken).toBe('handover_initiated');
  });
});
