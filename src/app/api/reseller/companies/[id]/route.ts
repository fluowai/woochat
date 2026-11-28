import { NextResponse } from 'next/server';
import { requireResellerRole } from '@/lib/resellers/server';
import { resellerAdminClient } from '@/lib/resellers/admin-client';
import { toErrorResponse } from '@/lib/auth/account';
import { isSegmentId } from '@/lib/segments';

type Params = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Params) {
  try {
    const { id } = await params;
    const { reseller } = await requireResellerRole('super_admin');
    const admin = resellerAdminClient();
    const { data: company, error: lookupError } = await admin.from('accounts').select('id, name, segment').eq('id', id).eq('reseller_id', reseller.id).maybeSingle();
    if (lookupError) throw lookupError;
    if (!company) return NextResponse.json({ error: 'Empresa cliente não encontrada.' }, { status: 404 });
    const body = (await request.json().catch(() => null)) as { name?: unknown; segment?: unknown; status?: unknown } | null;
    const name = typeof body?.name === 'string' ? body.name.trim() : company.name;
    const rawSegment = typeof body?.segment === 'string' ? body.segment.trim().toLowerCase() : company.segment ?? 'generico';
    if (!name) return NextResponse.json({ error: 'O nome da empresa é obrigatório.' }, { status: 400 });
    const segment = isSegmentId(rawSegment) ? rawSegment : 'generico';
    const { error } = await admin.from('accounts').update({ name, segment }).eq('id', id).eq('reseller_id', reseller.id);
    if (error) throw error;
    if (body?.status === 'active' || body?.status === 'suspended' || body?.status === 'trial') {
      const { error: subscriptionError } = await admin.from('subscriptions').update({ status: body.status }).eq('account_id', id);
      if (subscriptionError) throw subscriptionError;
    }
    return NextResponse.json({ success: true });
  } catch (err) { return toErrorResponse(err); }
}

export async function DELETE(_request: Request, { params }: Params) {
  try {
    const { id } = await params;
    const { reseller } = await requireResellerRole('super_admin');
    const admin = resellerAdminClient();
    const { data: company, error: lookupError } = await admin.from('accounts').select('id').eq('id', id).eq('reseller_id', reseller.id).maybeSingle();
    if (lookupError) throw lookupError;
    if (!company) return NextResponse.json({ error: 'Empresa cliente não encontrada.' }, { status: 404 });
    const { error } = await admin.from('accounts').delete().eq('id', id).eq('reseller_id', reseller.id);
    if (error) throw error;
    return NextResponse.json({ success: true });
  } catch (err) { return toErrorResponse(err); }
}
