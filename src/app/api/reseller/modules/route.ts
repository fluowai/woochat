import { NextResponse } from 'next/server';
import { requireResellerRole } from '@/lib/resellers/server';
import { toErrorResponse } from '@/lib/auth/account';
import { DEFAULT_MODULE_CATALOG } from '@/lib/saas/modules';

export const runtime = 'nodejs';

export async function GET(request: Request) {
  try {
    const { ctx, reseller } = await requireResellerRole('super_admin');
    const planId = new URL(request.url).searchParams.get('planId');
    const { data: plans, error: plansError } = await ctx.supabase.from('plans').select('id, name, code').eq('reseller_id', reseller.id).order('created_at');
    if (plansError) throw plansError;
    const selected = planId ?? plans?.[0]?.id;
    const { data: links, error: linksError } = selected ? await ctx.supabase.from('plan_modules').select('enabled, modules(code, is_core)').eq('plan_id', selected) : { data: [], error: null };
    if (linksError) throw linksError;
    const enabled = new Map((links ?? []).map((row) => { const linkedModule = Array.isArray(row.modules) ? row.modules[0] : row.modules; return [linkedModule?.code, Boolean(row.enabled)]; }));
    return NextResponse.json({ plans: plans ?? [], modules: DEFAULT_MODULE_CATALOG.map((catalogModule) => ({ code: catalogModule.code, enabled: catalogModule.isCore || enabled.get(catalogModule.code) === true, isCore: catalogModule.isCore })) });
  } catch (error) { return toErrorResponse(error); }
}

export async function PUT(request: Request) {
  try {
    const { ctx, reseller } = await requireResellerRole('super_admin');
    const body = await request.json() as { planId?: string; modules?: Array<{ code?: string; enabled?: boolean }> };
    if (!body.planId || !Array.isArray(body.modules)) return NextResponse.json({ error: 'Plano e módulos são obrigatórios.' }, { status: 400 });
    const { data: plan } = await ctx.supabase.from('plans').select('id').eq('id', body.planId).eq('reseller_id', reseller.id).maybeSingle();
    if (!plan) return NextResponse.json({ error: 'Plano não pertence a esta revenda.' }, { status: 403 });
    const catalog = new Map(DEFAULT_MODULE_CATALOG.map((catalogModule) => [catalogModule.code, catalogModule]));
    for (const item of body.modules) { const selectedModule = catalog.get(item.code as never); if (!selectedModule || selectedModule.isCore) continue; const { data: row } = await ctx.supabase.from('modules').select('id').eq('code', selectedModule.code).maybeSingle(); if (row) { const { error } = await ctx.supabase.from('plan_modules').upsert({ plan_id: body.planId, module_id: row.id, enabled: item.enabled === true, updated_at: new Date().toISOString() }, { onConflict: 'plan_id,module_id' }); if (error) throw error; } }
    return NextResponse.json({ ok: true });
  } catch (error) { return toErrorResponse(error); }
}
