import { NextResponse } from 'next/server';
import { requireRole, toErrorResponse } from '@/lib/auth/account';
import { createBillingCheckout } from '@/lib/platform/billing';

export async function POST(request: Request) {
  try {
    const ctx = await requireRole('admin');
    const body = await request.json();
    if (!body.planId || !Number.isInteger(body.amountCents) || body.amountCents <= 0 || !body.customerEmail || !body.successUrl || !body.cancelUrl) return NextResponse.json({ error: 'planId, amountCents, customerEmail, successUrl e cancelUrl são obrigatórios.' }, { status: 422 });
    const result = await createBillingCheckout({ accountId: ctx.accountId, planId: body.planId, amountCents: body.amountCents, customerEmail: body.customerEmail, customerName: body.customerName, successUrl: body.successUrl, cancelUrl: body.cancelUrl });
    return NextResponse.json(result, { status: 201 });
  } catch (err) { return toErrorResponse(err); }
}
