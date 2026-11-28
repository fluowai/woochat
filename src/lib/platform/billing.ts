import { createClient } from '@supabase/supabase-js';
import { getPaymentCredentials, type PaymentProvider } from './payment-connections';

function admin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('Supabase admin credentials missing from environment.');
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}

type BillingInput = { accountId: string; planId: string; amountCents: number; customerEmail: string; customerName?: string; successUrl: string; cancelUrl: string };

async function accountResellerId(accountId: string) {
  const { data } = await admin().from('accounts').select('reseller_id').eq('id', accountId).single();
  return data?.reseller_id as string | null | undefined;
}

export async function createBillingCheckout(input: BillingInput) {
  const db = admin();
  const resellerId = await accountResellerId(input.accountId);
  const connection = await getPaymentCredentials(resellerId ? 'reseller' : 'platform', resellerId);
  if (!connection) throw new Error('Nenhuma conexão de pagamento configurada para esta conta.');
  const provider = connection.provider as PaymentProvider;
  const token = String(connection.credentials.accessToken || connection.credentials.apiKey || '').trim();
  if (!token) throw new Error('A conexão de pagamento não possui token configurado.');
  const base = connection.environment === 'production' ? 'https://api.mercadopago.com' : 'https://api.mercadopago.com';
  let providerSessionId = '';
  let checkoutUrl = '';
  let payload: Record<string, unknown> = {};
  if (provider === 'mercadopago') {
    const response = await fetch(`${base}/checkout/preferences`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ items: [{ title: `Plano ${input.planId}`, quantity: 1, currency_id: 'BRL', unit_price: input.amountCents / 100 }], payer: { email: input.customerEmail, name: input.customerName }, back_urls: { success: input.successUrl, failure: input.cancelUrl, pending: input.successUrl }, auto_return: 'approved', external_reference: JSON.stringify({ accountId: input.accountId, planId: input.planId }) }) });
    payload = await response.json().catch(() => ({}));
    if (!response.ok || !payload.id) throw new Error(`Mercado Pago recusou o checkout (HTTP ${response.status}).`);
    providerSessionId = String(payload.id); checkoutUrl = String(connection.environment === 'production' ? payload.init_point : payload.sandbox_init_point || payload.init_point);
  } else if (provider === 'pagbank') {
    const api = connection.environment === 'production' ? 'https://api.pagseguro.com' : 'https://sandbox.api.pagseguro.com';
    const response = await fetch(`${api}/checkouts`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', accept: 'application/json' }, body: JSON.stringify({ reference_id: `${input.accountId}:${input.planId}`, customer: { name: input.customerName, email: input.customerEmail }, items: [{ reference_id: input.planId, name: `Plano ${input.planId}`, quantity: 1, unit_amount: input.amountCents }], redirect_url: input.successUrl }) });
    payload = await response.json().catch(() => ({}));
    const link = Array.isArray(payload.links) ? payload.links.find((item: { rel?: string }) => item.rel === 'PAY') : null;
    if (!response.ok || !payload.id || !link?.href) throw new Error(`PagBank recusou o checkout (HTTP ${response.status}).`);
    providerSessionId = String(payload.id); checkoutUrl = String(link.href);
  } else {
    throw new Error('Stone/Infinito Pay exige um adaptador de checkout específico antes de operar em produção.');
  }
  const { data, error } = await db.from('billing_checkout_sessions').insert({ account_id: input.accountId, plan_id: input.planId, provider, provider_session_id: providerSessionId, checkout_url: checkoutUrl, amount_cents: input.amountCents, provider_payload: payload }).select('id, checkout_url').single();
  if (error || !data) throw new Error(error?.message ?? 'Não foi possível registrar o checkout.');
  return data;
}

export async function applyApprovedCheckout(provider: string, providerSessionId: string, payload: Record<string, unknown>) {
  const db = admin();
  const nested = payload.data && typeof payload.data === 'object' ? payload.data as Record<string, unknown> : {};
  const charges = Array.isArray(payload.charges) ? payload.charges : [];
  const firstCharge = charges[0] && typeof charges[0] === 'object' ? charges[0] as Record<string, unknown> : {};
  const status = String(payload.status || nested.status || firstCharge.status || '').toLowerCase();
  const approved = provider === 'mercadopago' ? status === 'approved' : ['paid', 'completed', 'charges_paid'].includes(status);
  if (!approved) return { applied: false };
  const { data: session } = await db.from('billing_checkout_sessions').select('id, account_id, plan_id, status').eq('provider', provider).eq('provider_session_id', providerSessionId).maybeSingle();
  if (!session || session.status === 'paid') return { applied: false };
  const now = new Date().toISOString();
  const { error } = await db.from('billing_checkout_sessions').update({ status: 'paid', paid_at: now, provider_payload: payload, updated_at: now }).eq('id', session.id).eq('status', 'pending');
  if (error) throw new Error(error.message);
  const { error: subscriptionError } = await db.from('subscriptions').upsert({ account_id: session.account_id, plan_id: session.plan_id, status: 'active', current_period_start: now, current_period_end: new Date(Date.now() + 30 * 86400000).toISOString(), cancel_at_period_end: false, updated_at: now }, { onConflict: 'account_id' });
  if (subscriptionError) throw new Error(subscriptionError.message);
  return { applied: true, accountId: session.account_id };
}
