import { NextResponse } from 'next/server';
import { requirePlatformRole } from '@/lib/saas/platform-access';
import { resellerAdminClient } from '@/lib/resellers/admin-client';
import { toErrorResponse } from '@/lib/auth/account';

export async function GET() {
  try {
    await requirePlatformRole('support');
    const db = resellerAdminClient();
    const [{ data: plans, error: plansError }, { data: resellers, error: resellersError }] = await Promise.all([
      db.from('whatsapp_api_plans')
        .select('id, code, name, description, price_cents, currency, interval, is_active, whatsapp_api_plan_limits(*)')
        .order('price_cents', { ascending: true }),
      db.from('resellers')
        .select('id, name, slug, status, created_at, whatsapp_api_reseller_settings(id, status, margin_percent, default_plan_id, whatsapp_api_plans(code, name))')
        .order('created_at', { ascending: true }),
    ]);
    if (plansError) return NextResponse.json({ error: plansError.message }, { status: 400 });
    if (resellersError) return NextResponse.json({ error: resellersError.message }, { status: 400 });
    return NextResponse.json({ product: 'whatsapp_api', domain: 'minhaapi.wootech.com.br', plans: plans ?? [], resellers: resellers ?? [] });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function POST(request: Request) {
  try {
    await requirePlatformRole('mega_admin');
    const body = await request.json().catch(() => null) as Record<string, unknown> | null;
    const resellerId = typeof body?.resellerId === 'string' ? body.resellerId : '';
    const planId = typeof body?.defaultPlanId === 'string' && body.defaultPlanId ? body.defaultPlanId : null;
    const status = body?.status === 'suspended' ? 'suspended' : 'active';
    const margin = typeof body?.marginPercent === 'number' && Number.isFinite(body.marginPercent)
      ? Math.max(0, Math.min(100, body.marginPercent))
      : 20;
    if (!resellerId) return NextResponse.json({ error: 'resellerId é obrigatório.' }, { status: 422 });
    const db = resellerAdminClient();
    const { data, error } = await db.from('whatsapp_api_reseller_settings').upsert({
      reseller_id: resellerId,
      default_plan_id: planId,
      status,
      margin_percent: margin,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'reseller_id' }).select('id, reseller_id, default_plan_id, status, margin_percent').single();
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ product: 'whatsapp_api', setting: data });
  } catch (err) {
    return toErrorResponse(err);
  }
}
