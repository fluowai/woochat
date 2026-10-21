import { readdirSync } from 'node:fs';
import { join } from 'node:path';

import { createClient } from '@supabase/supabase-js';

export type SchemaDriftStatus = 'ok' | 'behind' | 'unknown';

const MANIFEST_CACHE_TTL_MS = 5 * 60_000;

let manifestCache: { count: number; cachedAt: number } | null = null;

export function __resetSchemaDriftCacheForTests(): void {
  manifestCache = null;
}

function loadMigrationCount(): number | null {
  if (
    manifestCache &&
    Date.now() - manifestCache.cachedAt < MANIFEST_CACHE_TTL_MS
  ) {
    return manifestCache.count;
  }
  try {
    const dir = join(process.cwd(), 'supabase', 'migrations');
    const count = readdirSync(dir).filter(
      (file) => file.endsWith('.sql') && !file.startsWith('000_'),
    ).length;
    manifestCache = { count, cachedAt: Date.now() };
    return count;
  } catch {
    return null;
  }
}

export async function checkSchemaDrift(
  supabaseUrl?: string | null,
  serviceRoleKey?: string | null,
): Promise<SchemaDriftStatus> {
  if (!supabaseUrl || !serviceRoleKey) {
    return 'unknown';
  }
  const expected = loadMigrationCount();
  if (expected === null) {
    return 'unknown';
  }
  try {
    const client = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { count, error } = await client
      .from('_woodesk_migrations')
      .select('filename', { count: 'exact', head: true });
    if (error || count === null || count === undefined) {
      return 'unknown';
    }
    return count < expected ? 'behind' : 'ok';
  } catch {
    return 'unknown';
  }
}
