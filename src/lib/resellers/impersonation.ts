import { cookies } from 'next/headers';
import { resellerAdminClient } from './admin-client';

export const RESELLER_IMPERSONATION_COOKIE = 'woodesk_impersonate_reseller';

/**
 * If the caller is a verified `mega_admin` and has an active reseller
 * impersonation cookie, returns that target reseller ID; otherwise null.
 */
export async function resolveImpersonatedResellerId(
  userId: string,
): Promise<string | null> {
  let targetResellerId = '';
  try {
    const cookieStore = await cookies();
    targetResellerId =
      cookieStore.get(RESELLER_IMPERSONATION_COOKIE)?.value?.trim() ?? '';
  } catch {
    return null;
  }

  if (!targetResellerId) return null;

  const admin = resellerAdminClient();
  const { data: platMember } = await admin
    .from('platform_members')
    .select('role')
    .eq('user_id', userId)
    .maybeSingle();

  if (platMember?.role !== 'mega_admin') {
    return null;
  }

  return targetResellerId;
}

