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
    const db = resellerAdminClient();

    let query = db
      .from('plans')
      .select('id, code, name, description, is_active, reseller_id, created_at')
      .order('created_at', { ascending: true });

    query = access.mega
      ? query.is('reseller_id', null)
      : query.eq('reseller_id', access.resellerId);

    const { data: plansData, error: plansError } = await query;
    if (plansError) {
      return NextResponse.json({ error: plansError.message }, { status: 400 });
    }

    const planIds = (plansData ?? []).map((p) => p.id);
    const { data: limitsData, error: limitsError } = planIds.length > 0
      ? await db
          .from('plan_limits')
          .select('*')
          .in('plan_id', planIds)
      : { data: [], error: null };

    if (limitsError) {
      return NextResponse.json({ error: limitsError.message }, { status: 400 });
    }

    const limitsByPlan = new Map((limitsData ?? []).map((l) => [l.plan_id, l]));

    const plans = (plansData ?? []).map((p) => {
      const limit = limitsByPlan.get(p.id);
      return {
        ...p,
        plan_limits: limit ? [limit] : [],
      };
    });

    return NextResponse.json({ plans });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function POST(request: Request) {
  try {
    const access = await authorize('write');
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const name = typeof body?.name === 'string' ? body.name.trim() : '';
    const code =
      typeof body?.code === 'string'
        ? body.code.trim().toLowerCase().replace(/[^a-z0-9_-]+/g, '-')
        : '';
    if (!name || !code) {
      return NextResponse.json({ error: 'Nome e código são obrigatórios.' }, { status: 422 });
    }

    const db = resellerAdminClient();
    const { data: plan, error } = await db
      .from('plans')
      .insert({
        code,
        name,
        description: typeof body?.description === 'string' ? body.description.trim() : '',
        is_active: body?.isActive !== false,
        reseller_id: access.resellerId,
      })
      .select('id')
      .single();

    if (error || !plan) {
      return NextResponse.json(
        { error: error?.message ?? 'Não foi possível criar o plano.' },
        { status: 400 },
      );
    }

    const integer = (value: unknown, fallback: number) =>
      typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : fallback;

    const { error: limitError } = await db.from('plan_limits').insert({
      plan_id: plan.id,
      max_users: integer(body?.maxUsers, 5),
      max_channels: integer(body?.maxChannels, 1),
      max_automations: integer(body?.maxAutomations, 10),
      max_contacts: integer(body?.maxContacts, 1000),
      max_ai_tokens_monthly: integer(body?.maxAiTokensMonthly, 100000),
    });

    if (limitError) {
      // Evita deixar um plano órfão quando a criação das cotas falhar.
      await db.from('plans').delete().eq('id', plan.id).eq('reseller_id', access.resellerId);
      return NextResponse.json({ error: limitError.message }, { status: 400 });
    }

    return NextResponse.json({ success: true, id: plan.id }, { status: 201 });
  } catch (err) {
    return toErrorResponse(err);
  }
}
