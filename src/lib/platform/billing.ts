import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { getCheckoutCredentials, getPaymentCredentials } from './payment-connections';

function admin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('Supabase admin credentials missing from environment.');
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}

type BillingInput = {
  accountId: string;
  planId: string;
  customerEmail: string;
  customerName?: string;
  successUrl: string;
  cancelUrl: string;
};

export class BillingInputError extends Error {}
type Provider = 'mercadopago' | 'pagbank';
const mercadoPago = 'https://api.mercadopago.com';

function pagBank(environment: string) {
  return environment === 'production' ? 'https://api.pagseguro.com' : 'https://sandbox.api.pagseguro.com';
}

function headers(credentials: Record<string, unknown>) {
  const token = String(credentials.accessToken || credentials.apiKey || '').trim();
  if (!token) throw new Error('A conexão de pagamento não possui token configurado.');
  return { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
}

export async function createBillingCheckout(input: BillingInput) {
  const db = admin();
  const { data: plan, error: planError } = await db.from('plans').select('price_cents')
    .eq('id', input.planId).eq('is_active', true).maybeSingle();
  if (planError) throw new Error(planError.message);
  if (!plan || !Number.isSafeInteger(plan.price_cents) || plan.price_cents <= 0) {
    throw new BillingInputError('Plano indisponível para pagamento.');
  }
  const { data: account, error: accountError } = await db.from('accounts').select('reseller_id')
    .eq('id', input.accountId).single();
  if (accountError || !account) throw new Error('Conta de cobrança indisponível.');
  const connection = await getPaymentCredentials(account.reseller_id ? 'reseller' : 'platform', account.reseller_id);
  if (!connection) throw new Error('Nenhuma conexão de pagamento configurada para esta conta.');
  const { provider, environment } = connection;
  const id = randomUUID();
  const callback = new URL(`/api/webhooks/payments/${provider}`, process.env.NEXT_PUBLIC_SITE_URL);
  const customer = { email: input.customerEmail, name: input.customerName };
  const title = `Plano ${input.planId}`;
  let endpoint: string;
  let body;
  if (provider === 'mercadopago') {
    callback.searchParams.set('checkout', id);
    endpoint = `${mercadoPago}/checkout/preferences`;
    body = {
      items: [{ title, quantity: 1, currency_id: 'BRL', unit_price: plan.price_cents / 100 }],
      payer: customer, external_reference: id, notification_url: callback.href,
      back_urls: { success: input.successUrl, failure: input.cancelUrl, pending: input.successUrl },
      auto_return: 'approved',
    };
  } else if (provider === 'pagbank') {
    endpoint = `${pagBank(environment)}/checkouts`;
    body = {
      reference_id: id, customer,
      items: [{ reference_id: input.planId, name: title, quantity: 1, unit_amount: plan.price_cents }],
      redirect_url: input.successUrl, payment_notification_urls: [callback.href],
    };
  } else {
    throw new Error('Stone/Infinito Pay exige um adaptador de checkout específico antes de operar em produção.');
  }
  const response = await fetch(endpoint, {
    method: 'POST', headers: headers(connection.credentials), body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`Falha ao criar checkout em ${provider} (HTTP ${response.status}).`);
  const payload = await response.json();
  const checkoutUrl = provider === 'mercadopago'
    ? (environment === 'production' ? payload.init_point : payload.sandbox_init_point || payload.init_point)
    : payload.links?.find((link: { rel: string }) => link.rel === 'PAY')?.href;
  if (!payload.id || !checkoutUrl) throw new Error('Resposta de checkout incompleta.');
  const { data, error } = await db.from('billing_checkout_sessions').insert({
    id, account_id: input.accountId, plan_id: input.planId, provider, provider_session_id: String(payload.id),
    checkout_url: checkoutUrl, amount_cents: plan.price_cents, provider_payload: payload,
    payment_connection_id: connection.id, payment_environment: environment,
  }).select('id, checkout_url').single();
  if (error || !data) throw new Error(error?.message ?? 'Não foi possível registrar o checkout.');
  return data;
}

async function getResource(url: string, credentials: Record<string, unknown>) {
  const response = await fetch(url, { headers: headers(credentials), cache: 'no-store', redirect: 'error' });
  if (!response.ok) throw new Error(`Falha ao consultar o pagamento (HTTP ${response.status}).`);
  return response.json();
}

type Charge = { status: string; amount?: { value: number; currency: string; summary?: { paid: number; refunded: number } } };

export async function applyApprovedCheckout(provider: Provider, checkoutId: string, resourceId: string) {
  const db = admin();
  const { data: session, error } = await db.from('billing_checkout_sessions')
    .select('id, status, provider_session_id, amount_cents, payment_connection_id, payment_environment')
    .eq('id', checkoutId).eq('provider', provider).maybeSingle();
  if (error || !session) throw new Error('Checkout indisponível para conciliação.');
  if (session.status === 'paid') return { applied: false, duplicate: true };
  if (session.status !== 'pending') return { applied: false };
  if (!session.payment_connection_id) throw new BillingInputError('O checkout anterior requer conciliação manual.');

  const credentials = await getCheckoutCredentials(session.payment_connection_id, provider, session.payment_environment);
  const mismatch = new BillingInputError('O pagamento não corresponde ao checkout.');
  let cents: number;
  if (provider === 'mercadopago') {
    const payment = await getResource(`${mercadoPago}/v1/payments/${resourceId}`, credentials);
    if (String(payment.id) !== resourceId || payment.external_reference !== checkoutId ||
        payment.live_mode !== (session.payment_environment === 'production')) throw mismatch;
    if (payment.status !== 'approved') return { applied: false };
    if (payment.currency_id !== 'BRL' || !/^\d+(\.\d{1,2})?$/.test(String(payment.transaction_amount)) ||
        Number(payment.transaction_amount_refunded ?? 0) !== 0 || !/^\d+$/.test(String(payment.order?.id))) throw mismatch;
    const order = await getResource(`${mercadoPago}/merchant_orders/${payment.order.id}`, credentials);
    if (order.preference_id !== session.provider_session_id) throw mismatch;
    cents = Math.round(Number(payment.transaction_amount) * 100);
  } else {
    const order = await getResource(`${pagBank(session.payment_environment)}/orders/${resourceId}`, credentials);
    if (order.id !== resourceId || order.reference_id !== checkoutId) throw mismatch;
    const paid: Charge[] = (order.charges ?? []).filter((charge: Charge) => charge.status === 'PAID');
    if (!paid.length) return { applied: false };
    const amount = paid[0].amount;
    if (paid.length !== 1 || amount?.currency !== 'BRL' ||
        (amount.summary && (amount.summary.refunded !== 0 || amount.summary.paid !== amount.value))) throw mismatch;
    cents = amount.value;
  }
  if (!Number.isSafeInteger(cents) || cents !== session.amount_cents) throw mismatch;
  const result = await db.rpc('settle_billing_checkout', {
    p_checkout_id: checkoutId, p_provider: provider, p_session_id: session.provider_session_id,
    p_amount_cents: cents, p_payment_id: resourceId,
  });
  if (result.error) throw new Error(result.error.message);
  return result.data ? { applied: true } : { applied: false, duplicate: true };
}
