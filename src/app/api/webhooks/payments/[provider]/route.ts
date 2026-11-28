import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { applyApprovedCheckout } from '@/lib/platform/billing';

function db() { return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { autoRefreshToken: false, persistSession: false } }); }

export async function POST(request: Request, context: { params: Promise<{ provider: string }> }) {
  const { provider } = await context.params;
  if (!['mercadopago', 'pagbank'].includes(provider)) return NextResponse.json({ error: 'Provider não suportado.' }, { status: 422 });
  const body = await request.json().catch(() => ({}));
  const providerEventId = String(body.id || body.event_id || body.data?.id || '');
  if (!providerEventId) return NextResponse.json({ received: true });
  const admin = db();
  const { error: eventError } = await admin.from('payment_webhook_events').insert({ provider, provider_event_id: providerEventId, payload: body });
  if (eventError?.code === '23505') return NextResponse.json({ received: true, duplicate: true });
  if (eventError) return NextResponse.json({ error: 'Não foi possível registrar o evento.' }, { status: 500 });
  const externalId = String(body.data?.id || body.id);
  const result = await applyApprovedCheckout(provider, externalId, body);
  await admin.from('payment_webhook_events').update({ processed_at: new Date().toISOString() }).eq('provider', provider).eq('provider_event_id', providerEventId);
  return NextResponse.json({ received: true, applied: result.applied });
}
