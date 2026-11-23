import { NextResponse } from 'next/server';
import { requirePlatformRole } from '@/lib/saas/platform-access';
import { requireResellerRole } from '@/lib/resellers/server';
import { resellerAdminClient } from '@/lib/resellers/admin-client';
import { toErrorResponse } from '@/lib/auth/account';

type PlanUpdate = {
  name?: unknown;
  description?: unknown;
  isActive?: unknown;
  maxUsers?: unknown;
  maxChannels?: unknown;
  maxAutomations?: unknown;
  maxContacts?: unknown;
  maxAiTokensMonthly?: unknown;
};

async function authorizeWrite() {
  try {
    await requirePlatformRole('mega_admin');
    return { mega: true, resellerId: null as string | null };
  } catch {
    const { reseller } = await requireResellerRole('super_admin');
    return { mega: false, resellerId: reseller.id };
  }
}

function integer(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0
    ? value
    : fallback;
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const access = await authorizeWrite();
    const { id } = await params;
    const body = (await request.json().catch(() => null)) as PlanUpdate | null;
    const db = resellerAdminClient();
    const { data: current, error: currentError } = await db
      .from('plans')
      .select('id, name, description, is_active, plan_limits(*)')
      .eq('id', id)
      .match(access.mega ? { reseller_id: null } : { reseller_id: access.resellerId })
      .single();
    if (currentError || !current) {
      return NextResponse.json({ error: 'Plano não encontrado.' }, { status: 404 });
    }

    const currentLimit = Array.isArray(current.plan_limits)
      ? current.plan_limits[0]
      : current.plan_limits;
    const planPayload = {
      ...(typeof body?.name === 'string' && body.name.trim()
        ? { name: body.name.trim() }
        : {}),
      ...(typeof body?.description === 'string'
        ? { description: body.description.trim() }
        : {}),
      ...(typeof body?.isActive === 'boolean' ? { is_active: body.isActive } : {}),
    };
    if (Object.keys(planPayload).length > 0) {
      const { error } = await db.from('plans').update(planPayload).eq('id', id);
      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    }

    const limits = {
      plan_id: id,
      max_users: integer(body?.maxUsers, currentLimit?.max_users ?? 5),
      max_channels: integer(body?.maxChannels, currentLimit?.max_channels ?? 1),
      max_automations: integer(body?.maxAutomations, currentLimit?.max_automations ?? 10),
      max_contacts: integer(body?.maxContacts, currentLimit?.max_contacts ?? 1000),
      max_ai_tokens_monthly: integer(
        body?.maxAiTokensMonthly,
        currentLimit?.max_ai_tokens_monthly ?? 100000,
      ),
    };
    const { error: limitError } = await db
      .from('plan_limits')
      .upsert(limits, { onConflict: 'plan_id' });
    if (limitError) return NextResponse.json({ error: limitError.message }, { status: 400 });

    return NextResponse.json({ success: true });
  } catch (err) {
    return toErrorResponse(err);
  }
}
