import { createServerClient } from '@supabase/ssr'
import { cookies, headers } from 'next/headers'

import {
  TENANT_HEADER_ANON_KEY,
  TENANT_HEADER_SUPABASE_URL,
} from '@/lib/tenancy/tenant-propagation'

export async function createClient() {
  const cookieStore = await cookies()
  const headerStore = await headers()

  const tenantUrl = headerStore.get(TENANT_HEADER_SUPABASE_URL)
  const tenantAnonKey = headerStore.get(TENANT_HEADER_ANON_KEY)

  const supabaseUrl = tenantUrl || process.env.NEXT_PUBLIC_SUPABASE_URL!
  const supabaseAnonKey = tenantAnonKey || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!

  return createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll()
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options)
          )
        } catch {
        }
      },
    },
  })
}
