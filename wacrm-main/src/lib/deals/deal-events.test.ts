import { describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';

import { recordDealStageChange } from './deal-events';

function fakeDb(options: { insertError?: unknown } = {}): {
  supabase: SupabaseClient;
  getInsertCalls: () => Record<string, unknown>[];
} {
  const calls: Record<string, unknown>[] = [];
  const supabase = {
    from(table: string) {
      return {
        insert(rows: unknown) {
          if (table === 'deal_events') calls.push(rows as Record<string, unknown>);
          return { then: (resolve: (v: unknown) => unknown) =>
            Promise.resolve(resolve({ data: null, error: options.insertError ?? null })) };
        },
      };
    },
  } as unknown as SupabaseClient;
  return { supabase, getInsertCalls: () => calls };
}

const input = {
  accountId: 'account-1',
  userId: 'user-1',
  dealId: 'deal-1',
  fromStageId: 'stage-1',
  toStageId: 'stage-2',
};

describe('recordDealStageChange', () => {
  it('writes a stage_changed event with account + actor', async () => {
    const { supabase, getInsertCalls } = fakeDb();
    await expect(recordDealStageChange(supabase, input)).resolves.toBe(true);

    const row = getInsertCalls()[0];
    expect(row).toMatchObject({
      account_id: 'account-1',
      actor_user_id: 'user-1',
      deal_id: 'deal-1',
      event_type: 'stage_changed',
      from_stage_id: 'stage-1',
      to_stage_id: 'stage-2',
    });
  });

  it('supports a null fromStageId (first placement)', async () => {
    const { supabase, getInsertCalls } = fakeDb();
    await recordDealStageChange(supabase, { ...input, fromStageId: null });
    expect(getInsertCalls()[0]).toMatchObject({ from_stage_id: null });
  });

  it('returns false instead of throwing on insert failure', async () => {
    const { supabase } = fakeDb({ insertError: { code: '42501', message: 'denied' } });
    await expect(recordDealStageChange(supabase, input)).resolves.toBe(false);
  });
});