import { createClient } from '@supabase/supabase-js';

function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('Supabase admin credentials missing.');
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}

export type QuotaResource = 'prospecting_leads' | 'prospecting_queries' | 'cadences' | 'daily_emails' | 'channels';

export interface QuotaCheckResult {
  allowed: boolean;
  resource: QuotaResource;
  limit: number;
  current: number;
  remaining: number;
}

export const DEFAULT_PLAN_QUOTAS = {
  max_prospecting_leads_month: 1000,
  max_prospecting_queries_month: 100,
  max_cadences: 10,
  max_daily_outbound_emails: 150,
  max_channels: 1,
  allow_ai_sdr: true,
};

/**
 * Pure helper to evaluate quota consumption against limits.
 */
export function evaluateQuota(
  resource: QuotaResource,
  current: number,
  limit: number,
  requestedDelta: number = 1
): QuotaCheckResult {
  const safeLimit = Math.max(0, limit);
  const safeCurrent = Math.max(0, current);
  const remaining = Math.max(0, safeLimit - safeCurrent);
  const allowed = safeCurrent + requestedDelta <= safeLimit;

  return {
    allowed,
    resource,
    limit: safeLimit,
    current: safeCurrent,
    remaining,
  };
}

/**
 * Check tenant usage against their assigned plan limits.
 */
export async function checkAccountQuota(
  accountId: string,
  resource: QuotaResource,
  requestedDelta: number = 1
): Promise<QuotaCheckResult> {
  const supabase = getSupabaseAdmin();

  // 1. Resolve account's plan limits via active/trial subscription
  let limits = { ...DEFAULT_PLAN_QUOTAS };

  const { data: subscriptions, error: subscriptionError } = await supabase
    .from('subscriptions')
    .select('plan_id, status, created_at')
    .eq('account_id', accountId)
    .order('created_at', { ascending: false })
    .limit(1);

  // A conta deve ter uma assinatura vigente por vez, mas dados legados podem
  // conter duplicidades. Isso não pode fazer uma conta paga cair no limite
  // restritivo padrão de uma única instância.
  const subscription = subscriptions?.[0] ?? null;

  if (subscriptionError) {
    console.error('[plan-quotas] failed to resolve subscription', {
      accountId,
      message: subscriptionError.message,
    });
  }

  if (
    subscription?.plan_id &&
    (subscription.status === 'active' || subscription.status === 'trial')
  ) {
    const { data: planLimit } = await supabase
      .from('plan_limits')
      .select('max_prospecting_leads_month, max_prospecting_queries_month, max_cadences, max_daily_outbound_emails, max_channels, allow_ai_sdr')
      .eq('plan_id', subscription.plan_id)
      .maybeSingle();

    if (planLimit) {
      limits = {
        max_prospecting_leads_month: planLimit.max_prospecting_leads_month ?? limits.max_prospecting_leads_month,
        max_prospecting_queries_month: planLimit.max_prospecting_queries_month ?? limits.max_prospecting_queries_month,
        max_cadences: planLimit.max_cadences ?? limits.max_cadences,
        max_daily_outbound_emails: planLimit.max_daily_outbound_emails ?? limits.max_daily_outbound_emails,
        max_channels: planLimit.max_channels ?? limits.max_channels,
        allow_ai_sdr: planLimit.allow_ai_sdr ?? limits.allow_ai_sdr,
      };
    }
  }

  // 2. Count current resource usage
  const now = new Date();
  let current = 0;
  let limit = 0;

  if (resource === 'prospecting_leads') {
    limit = limits.max_prospecting_leads_month;
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
    const { count } = await supabase
      .from('prospecting_leads')
      .select('*', { count: 'exact', head: true })
      .eq('account_id', accountId)
      .gte('created_at', startOfMonth);
    current = count || 0;
    if (subscription?.status === 'trial') {
      const started = subscription.created_at ? Date.parse(subscription.created_at) : NaN;
      const expired = !Number.isFinite(started) || Date.now() >= started + 3 * 24 * 60 * 60 * 1000;
      limit = expired ? 0 : Math.min(limit, 20);
    }
  } else if (resource === 'prospecting_queries') {
    limit = limits.max_prospecting_queries_month;
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
    const { count } = await supabase
      .from('prospecting_searches')
      .select('*', { count: 'exact', head: true })
      .eq('account_id', accountId)
      .gte('created_at', startOfMonth);
    current = count || 0;
  } else if (resource === 'cadences') {
    limit = limits.max_cadences;
    const { count } = await supabase
      .from('cadences')
      .select('*', { count: 'exact', head: true })
      .eq('account_id', accountId);
    current = count || 0;
  } else if (resource === 'daily_emails') {
    limit = limits.max_daily_outbound_emails;
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
    const { count } = await supabase
      .from('email_messages')
      .select('*', { count: 'exact', head: true })
      .eq('account_id', accountId)
      .eq('direction', 'outbound')
      .gte('sent_at', startOfDay);
    current = count || 0;
  } else if (resource === 'channels') {
    limit = limits.max_channels;
    const { count } = await supabase
      .from('whatsapp_channels')
      .select('*', { count: 'exact', head: true })
      .eq('account_id', accountId)
      .eq('provider', 'waha');
    current = count || 0;
  }

  return evaluateQuota(resource, current, limit, requestedDelta);
}
