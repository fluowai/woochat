import { createBrowserClient } from '@supabase/ssr'
import type { SupabaseClient } from '@supabase/supabase-js'

import {
  readTenantCookie,
  type TenantClientConfig,
} from '@/lib/tenancy/tenant-propagation'

const browserClients = new Map<string, SupabaseClient>()

function tenantConfig(): TenantClientConfig | null {
  if (typeof document === 'undefined') {
    return null
  }
  return readTenantCookie(document.cookie)
}

export function createClient() {
  const tenant = tenantConfig()

  const clean = (val?: string | null) => (val ?? '').trim().replace(/^["']|["']$/g, '');
  const supabaseUrl = clean(tenant?.u || process.env.NEXT_PUBLIC_SUPABASE_URL)
  const supabaseAnonKey = clean(tenant?.a || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)

  const cacheKey = `${supabaseUrl}|${supabaseAnonKey}`
  const existing = browserClients.get(cacheKey)
  if (existing) return existing

  const client = createBrowserClient(supabaseUrl, supabaseAnonKey)
  browserClients.set(cacheKey, client)
  return client
}
