import { ForbiddenError, UnauthorizedError } from '@/lib/auth/account';
import { createClient } from '@/lib/supabase/server';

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
