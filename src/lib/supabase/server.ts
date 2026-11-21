import { createServerClient } from '@supabase/ssr'
import { cookies, headers } from 'next/headers'

import { resolveSupabaseConnection } from '@/lib/tenancy/tenant-resolver'

export async function createClient() {
  const cookieStore = await cookies()
  const headerStore = await headers()

  const { url, anonKey } = await resolveSupabaseConnection(headerStore.get('host') ?? '')

  return createServerClient(url, anonKey, {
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
