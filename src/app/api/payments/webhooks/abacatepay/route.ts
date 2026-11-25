import { createHmac } from 'node:crypto';
import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/flows/admin-client';
import { normalizeBillingWebhook } from '@/lib/payments/abacatepay';
import { resumeFlowRunAfterPayment } from '@/lib/flows/payment-resume';
import { constantTimeEqual } from '@/lib/security/constant-time';

const MAX_WEBHOOK_BYTES = 1_048_576;

function verifiedSignature(rawBody: string, signature: string | null, secret: string): boolean {
  if (!signature) return false;
  const expected = createHmac('sha256', secret).update(rawBody).digest('hex');
  return constantTimeEqual(signature, expected) || constantTimeEqual(signature, `sha256=${expected}`);
}

export async function POST(request: Request) {
  const secret = process.env.ABACATEPAY_WEBHOOK_SECRET;
  if (!secret) {
    if (process.env.NODE_ENV === 'production') {
      return NextResponse.json({ error: 'webhook_not_configured' }, { status: 503 });
    }
    console.warn('[abacatepay/webhook] ABACATEPAY_WEBHOOK_SECRET não configurado (ambiente não-produção)');
  }

  const rawBody = await request.text();
  if (Buffer.byteLength(rawBody, 'utf8') > MAX_WEBHOOK_BYTES) {
    return NextResponse.json({ error: 'payload_too_large' }, { status: 413 });
  }

  if (secret) {
    const signature = request.headers.get('x-webhook-signature')
      ?? request.headers.get('x-abacatepay-signature')
      ?? request.headers.get('x-hub-signature-256');
    if (!verifiedSignature(rawBody, signature, secret)) {
      return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
    }
  }

  let payload: unknown;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }

  const event = normalizeBillingWebhook(payload);
  if (!event.billingId) return NextResponse.json({ ok: true, ignored: true });

  const status = event.status?.includes('PAID') || event.status === 'COMPLETED' ? 'PAID' : event.status;
  const db = supabaseAdmin();

  const { data: payment, error: fetchError } = await db
    .from('pix_payments')
    .select('*')
    .eq('provider', 'abacatepay')
    .eq('provider_billing_id', event.billingId)
    .maybeSingle();

  if (fetchError) {
    console.error('[abacatepay/webhook] falha ao localizar cobrança');
    return NextResponse.json({ error: 'internal_error' }, { status: 500 });
  }
  if (!payment) return NextResponse.json({ ok: true, ignored: true });

  const { data: updated, error: updateError } = await db
    .from('pix_payments')
    .update({
      status: status ?? payment.status,
      paid_at: status === 'PAID' ? new Date().toISOString() : payment.paid_at,
      updated_at: new Date().toISOString(),
    })
    .eq('id', payment.id)
    .neq('status', 'PAID')
    .select('id');

  if (updateError) {
    console.error('[abacatepay/webhook] falha ao atualizar cobrança');
    return NextResponse.json({ error: 'internal_error' }, { status: 500 });
  }

  if (status === 'PAID' && updated?.length && payment.flow_run_id) {
    await resumeFlowRunAfterPayment(db, payment);
  }

  return NextResponse.json({ ok: true });
}
