import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import { getDataSource } from '@/lib/resellers/data-source';
import { resolveTenantByHost } from '@/lib/tenancy/tenant-resolver';

/** Creates a service-role client for the tenant selected by the request host. */
export async function getRequestAdminClient(
  host: string
): Promise<SupabaseClient> {
  const tenant = await resolveTenantByHost(host);
  if (!tenant || tenant.kind === 'platform' || !tenant.resellerId) {
    return createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    );
  }

  const dataSource = await getDataSource(tenant.resellerId);
  if (!dataSource) throw new Error('Tenant data source is not configured');
  return createClient(
    dataSource.supabaseUrl,
    dataSource.supabaseServiceRoleKey.reveal()
  );
}
