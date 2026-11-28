import type { SupabaseClient } from '@supabase/supabase-js'
import type { Reseller, ResellerManagedCompany, ResellerMember, ResellerRole } from './types'

export const RESELLER_ROLE_RANK: Record<ResellerRole, number> = {
  support: 1,
  super_admin: 2,
}

export async function getUserReseller(
  supabase: SupabaseClient,
  userId: string,
): Promise<{ reseller: Reseller; membership: ResellerMember } | null> {
  const { data, error } = await supabase
    .from('reseller_members')
    .select('*, resellers(*)')
    .eq('user_id', userId)
    .maybeSingle()

  if (error || !data || !data.resellers) return null

  const r = data.resellers
  return {
    membership: {
      id: data.id,
      resellerId: data.reseller_id,
      userId: data.user_id,
      role: data.role,
      createdAt: data.created_at,
    },
    reseller: {
      id: r.id,
      name: r.name,
      slug: r.slug,
      document: r.document,
      contactEmail: r.contact_email,
      status: r.status,
      branding: r.branding ?? null,
      createdAt: r.created_at,
    },
  }
}

export async function listResellerCompanies(
  supabase: SupabaseClient,
  resellerId: string,
): Promise<ResellerManagedCompany[]> {
  const { data, error } = await supabase
    .from('accounts')
    .select('id, name, segment, created_at, subscriptions(status), account_modules(module_code, enabled)')
    .eq('reseller_id', resellerId)
    .order('created_at', { ascending: false })

  if (error || !data) return []

  type AccountCompanyRow = {
    id: string
    name: string
    segment?: string | null
    created_at: string
    subscriptions?: Array<{ status?: string | null }> | null
    account_modules?: Array<{ module_code?: string | null; enabled?: boolean | null }> | null
  }

  return (data as unknown as AccountCompanyRow[]).map((row) => ({
    id: row.id,
    name: row.name,
    segment: row.segment ?? 'generico',
    createdAt: row.created_at,
    subscriptionStatus: row.subscriptions?.[0]?.status ?? 'active',
    medicalClinicCommercialEnabled: row.account_modules?.some((m) => m.module_code === 'medical_clinic_commercial' && m.enabled === true) ?? false,
  }))
}
