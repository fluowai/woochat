import type { SupabaseClient } from '@supabase/supabase-js'
import { ForbiddenError, getCurrentAccount, type AccountContext } from '@/lib/auth/account'
import { enforceProvisioning } from '@/lib/saas/enforce'
import type { Reseller, ResellerMember, ResellerRole } from './types'
import { getUserReseller, RESELLER_ROLE_RANK } from './resellers'
import { resellerAdminClient } from './admin-client'
import { resolveImpersonatedResellerId } from './impersonation'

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

  const impersonatedResellerId = await resolveImpersonatedResellerId(ctx.userId)
  if (impersonatedResellerId) {
    const admin = resellerAdminClient()
    const { data: r, error } = await admin
      .from('resellers')
      .select('*')
      .eq('id', impersonatedResellerId)
      .maybeSingle()

    if (error || !r) {
      throw new ForbiddenError('Revenda alvo não encontrada.')
    }

    const reseller: Reseller = {
      id: r.id,
      name: r.name,
      slug: r.slug,
      document: r.document,
      contactEmail: r.contact_email,
      status: r.status,
      branding: r.branding ?? null,
      createdAt: r.created_at,
    }
    const membership: ResellerMember = {
      id: 'platform-impersonation',
      resellerId: r.id,
      userId: ctx.userId,
      role: 'super_admin',
      createdAt: r.created_at,
    }

    return {
      ctx: { ...ctx, supabase: admin },
      reseller,
      membership,
    }
  }

  const res = await getUserReseller(ctx.supabase, ctx.userId)
  if (!res) {
    throw new ForbiddenError('Acesso restrito a revendedores parceiros.')
  }
  if (RESELLER_ROLE_RANK[res.membership.role] < RESELLER_ROLE_RANK[minRole]) {
    throw new ForbiddenError(`Esta ação exige o papel ${minRole} na revenda.`)
  }
  return { ctx, reseller: res.reseller, membership: res.membership }
}
