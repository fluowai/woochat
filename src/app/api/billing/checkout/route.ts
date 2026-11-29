import { NextResponse } from 'next/server';
import { requireRole, toErrorResponse } from '@/lib/auth/account';
import { BillingInputError, createBillingCheckout } from '@/lib/platform/billing';

export async function POST(request: Request) {
  try {
    const ctx = await requireRole('admin');
    const body = await request.json().catch(() => null);
    if (!body || ![body.planId, body.customerEmail, body.successUrl, body.cancelUrl].every(
      value => typeof value === 'string' && value.trim(),
    ) || !/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(body.planId)) {
      return NextResponse.json({ error: 'Informe um plano, e-mail e URLs de sucesso e cancelamento válidos.' }, { status: 422 });
    }
    const result = await createBillingCheckout({
      accountId: ctx.accountId, planId: body.planId, customerEmail: body.customerEmail,
      customerName: body.customerName, successUrl: body.successUrl, cancelUrl: body.cancelUrl,
    });
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    if (err instanceof BillingInputError) return NextResponse.json({ error: err.message }, { status: 422 });
    return toErrorResponse(err);
  }
}
