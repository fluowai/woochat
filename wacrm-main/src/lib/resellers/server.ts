import type { SupabaseClient } from '@supabase/supabase-js'
import { ForbiddenError, getCurrentAccount, type AccountContext } from '@/lib/auth/account'
import { enforceProvisioning } from '@/lib/saas/enforce'
import type { Reseller, ResellerMember, ResellerRole } from './types'
import { getUserReseller, RESELLER_ROLE_RANK } from './resellers'

export interface ResellerContext {
  ctx: AccountContext
  reseller: Reseller
  membership: ResellerMember
}

export async function bindAccountToReseller(
  supabase: SupabaseClient,
  accountId: string,
  resellerId: string,
): Promise<boolean> {
  await enforceProvisioning(resellerId)

  const { error } = await supabase
    .from('accounts')
    .update({ reseller_id: resellerId })
    .eq('id', accountId)

  return !error
}

export async function requireResellerRole(
  minRole: ResellerRole = 'support',
): Promise<ResellerContext> {
  const ctx = await getCurrentAccount()
  const res = await getUserReseller(ctx.supabase, ctx.userId)
  if (!res) {
    throw new ForbiddenError('Acesso restrito a revendedores parceiros.')
  }
  if (RESELLER_ROLE_RANK[res.membership.role] < RESELLER_ROLE_RANK[minRole]) {
    throw new ForbiddenError(`Esta ação exige o papel ${minRole} na revenda.`)
  }
  return { ctx, reseller: res.reseller, membership: res.membership }
}
