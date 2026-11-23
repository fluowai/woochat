import { NextResponse } from 'next/server';
import { requirePlatformRole } from '@/lib/saas/platform-access';
import { requireResellerRole } from '@/lib/resellers/server';
import { resellerAdminClient } from '@/lib/resellers/admin-client';
import { toErrorResponse } from '@/lib/auth/account';

async function authorize(role: 'read' | 'write') {
  try {
    await requirePlatformRole('mega_admin');
    return { mega: true, resellerId: null as string | null };
  } catch {
    const { reseller } = await requireResellerRole(role === 'write' ? 'super_admin' : 'support');
    return { mega: false, resellerId: reseller.id };
  }
}

export async function GET() {
  try {
    const access = await authorize('read');
    let query = resellerAdminClient()
      .from('plans')
      .select('id, code, name, description, is_active, reseller_id, plan_limits(*)')
      .order('created_at', { ascending: true });
    query = access.mega ? query.is('reseller_id', null) : query.eq('reseller_id', access.resellerId);
    const { data, error } = await query;
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ plans: data ?? [] });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function POST(request: Request) {
  try {
    const access = await authorize('write');
    const body = await request.json().catch(() => null) as Record<string, unknown> | null;
    const name = typeof body?.name === 'string' ? body.name.trim() : '';
    const code = typeof body?.code === 'string' ? body.code.trim().toLowerCase().replace(/[^a-z0-9_-]+/g, '-') : '';
    if (!name || !code) return NextResponse.json({ error: 'Nome e código são obrigatórios.' }, { status: 422 });
    const db = resellerAdminClient();
    const { data: plan, error } = await db.from('plans').insert({ code, name, description: typeof body?.description === 'string' ? body.description.trim() : '', is_active: body?.isActive !== false, reseller_id: access.resellerId }).select('id').single();
    if (error || !plan) return NextResponse.json({ error: error?.message ?? 'Não foi possível criar o plano.' }, { status: 400 });
    const integer = (value: unknown, fallback: number) => typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : fallback;
    const { error: limitError } = await db.from('plan_limits').insert({ plan_id: plan.id, max_users: integer(body?.maxUsers, 5), max_channels: integer(body?.maxChannels, 1), max_automations: integer(body?.maxAutomations, 10), max_contacts: integer(body?.maxContacts, 1000), max_ai_tokens_monthly: integer(body?.maxAiTokensMonthly, 100000) });
    if (limitError) return NextResponse.json({ error: limitError.message }, { status: 400 });
    return NextResponse.json({ success: true, id: plan.id }, { status: 201 });
  } catch (err) { return toErrorResponse(err); }
}
