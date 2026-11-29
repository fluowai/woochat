import { createClient } from '@supabase/supabase-js';
import { encryptIntegrationCredentials, decryptIntegrationCredentials, sanitizeCredentials } from '@/lib/integrations/crypto';

export type PaymentProvider = 'mercadopago' | 'pagbank' | 'stone_infinity_pay';
export type PaymentScope = 'platform' | 'reseller';

function admin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('Supabase admin credentials missing from environment.');
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}

function encryptionKey(scope: PaymentScope, resellerId?: string | null) {
  return `payment:${scope}:${resellerId ?? 'platform'}`;
}

export async function listPaymentConnections() {
  const db = admin();
  const { data, error } = await db.from('platform_payment_connections').select('id, scope_type, reseller_id, provider, environment, credentials_encrypted, config, status, last_tested_at, last_error, created_at, updated_at, resellers(id, name)').order('scope_type').order('created_at');
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => ({ ...row, credentialsMasked: (() => { try { return sanitizeCredentials(decryptIntegrationCredentials(row.credentials_encrypted ?? '', encryptionKey(row.scope_type, row.reseller_id))); } catch { return {}; } })() }));
}

export async function savePaymentConnection(input: { scope: PaymentScope; resellerId?: string | null; provider: PaymentProvider; environment: 'sandbox' | 'production'; credentials: Record<string, unknown>; config?: Record<string, unknown> }) {
  const db = admin();
  const resellerId = input.scope === 'reseller' ? input.resellerId ?? null : null;
  if (input.scope === 'reseller' && !resellerId) throw new Error('Revenda obrigatória para conexão de revenda.');
  const encrypted = encryptIntegrationCredentials(input.credentials, encryptionKey(input.scope, resellerId));
  let existing = db.from('platform_payment_connections').select('id').eq('scope_type', input.scope);
  existing = input.scope === 'platform' ? existing.is('reseller_id', null) : existing.eq('reseller_id', resellerId);
  const { data: current } = await existing.maybeSingle();
  const query = current
    ? db.from('platform_payment_connections').update({ provider: input.provider, environment: input.environment, credentials_encrypted: encrypted, config: input.config ?? {}, status: 'untested', last_error: null }).eq('id', current.id)
    : db.from('platform_payment_connections').insert({ scope_type: input.scope, reseller_id: resellerId, provider: input.provider, environment: input.environment, credentials_encrypted: encrypted, config: input.config ?? {}, status: 'untested', last_error: null });
  const { data, error } = await query.select('id').single();
  if (error || !data) throw new Error(error?.message ?? 'Não foi possível salvar a conexão.');
  return data;
}

export async function getPaymentCredentials(scope: PaymentScope, resellerId?: string | null) {
  const db = admin();
  let query = db.from('platform_payment_connections').select('*').eq('scope_type', scope);
  query = scope === 'platform' ? query.is('reseller_id', null) : query.eq('reseller_id', resellerId ?? '');
  const { data, error } = await query.maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  return { id: data.id, provider: data.provider as PaymentProvider, environment: data.environment, credentials: decryptIntegrationCredentials(data.credentials_encrypted, encryptionKey(scope, data.reseller_id)) as Record<string, unknown>, config: data.config as Record<string, unknown> };
}

export async function getCheckoutCredentials(connectionId: string, provider: PaymentProvider, environment: string) {
  const { data, error } = await admin().from('platform_payment_connections')
    .select('scope_type, reseller_id, credentials_encrypted')
    .eq('id', connectionId).eq('provider', provider).eq('environment', environment).single();
  if (error || !data) throw new Error('Conexão de pagamento do checkout indisponível.');
  return decryptIntegrationCredentials(data.credentials_encrypted, encryptionKey(data.scope_type, data.reseller_id));
}
