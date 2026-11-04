import { readdirSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({
  count: null as number | null,
  error: null as { message: string } | null,
}));

vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    from: (_table: string) => ({
      select: async () => ({ count: db.count, error: db.error }),
    }),
  }),
}));

import { __resetSchemaDriftCacheForTests, checkSchemaDrift } from './schema-drift';

function localMigrationCount(): number {
  return readdirSync(join(process.cwd(), 'supabase', 'migrations')).filter(
    (file) => file.endsWith('.sql') && !file.startsWith('000_'),
  ).length;
}

beforeEach(() => {
  __resetSchemaDriftCacheForTests();
  db.count = null;
  db.error = null;
});

afterEach(() => vi.clearAllMocks());

describe('checkSchemaDrift', () => {
  it('returns unknown when credentials are missing', async () => {
    await expect(checkSchemaDrift(undefined, undefined)).resolves.toBe('unknown');
    await expect(checkSchemaDrift('https://x.supabase.co', null)).resolves.toBe(
      'unknown',
    );
    expect(db.count).toBeNull();
  });

  it('returns behind when the applied migration count is lower than the manifest', async () => {
    db.count = Math.max(0, localMigrationCount() - 1);

    await expect(
      checkSchemaDrift('https://x.supabase.co', 'service-key'),
    ).resolves.toBe('behind');
  });

  it('returns ok when every migration file has been applied', async () => {
    db.count = localMigrationCount();

    await expect(
      checkSchemaDrift('https://x.supabase.co', 'service-key'),
    ).resolves.toBe('ok');
  });

  it('returns unknown when the migrations table cannot be read', async () => {
    db.count = null;
    db.error = { message: 'relation does not exist' };

    await expect(
      checkSchemaDrift('https://x.supabase.co', 'service-key'),
    ).resolves.toBe('unknown');
  });
});
