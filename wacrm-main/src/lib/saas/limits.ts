import type { SupabaseClient } from '@supabase/supabase-js'
import type { PlanLimits, UsageMetric, UsageQuotaCheck } from './types'

export const DEFAULT_FALLBACK_LIMITS: PlanLimits = {
  maxUsers: 5,
  maxChannels: 1,
  maxAutomations: 10,
  maxContacts: 1000,
  maxAiTokensMonthly: 100000,
}

export function evaluateQuota(
  current: number,
  limit: number,
  metric: UsageMetric,
): UsageQuotaCheck {
  const allowed = current < limit
  return {
    allowed,
    current,
    limit,
    metric,
    reason: allowed
      ? undefined
      : `Limite do plano atingido para ${metric} (${current}/${limit}). Atualize seu plano para continuar expandindo.`,
  }
}

export async function getAccountLimits(
  supabase: SupabaseClient,
  accountId: string,
): Promise<PlanLimits> {
  const { data: sub } = await supabase
    .from('subscriptions')
    .select('plan_id, status, plans!inner(id, plan_limits(*))')
    .eq('account_id', accountId)
    .maybeSingle()

  if (!sub || (sub.status !== 'active' && sub.status !== 'trial')) {
    return DEFAULT_FALLBACK_LIMITS
  }

  type RawLimit = {
    max_users?: number | null
    max_channels?: number | null
    max_automations?: number | null
    max_contacts?: number | null
    max_ai_tokens_monthly?: number | null
  }
  const planData = (sub as unknown as { plans?: { plan_limits?: RawLimit[] | RawLimit } })?.plans
  const rawLimits = Array.isArray(planData?.plan_limits)
    ? planData?.plan_limits[0]
    : planData?.plan_limits

  if (!rawLimits) return DEFAULT_FALLBACK_LIMITS

  return {
    maxUsers: Number(rawLimits.max_users ?? DEFAULT_FALLBACK_LIMITS.maxUsers),
    maxChannels: Number(rawLimits.max_channels ?? DEFAULT_FALLBACK_LIMITS.maxChannels),
    maxAutomations: Number(rawLimits.max_automations ?? DEFAULT_FALLBACK_LIMITS.maxAutomations),
    maxContacts: Number(rawLimits.max_contacts ?? DEFAULT_FALLBACK_LIMITS.maxContacts),
    maxAiTokensMonthly: Number(rawLimits.max_ai_tokens_monthly ?? DEFAULT_FALLBACK_LIMITS.maxAiTokensMonthly),
  }
}

export async function checkResourceLimit(
  supabase: SupabaseClient,
  accountId: string,
  metric: UsageMetric,
  customCount?: number,
): Promise<UsageQuotaCheck> {
  const limits = await getAccountLimits(supabase, accountId)

  let current = customCount ?? 0

  if (customCount === undefined) {
    if (metric === 'users') {
      const { count } = await supabase
        .from('profiles')
        .select('*', { count: 'exact', head: true })
        .eq('account_id', accountId)
      current = count ?? 0
    } else if (metric === 'contacts') {
      const { count } = await supabase
        .from('contacts')
        .select('*', { count: 'exact', head: true })
        .eq('account_id', accountId)
      current = count ?? 0
    } else if (metric === 'automations') {
      const { count } = await supabase
        .from('automations')
        .select('*', { count: 'exact', head: true })
        .eq('account_id', accountId)
      current = count ?? 0
    } else if (metric === 'channels') {
      const { count } = await supabase
        .from('whatsapp_channels')
        .select('*', { count: 'exact', head: true })
        .eq('account_id', accountId)
      current = count ?? 0
    }
  }

  const limitMap: Record<UsageMetric, number> = {
    users: limits.maxUsers,
    channels: limits.maxChannels,
    automations: limits.maxAutomations,
    contacts: limits.maxContacts,
    ai_tokens: limits.maxAiTokensMonthly,
  }

  return evaluateQuota(current, limitMap[metric], metric)
}
