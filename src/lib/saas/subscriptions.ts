import type { SupabaseClient } from '@supabase/supabase-js'
import type { Subscription, SubscriptionStatus } from './types'

export function isAccountOperational(status: SubscriptionStatus | undefined): boolean {
  if (!status) return true // default permissive for unmigrated accounts
  return status === 'active' || status === 'trial'
}

export async function getAccountSubscription(
  supabase: SupabaseClient,
  accountId: string,
): Promise<Subscription | null> {
  const { data, error } = await supabase
    .from('subscriptions')
    .select('*, plans(*, plan_limits(*))')
    .eq('account_id', accountId)
    .maybeSingle()

  if (error || !data) return null

  type RawLimit = {
    max_users: number
    max_channels: number
    max_automations: number
    max_contacts: number
    max_ai_tokens_monthly: number
  }
  type RawPlan = {
    id: string
    code: string
    name: string
    description?: string | null
    is_active: boolean
    plan_limits?: RawLimit[] | RawLimit
  }
  const planRow = (data as unknown as { plans?: RawPlan }).plans
  const limitsRow = Array.isArray(planRow?.plan_limits)
    ? planRow?.plan_limits[0]
    : planRow?.plan_limits

  return {
    id: data.id,
    accountId: data.account_id,
    planId: data.plan_id,
    status: data.status as SubscriptionStatus,
    currentPeriodStart: data.current_period_start,
    currentPeriodEnd: data.current_period_end,
    cancelAtPeriodEnd: data.cancel_at_period_end,
    plan: planRow
      ? {
          id: planRow.id,
          code: planRow.code,
          name: planRow.name,
          description: planRow.description,
          isActive: planRow.is_active,
          limits: limitsRow
            ? {
                maxUsers: limitsRow.max_users,
                maxChannels: limitsRow.max_channels,
                maxAutomations: limitsRow.max_automations,
                maxContacts: limitsRow.max_contacts,
                maxAiTokensMonthly: limitsRow.max_ai_tokens_monthly,
              }
            : undefined,
        }
      : undefined,
  }
}

export async function assignPlanToAccount(
  supabase: SupabaseClient,
  accountId: string,
  planCode: string,
  status: SubscriptionStatus = 'active',
  periodDays: number = 30,
): Promise<boolean> {
  const normalizedCode = planCode.trim().toLowerCase()
  const { data: plan, error: planErr } = await supabase
    .from('plans')
    .select('id')
    .eq('code', normalizedCode)
    .single()

  if (planErr || !plan) {
    throw new Error(`Plan with code '${planCode}' not found.`)
  }

  const safePeriodDays = Math.max(1, Math.min(3650, Math.floor(periodDays || 30)))
  const nowMs = Date.now()

  const { error } = await supabase.from('subscriptions').upsert(
    {
      account_id: accountId,
      plan_id: plan.id,
      status,
      current_period_start: new Date(nowMs).toISOString(),
      current_period_end: new Date(nowMs + safePeriodDays * 24 * 60 * 60 * 1000).toISOString(),
      updated_at: new Date(nowMs).toISOString(),
    },
    { onConflict: 'account_id' },
  )

  return !error
}
