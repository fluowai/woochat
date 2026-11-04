import { describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';

import {
  TaskValidationError,
  createTask,
  deleteTask,
  setTaskStatus,
} from './tasks';

function fakeDb(options: {
  insertError?: unknown;
  updateError?: unknown;
  deleteError?: unknown;
} = {}): {
  supabase: SupabaseClient;
  insertCalls: () => Record<string, unknown>[];
  updateCalls: () => { patch: Record<string, unknown>; eq: string[][] }[];
  deleteCalls: () => string[][];
} {
  const insertCalls: Record<string, unknown>[] = [];
  const updateCalls: { patch: Record<string, unknown>; eq: string[][] }[] = [];
  const deleteCalls: string[][] = [];

  const resolve = (v: { data: unknown; error: unknown }) =>
    Promise.resolve(v);

  const supabase = {
    from(table: string) {
      if (table === 'tasks') {
        const builder = {
          insert(rows: Record<string, unknown>) {
            insertCalls.push(rows);
            return {
              select: () => ({
                single: () =>
                  resolve({
                    data: { id: 'task-1' },
                    error: options.insertError ?? null,
                  }),
              }),
            };
          },
          update(patch: Record<string, unknown>) {
            const eq: string[][] = [];
            const builder = {
              eq: (col: string, val: string) => {
                eq.push([col, val]);
                return builder;
              },
              then: (res: (v: { data: unknown; error: unknown }) => unknown) => {
                updateCalls.push({ patch, eq: eq.slice() });
                return resolve({ data: null, error: options.updateError ?? null }).then(res);
              },
            };
            return builder;
          },
          delete() {
            const eq: string[][] = [];
            const builder = {
              eq: (col: string, val: string) => {
                eq.push([col, val]);
                return builder;
              },
              then: (res: (v: { data: unknown; error: unknown }) => unknown) => {
                deleteCalls.push(eq.flat());
                return resolve({ data: null, error: options.deleteError ?? null }).then(res);
              },
            };
            return builder;
          },
        };
        return builder;
      }
      return { then: (r: (v: unknown) => unknown) => Promise.resolve(r({ data: null, error: null })) };
    },
  } as unknown as SupabaseClient;

  return { supabase, insertCalls: () => insertCalls, updateCalls: () => updateCalls, deleteCalls: () => deleteCalls };
}

const base = {
  accountId: 'account-1',
  userId: 'user-1',
  title: 'Ligar para o lead',
};

describe('createTask', () => {
  it('inserts a minimal task with the account + creator', async () => {
    const { supabase, insertCalls } = fakeDb();
    await expect(createTask(supabase, base)).resolves.toEqual({ id: 'task-1' });

    const row = insertCalls()[0];
    expect(row).toMatchObject({
      account_id: 'account-1',
      user_id: 'user-1',
      title: 'Ligar para o lead',
      notes: null,
      due_at: null,
      priority: 'normal',
      assigned_to: null,
      contact_id: null,
      deal_id: null,
    });
  });

  it('passes through optional fields and trims the title', async () => {
    const { supabase, insertCalls } = fakeDb();
    await createTask(supabase, {
      ...base,
      title: '   Ligar   ',
      notes: 'manhã',
      dueAt: '2026-10-20T10:00:00.000Z',
      priority: 'high',
      assignedTo: 'user-2',
      contactId: 'contact-1',
      dealId: 'deal-1',
    });
    const row = insertCalls()[0];
    expect(row.title).toBe('Ligar');
    expect(row).toMatchObject({
      notes: 'manhã',
      due_at: '2026-10-20T10:00:00.000Z',
      priority: 'high',
      assigned_to: 'user-2',
      contact_id: 'contact-1',
      deal_id: 'deal-1',
    });
  });

  it('rejects an empty title', async () => {
    const { supabase } = fakeDb();
    await expect(createTask(supabase, { ...base, title: '   ' })).rejects.toBeInstanceOf(
      TaskValidationError,
    );
  });

  it('rejects an oversized title', async () => {
    const { supabase } = fakeDb();
    await expect(
      createTask(supabase, { ...base, title: 'x'.repeat(121) }),
    ).rejects.toBeInstanceOf(TaskValidationError);
  });

  it('rejects an invalid due date', async () => {
    const { supabase } = fakeDb();
    await expect(
      createTask(supabase, { ...base, dueAt: 'not-a-date' }),
    ).rejects.toBeInstanceOf(TaskValidationError);
  });

  it('surfaces a DB insert error', async () => {
    const { supabase } = fakeDb({
      insertError: { code: '42501', message: 'permission denied' },
    });
    await expect(createTask(supabase, base)).rejects.toMatchObject({
      code: '42501',
    });
  });
});

describe('setTaskStatus', () => {
  it('sets completed_at when marking done and scopes by account', async () => {
    const { supabase, updateCalls } = fakeDb();
    await expect(
      setTaskStatus(supabase, {
        accountId: 'account-1',
        taskId: 'task-1',
        status: 'done',
      }),
    ).resolves.toBe(true);

    const call = updateCalls()[0];
    expect(call.patch.status).toBe('done');
    expect(call.patch.completed_at).toBeTruthy();
    expect(call.eq).toEqual([
      ['id', 'task-1'],
      ['account_id', 'account-1'],
    ]);
  });

  it('resets completed_at when reopening a done task', async () => {
    const { supabase, updateCalls } = fakeDb();
    await setTaskStatus(supabase, {
      accountId: 'account-1',
      taskId: 'task-1',
      status: 'pending',
    });
    expect(updateCalls()[0].patch).toMatchObject({ status: 'pending', completed_at: null });
  });

  it('returns false on failure, without throwing', async () => {
    const { supabase } = fakeDb({ updateError: { code: '42501', message: 'denied' } });
    await expect(
      setTaskStatus(supabase, { accountId: 'a', taskId: 't', status: 'done' }),
    ).resolves.toBe(false);
  });

  it('rejects an unknown status', async () => {
    const { supabase } = fakeDb();
    await expect(
      setTaskStatus(supabase, { accountId: 'a', taskId: 't', status: 'archived' as never }),
    ).rejects.toBeInstanceOf(TaskValidationError);
  });
});

describe('deleteTask', () => {
  it('deletes scoped to account', async () => {
    const { supabase, deleteCalls } = fakeDb();
    await expect(
      deleteTask(supabase, { accountId: 'account-1', taskId: 'task-1' }),
    ).resolves.toBe(true);
    expect(deleteCalls()[0]).toEqual(['id', 'task-1', 'account_id', 'account-1']);
  });

  it('returns false when the DB rejects the delete', async () => {
    const { supabase } = fakeDb({ deleteError: { code: '42501', message: 'denied' } });
    await expect(
      deleteTask(supabase, { accountId: 'a', taskId: 't' }),
    ).resolves.toBe(false);
  });
});