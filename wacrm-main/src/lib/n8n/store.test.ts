import { describe, expect, it } from 'vitest';

import { decrypt } from '@/lib/whatsapp/encryption';

import { serializeSelection, updateSelection, upsertSelection } from './store';

/**
 * A fake Supabase client that records what was written.
 *
 * `existing: false` makes the update match nothing, so the store
 * falls through to the insert path.
 */
function fakeDb(options: { existing?: boolean } = {}) {
  const updates: Record<string, unknown>[] = [];
  const inserts: Record<string, unknown>[] = [];

  const db = {
    from: (_table: string) => ({
      update: (values: Record<string, unknown>) => {
        updates.push(values);
        const chain: Record<string, unknown> = {};
        chain.eq = () => chain;
        chain.select = async () =>
          options.existing === false ? [] : [{ id: 'sel-1' }];
        return chain;
      },
      insert: async (row: Record<string, unknown>) => {
        inserts.push(row);
        return { error: null };
      },
    }),
  };

  return { db: db as never, updates, inserts };
}

const SELECTION = {
  accountId: 'acc-1',
  connectionId: 'conn-1',
  userId: 'user-1',
  workflowId: 'wf-1',
  name: 'Lead',
  isActive: true,
  triggerType: 'webhook' as const,
  triggerPath: 'lead',
  triggerMethod: 'POST' as const,
  events: ['message.received'],
  isEnabled: true,
};

describe('upsertSelection — the custom webhook header', () => {
  it('leaves the header alone when the caller says nothing about it', async () => {
    // Editing the event list must not wipe a header the customer
    // configured: the header columns are only written when the caller
    // mentions them.
    const { db, updates } = fakeDb();

    await upsertSelection(db, {
      ...SELECTION,
      webhookHeaderName: undefined,
      webhookHeaderValue: undefined,
    });

    expect(updates[0]).not.toHaveProperty('webhook_header_name');
    expect(updates[0]).not.toHaveProperty('webhook_header_value_enc');
  });

  it('stores the name in clear and encrypts the value', async () => {
    const { db, updates } = fakeDb();

    await upsertSelection(db, {
      ...SELECTION,
      webhookHeaderName: 'X-Webhook-Token',
      webhookHeaderValue: 'super-secret',
    });

    expect(updates[0].webhook_header_name).toBe('X-Webhook-Token');
    expect(updates[0].webhook_header_value_enc).not.toBe('super-secret');
    expect(decrypt(updates[0].webhook_header_value_enc as string)).toBe(
      'super-secret'
    );
  });

  it('keeps the stored value when only the name is renamed', async () => {
    const { db, updates } = fakeDb();

    await upsertSelection(db, {
      ...SELECTION,
      webhookHeaderName: 'X-Other-Name',
      webhookHeaderValue: undefined,
    });

    expect(updates[0].webhook_header_name).toBe('X-Other-Name');
    expect(updates[0]).not.toHaveProperty('webhook_header_value_enc');
  });

  it('clears the name and the value together', async () => {
    const { db, updates } = fakeDb();

    await upsertSelection(db, {
      ...SELECTION,
      webhookHeaderName: null,
      webhookHeaderValue: null,
    });

    expect(updates[0].webhook_header_name).toBeNull();
    expect(updates[0].webhook_header_value_enc).toBeNull();
  });
});

describe('updateSelection', () => {
  it('translates the camelCase patch into column names', async () => {
    // PostgREST turns an unknown key into `SET "isEnabled" = $1`,
    // which Postgres rejects — the patch must use the real columns.
    const { db, updates } = fakeDb();

    await updateSelection(db, 'acc-1', 'sel-1', { isEnabled: false });

    expect(updates[0]).toEqual({ is_enabled: false });
  });

  it('clears the header value together with its name', async () => {
    const { db, updates } = fakeDb();

    await updateSelection(db, 'acc-1', 'sel-1', {
      webhookHeaderName: null,
      webhookHeaderValue: null,
    });

    expect(updates[0].webhook_header_name).toBeNull();
    expect(updates[0].webhook_header_value_enc).toBeNull();
  });

  it('encrypts a new header value', async () => {
    const { db, updates } = fakeDb();

    await updateSelection(db, 'acc-1', 'sel-1', {
      webhookHeaderName: 'X-Token',
      webhookHeaderValue: 'secret',
    });

    expect(updates[0].webhook_header_name).toBe('X-Token');
    expect(decrypt(updates[0].webhook_header_value_enc as string)).toBe(
      'secret'
    );
  });
});

describe('serializeSelection', () => {
  it('exposes the header name but never the value', () => {
    const selection = serializeSelection({
      id: 'sel-1',
      workflow_id: 'wf-1',
      name: 'Lead',
      is_active: true,
      trigger_type: 'webhook',
      trigger_path: 'lead',
      trigger_method: 'POST',
      events: ['message.received'],
      is_enabled: true,
      last_triggered_at: null,
      trigger_count: 0,
      failure_count: 0,
      created_at: '2026-01-01T00:00:00.000Z',
      webhook_header_name: 'X-Webhook-Token',
    });

    expect(selection.webhookHeaderName).toBe('X-Webhook-Token');
    expect(selection).not.toHaveProperty('webhookHeaderValue');
  });

  it('reads a missing header as null', () => {
    const selection = serializeSelection({
      id: 'sel-1',
      workflow_id: 'wf-1',
      name: 'Lead',
      is_active: true,
      trigger_type: 'webhook',
      trigger_path: 'lead',
      trigger_method: 'POST',
      events: [],
      is_enabled: true,
      last_triggered_at: null,
      trigger_count: 0,
      failure_count: 0,
      created_at: '2026-01-01T00:00:00.000Z',
    });

    expect(selection.webhookHeaderName).toBeNull();
  });
});
