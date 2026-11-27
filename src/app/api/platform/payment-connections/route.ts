import { NextResponse } from 'next/server';
import { requirePlatformRole } from '@/lib/saas/platform-access';
import { toErrorResponse } from '@/lib/auth/account';
import { listPaymentConnections, savePaymentConnection } from '@/lib/platform/payment-connections';

export async function GET() { try { await requirePlatformRole('mega_admin'); return NextResponse.json({ connections: await listPaymentConnections() }); } catch (err) { return toErrorResponse(err); } }
export async function POST(request: Request) {
  try {
    await requirePlatformRole('mega_admin');
    const body = await request.json();
    if (!['platform', 'reseller'].includes(body.scope) || !['mercadopago', 'pagbank', 'stone_infinity_pay'].includes(body.provider)) return NextResponse.json({ error: 'Escopo ou provedor inválido.' }, { status: 422 });
    if (!body.credentials || typeof body.credentials !== 'object') return NextResponse.json({ error: 'Credenciais obrigatórias.' }, { status: 422 });
    return NextResponse.json({ success: true, connection: await savePaymentConnection(body) }, { status: 201 });
  } catch (err) { return toErrorResponse(err); }
}
