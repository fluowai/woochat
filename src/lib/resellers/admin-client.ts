import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let _adminClient: SupabaseClient | null = null;

function sanitize(val?: string | null): string {
  return (val ?? '').trim().replace(/^["']|["']$/g, '');
}

export function resellerAdminClient(): SupabaseClient {
  if (!_adminClient) {
    _adminClient = createClient(
      sanitize(process.env.NEXT_PUBLIC_SUPABASE_URL),
      sanitize(process.env.SUPABASE_SERVICE_ROLE_KEY),
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      },
    );
  }
  return _adminClient;
}
