import { AsyncLocalStorage } from 'node:async_hooks';
import type { SupabaseClient } from '@supabase/supabase-js';

const tenantDb = new AsyncLocalStorage<SupabaseClient>();

/** Runs tenant-scoped server work without mutating process-global state. */
export function runWithTenantDb<T>(
  db: SupabaseClient,
  work: () => Promise<T>
): Promise<T> {
  return tenantDb.run(db, work);
}

/** Returns the current tenant client inside a scoped operation. */
export function getScopedTenantDb(): SupabaseClient | undefined {
  return tenantDb.getStore();
}
