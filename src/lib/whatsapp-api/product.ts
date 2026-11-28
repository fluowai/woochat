import type { SupabaseClient } from '@supabase/supabase-js';
import { ApiError } from '@/lib/api/v1/respond';

export class WhatsAppApiAccessError extends ApiError {
  constructor(message = 'Uma assinatura Minha API ativa é necessária para usar a API.') {
    super('whatsapp_api_subscription_required', message, 402);
    this.name = 'WhatsAppApiAccessError';
  }
}

export interface WhatsAppApiEntitlement {
  messagesMonthly: number;
  requestsPerMinute: number;
}

export async function requireWhatsAppApiAccess(
  supabase: SupabaseClient,
  accountId: string,
): Promise<WhatsAppApiEntitlement> {
  const { data, error } = await supabase
    .from('whatsapp_api_subscriptions')
    .select('status, whatsapp_api_plans!inner(is_active, whatsapp_api_plan_limits(max_messages_monthly, max_requests_per_minute))')
    .eq('account_id', accountId)
    .maybeSingle();

  if (error || !data) throw new WhatsAppApiAccessError();
  const plan = data.whatsapp_api_plans as unknown as { is_active: boolean };
  if (!plan.is_active || (data.status !== 'active' && data.status !== 'trial')) {
    throw new WhatsAppApiAccessError('A assinatura Minha API não está ativa.');
  }
  const limits = (plan as unknown as { whatsapp_api_plan_limits?: Array<{ max_messages_monthly: number; max_requests_per_minute: number }> }).whatsapp_api_plan_limits?.[0];
  if (!limits) throw new WhatsAppApiAccessError('O plano Minha API não possui limites configurados.');
  return { messagesMonthly: limits.max_messages_monthly, requestsPerMinute: limits.max_requests_per_minute };
}

export async function consumeWhatsAppApiRequest(
  supabase: SupabaseClient,
  accountId: string,
  limit: number,
): Promise<void> {
  const periodKey = new Date().toISOString().slice(0, 16);
  const { data } = await supabase
    .from('whatsapp_api_usage_counters')
    .select('count')
    .eq('account_id', accountId)
    .eq('metric', 'requests')
    .eq('period_key', periodKey)
    .maybeSingle();
  if (Number(data?.count ?? 0) >= limit) {
    throw new WhatsAppApiAccessError('O limite de requisições por minuto do plano foi atingido.');
  }
  await supabase.from('whatsapp_api_usage_counters').upsert(
    { account_id: accountId, metric: 'requests', period_key: periodKey, count: Number(data?.count ?? 0) + 1, updated_at: new Date().toISOString() },
    { onConflict: 'account_id,metric,period_key' },
  );
}
