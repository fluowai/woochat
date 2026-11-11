import { ForbiddenError, UnauthorizedError } from '@/lib/auth/account';
import { createClient } from '@/lib/supabase/server';
import { resellerAdminClient } from './admin-client';
import { resolveImpersonatedResellerId } from './impersonation';

export interface ResellerSuperAdminContext {
  userId: string;
  resellerId: string;
}

export async function requireResellerSuperAdmin(): Promise<ResellerSuperAdminContext> {
  const supabase = await createClient();

  const {
    data: { user },
    error: userErr,
  } = await supabase.auth.getUser();
  if (userErr || !user) {
    throw new UnauthorizedError();
  }

  const impersonatedResellerId = await resolveImpersonatedResellerId(user.id);
  if (impersonatedResellerId) {
    const admin = resellerAdminClient();
    const { data: reseller } = await admin
      .from('resellers')
      .select('id')
      .eq('id', impersonatedResellerId)
      .maybeSingle();

    if (!reseller) {
      throw new ForbiddenError('Revenda alvo não encontrada.');
    }

    return { userId: user.id, resellerId: reseller.id };
  }

  const { data, error } = await supabase
    .from('reseller_members')
    .select('reseller_id, role')
    .eq('user_id', user.id)
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle();

  if (error) {
    console.error('[requireResellerSuperAdmin] membership fetch error:', error);
    throw new ForbiddenError();
  }
  if (!data) {
    throw new ForbiddenError();
  }
  if (data.role !== 'super_admin') {
    throw new ForbiddenError();
  }

  return { userId: user.id, resellerId: data.reseller_id };
}
