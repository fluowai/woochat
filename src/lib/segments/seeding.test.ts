import { describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';

import {
  getAccountSegment,
  loadAccountSegment,
  seedSegmentResources,
  setAccountSegment,
} from './seeding';

type TableName = 'accounts' | 'pipelines' | 'pipeline_stages' | 'custom_fields';

interface FakeOptions {
  account?: { id?: string; segment?: string } | null;
  accountError?: unknown;
  existingPipeline?: { id: string } | null;
  existingCustomField?: { id: string } | null;
  pipelineInsertError?: unknown;
  stageInsertError?: unknown;
  customFieldError?: unknown;
  updateError?: unknown;
}

/**
 * Minimal Supabase builder fake. Supabase builders are thenables; are
 * seedSegmentResources awaits bare chains (`.insert().select()`) this
 * fake provides a `then` that resolves the terminal { data, error }.
 */
function fakeDb(options: FakeOptions = {}): SupabaseClient {
  const account =
    options.account === undefined
      ? { id: 'account-1', segment: 'imobiliarias' }
      : options.account;
  const existingPipeline = options.existingPipeline ?? null;
  const existingCustomField = options.existingCustomField ?? null;

  return {
    from(table: TableName) {
      let insertedRows: unknown[] = [];
      let updatedRows: unknown[] = [];

      const builder = {
        select: () => builder,
        eq: () => builder,
        limit: () => builder,
        order: () => builder,
        insert: (rows: unknown) => {
          insertedRows = Array.isArray(rows) ? rows : [rows];
          return builder;
        },
        update: (rows: unknown) => {
          updatedRows = Array.isArray(rows) ? rows : [rows];
          return builder;
        },
        maybeSingle: async () => {
          if (table === 'accounts') {
            return options.accountError
              ? { data: null, error: options.accountError }
              : { data: account, error: null };
          }
          if (table === 'pipelines') return { data: existingPipeline, error: null };
          if (table === 'custom_fields') return { data: existingCustomField, error: null };
          return { data: null, error: null };
        },
        single: async () => {
          if (table === 'pipelines' && insertedRows.length > 0) {
            return options.pipelineInsertError
              ? { data: null, error: options.pipelineInsertError }
              : { data: { id: 'pipeline-1' }, error: null };
          }
          return { data: null, error: null };
        },
        then: (resolve: (v: { data: unknown[] | null; error: unknown }) => unknown) => {
          if (table === 'accounts' && updatedRows.length > 0) {
            return Promise.resolve(
              resolve({
                data: options.updateError ? null : updatedRows,
                error: options.updateError ?? null,
              }),
            );
          }
          if (table === 'pipeline_stages' && insertedRows.length > 0) {
            const stages = insertedRows.map((_, i) => ({ id: `stage-${i}` }));
            return Promise.resolve(
              resolve(
                options.stageInsertError
                  ? { data: null, error: options.stageInsertError }
                  : { data: stages, error: null },
              ),
            );
          }
          if (table === 'custom_fields' && insertedRows.length > 0) {
            return Promise.resolve(
              resolve({ data: null, error: options.customFieldError ?? null }),
            );
          }
          return Promise.resolve(resolve({ data: null, error: null }));
        },
      };

      return builder;
    },
  } as unknown as SupabaseClient;
}

describe('loadAccountSegment', () => {
  it('reads imobiliarias from the account', async () => {
    const db = fakeDb({ account: { id: 'a1', segment: 'imobiliarias' } });
    await expect(loadAccountSegment(db, 'a1')).resolves.toEqual({
      available: true,
      segmentId: 'imobiliarias',
    });
  });

  it('reports available=false when the column is missing (pre-047)', async () => {
    const db = fakeDb({
      account: null,
      accountError: { code: 'PGRST204', message: 'Could not find the column segment' },
    });
    await expect(loadAccountSegment(db, 'a1')).resolves.toEqual({
      available: false,
      segmentId: null,
    });
  });

  it('keeps any stored value even if unknown', async () => {
    const db = fakeDb({ account: { id: 'a1', segment: 'agricultura' } });
    const { available, segmentId } = await loadAccountSegment(db, 'a1');
    expect(available).toBe(true);
    expect(segmentId).toBe('agricultura');
  });
});

describe('seedSegmentResources', () => {
  const input = { accountId: 'account-1', userId: 'user-1' };

  it('returns the legacy flag without writing when pre-047', async () => {
    const db = fakeDb({ account: null, accountError: { code: 'PGRST204' } });
    const result = await seedSegmentResources(db, input);
    expect(result).toMatchObject({
      legacy: true,
      pipelineCreated: false,
      stagesInserted: 0,
    });
  });

  it('creates the imobiliarias pipeline with its 8 stages', async () => {
    const db = fakeDb({ account: { id: 'a1', segment: 'imobiliarias' } });
    const fromSpy = vi.spyOn(db, 'from');
    const result = await seedSegmentResources(db, input);

    expect(result.legacy).toBe(false);
    expect(result.segment.id).toBe('imobiliarias');
    expect(result.pipelineCreated).toBe(true);
    expect(result.pipelineId).toBe('pipeline-1');
    expect(result.stagesInserted).toBe(8);

    const stagesCalls = fromSpy.mock.calls.filter(([t]) => t === 'pipeline_stages');
    expect(stagesCalls.length).toBe(1);
  });

  it('does not create a second pipeline when one already exists', async () => {
    const db = fakeDb({
      account: { id: 'a1', segment: 'imobiliarias' },
      existingPipeline: { id: 'pipeline-existing' },
    });
    const result = await seedSegmentResources(db, input);
    expect(result.pipelineCreated).toBe(false);
    expect(result.pipelineId).toBe('pipeline-existing');
    expect(result.stagesInserted).toBe(0);
  });

  it('skips custom fields when the account already seeded them', async () => {
    const db = fakeDb({
      account: { id: 'a1', segment: 'imobiliarias' },
      existingCustomField: { id: 'field-existing' },
    });
    const result = await seedSegmentResources(db, input);
    expect(result.customFieldsInserted).toBe(0);
    expect(result.customFieldsSkipped).toBe(false);
  });

  it('seeds custom fields when absent', async () => {
    const db = fakeDb({ account: { id: 'a1', segment: 'imobiliarias' } });
    const result = await seedSegmentResources(db, input);
    expect(result.customFieldsInserted).toBeGreaterThan(0);
    expect(result.customFieldsSkipped).toBe(false);
  });

  it('treats a custom-fields RLS failure as non-fatal', async () => {
    const db = fakeDb({
      account: { id: 'a1', segment: 'imobiliarias' },
      customFieldError: { code: '42501', message: 'permission denied for table custom_fields' },
    });
    const result = await seedSegmentResources(db, input);
    expect(result.customFieldsInserted).toBe(0);
    expect(result.customFieldsSkipped).toBe(true);
    expect(result.pipelineCreated).toBe(true);
  });

  it('survives a stage insert failure without crashing seeding', async () => {
    const db = fakeDb({
      account: { id: 'a1', segment: 'imobiliarias' },
      stageInsertError: { code: '23505', message: 'duplicate key' },
    });
    const result = await seedSegmentResources(db, input);
    expect(result.pipelineCreated).toBe(true);
    expect(result.stagesInserted).toBe(0);
    expect(result.customFieldsInserted).toBeGreaterThan(0);
  });
});

describe('getAccountSegment', () => {
  it('resolves the stored segment to its definition', async () => {
    const db = fakeDb({ account: { id: 'a1', segment: 'imobiliarias' } });
    const status = await getAccountSegment(db, 'a1');
    expect(status).toMatchObject({ available: true, segmentId: 'imobiliarias' });
    expect(status.segment.id).toBe('imobiliarias');
  });

  it('falls back to generico for an unset or unknown value', async () => {
    const unset = await getAccountSegment(
      fakeDb({ account: { id: 'a1' } }),
      'a1',
    );
    expect(unset.segmentId).toBeNull();
    expect(unset.segment.id).toBe('generico');

    const unknown = await getAccountSegment(
      fakeDb({ account: { id: 'a1', segment: 'agricultura' } }),
      'a1',
    );
    expect(unknown.segmentId).toBeNull();
    expect(unknown.segment.id).toBe('generico');
  });

  it('reports available=false when the column is missing (pre-047)', async () => {
    const db = fakeDb({ account: null, accountError: { code: 'PGRST204' } });
    const status = await getAccountSegment(db, 'a1');
    expect(status.available).toBe(false);
    expect(status.segmentId).toBeNull();
  });
});

describe('setAccountSegment', () => {
  it('persists a known segment id', async () => {
    const db = fakeDb({ account: { id: 'a1' } });
    const result = await setAccountSegment(db, {
      accountId: 'a1',
      segmentId: 'home_care',
    });
    expect(result.ok).toBe(true);
    expect(result.segment.id).toBe('home_care');
  });

  it('rejects an unknown id without hitting the DB', async () => {
    const db = fakeDb({ account: { id: 'a1' } });
    const fromSpy = vi.spyOn(db, 'from');
    const result = await setAccountSegment(db, {
      accountId: 'a1',
      // @ts-expect-error — exercising the runtime guard
      segmentId: 'agricultura',
    });
    expect(result.ok).toBe(false);
    expect(result.error).toBe('invalid-segment');
    expect(fromSpy).not.toHaveBeenCalled();
  });

  it('surfaces an RLS/update error', async () => {
    const db = fakeDb({
      account: { id: 'a1' },
      updateError: { code: '42501', message: 'permission denied for table accounts' },
    });
    const result = await setAccountSegment(db, {
      accountId: 'a1',
      segmentId: 'servicos',
    });
    expect(result.ok).toBe(false);
    expect(result.error).toContain('permission denied');
  });
});