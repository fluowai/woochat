// ============================================================
// Supabase admin client — uses the service-role key to bypass RLS.
//
// This is server-only. Use it ONLY in API routes that need
// privileged access (webhooks, cron jobs, email sending, etc.).
// Never import from client components.
// ============================================================

import { createClient } from "@supabase/supabase-js";

let _admin: ReturnType<typeof createClient> | null = null;

function sanitize(val?: string | null): string {
  return (val ?? '').trim().replace(/^["']|["']$/g, '');
}

export function getSupabaseAdmin() {
  if (_admin) return _admin;
  const url = sanitize(process.env.NEXT_PUBLIC_SUPABASE_URL);
  const key = sanitize(process.env.SUPABASE_SERVICE_ROLE_KEY);
  if (!url || !key) {
    throw new Error(
      "[supabase/admin] NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set",
    );
  }
  _admin = createClient(url, key, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
  return _admin;
}