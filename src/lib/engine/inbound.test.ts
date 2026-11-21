import { describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { dispatchInboundToEngine } from './inbound';

vi.mock('./client', () => ({
  getEngineConfig: vi.fn().mockResolvedValue({
    is_enabled: true,
    engine_url: 'http://engine.test',
    api_token: null,
    workspace_id: null,
  }),
  WoodeskEngineClient: class {
    triggerWebhook = vi.fn().mockResolvedValue({ accepted: true, executionId: 'exec_1' });
  },
  logEngineEvent: vi.fn().mockResolvedValue(undefined),
}));

describe('dispatchInboundToEngine', () => {
  it('does nothing when there is no active binding', async () => {
    const query = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      then: undefined,
    };
    query.eq = vi.fn().mockReturnValueOnce(query).mockReturnValueOnce(query).mockResolvedValue({ data: [], error: null });
    const supabase = { from: vi.fn().mockReturnValue(query) } as unknown as SupabaseClient;

    await expect(dispatchInboundToEngine(supabase, 'acc_1', {
      contactId: 'c_1', contactPhone: '+5511999999999', messageText: 'Olá',
    })).resolves.toEqual({ dispatched: 0, skipped: true });
  });

  it('dispatches matching active bindings to the Engine', async () => {
    const query = { select: vi.fn().mockReturnThis(), eq: vi.fn() };
    query.eq.mockReturnValueOnce(query).mockReturnValueOnce(query).mockResolvedValue({
      data: [{ id: 'b_1', flow_id: 'f_1', inbound_webhook_token: 'token_1', event_match_value: 'preço' }], error: null,
    });
    const supabase = { from: vi.fn().mockReturnValue(query) } as unknown as SupabaseClient;

    await expect(dispatchInboundToEngine(supabase, 'acc_1', {
      contactId: 'c_1', contactPhone: '+5511999999999', messageText: 'Quero saber o preço',
    })).resolves.toEqual({ dispatched: 1, skipped: false });
  });
});
