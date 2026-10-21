import { ForbiddenError, getCurrentAccount, type AccountContext } from '@/lib/auth/account';

export type PlatformRole = 'support' | 'mega_admin';

const ROLE_RANK: Record<PlatformRole, number> = { support: 1, mega_admin: 2 };

export async function requirePlatformRole(
  minRole: PlatformRole,
): Promise<AccountContext> {
  const ctx = await getCurrentAccount();

  const { data, error } = await ctx.supabase
    .from('platform_members')
    .select('role')
    .eq('user_id', ctx.userId)
    .maybeSingle();

  if (error) {
    console.error('[platform-access] platform_members lookup error:', error);
    throw new ForbiddenError('Não foi possível confirmar sua permissão na plataforma.');
  }

  const role: unknown = data?.role;
  if (role !== 'support' && role !== 'mega_admin') {
    throw new ForbiddenError('Acesso restrito a membros da plataforma.');
  }
  if (ROLE_RANK[role] < ROLE_RANK[minRole]) {
    throw new ForbiddenError('Esta ação exige o papel mega_admin na plataforma.');
  }

  return ctx;
}
