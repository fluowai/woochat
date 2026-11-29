import { NextResponse } from 'next/server';
import { applyApprovedCheckout, BillingInputError } from '@/lib/platform/billing';

export async function POST(request: Request, context: { params: Promise<{ provider: string }> }) {
  const { provider } = await context.params;
  if (provider !== 'mercadopago' && provider !== 'pagbank') {
    return NextResponse.json({ error: 'Provedor não suportado.' }, { status: 422 });
  }
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return NextResponse.json({ error: 'Evento inválido.' }, { status: 400 });
  }
  if (provider === 'mercadopago' && body.type && body.type !== 'payment') {
    return NextResponse.json({ received: true, applied: false });
  }
  const checkoutId = provider === 'mercadopago' ? new URL(request.url).searchParams.get('checkout') : body.reference_id;
  const resourceId = provider === 'mercadopago' ? body.data?.id : body.id;
  if (typeof checkoutId !== 'string' || !/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(checkoutId) ||
      !(typeof resourceId === 'string' || Number.isSafeInteger(resourceId)) ||
      !(provider === 'mercadopago' ? /^\d+$/ : /^ORDE_[\da-z-]+$/i).test(String(resourceId))) {
    return NextResponse.json({ error: 'Referência de checkout ou pagamento inválida.' }, { status: 422 });
  }
  try {
    const result = await applyApprovedCheckout(provider, checkoutId, String(resourceId));
    return NextResponse.json({ received: true, ...result });
  } catch (err) {
    if (err instanceof BillingInputError) return NextResponse.json({ error: err.message }, { status: 422 });
    console.error('[billing webhook]', err);
    return NextResponse.json({ error: 'Conciliação temporariamente indisponível.' }, { status: 503 });
  }
}
