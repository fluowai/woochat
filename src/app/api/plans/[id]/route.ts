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

    let planQuery = db
      .from('plans')
      .select('id, name, description, is_active, reseller_id')
      .eq('id', id);

    planQuery = access.mega
      ? planQuery.is('reseller_id', null)
      : planQuery.eq('reseller_id', access.resellerId);

    const { data: current, error: currentError } = await planQuery.single();
    if (currentError || !current) {
      return NextResponse.json({ error: 'Plano não encontrado.' }, { status: 404 });
    }

    const { data: currentLimit } = await db
      .from('plan_limits')
      .select('*')
      .eq('plan_id', id)
      .maybeSingle();

    const planPayload: Record<string, unknown> = {};
    if (typeof body?.name === 'string' && body.name.trim()) {
      planPayload.name = body.name.trim();
    }
    if (typeof body?.description === 'string') {
      planPayload.description = body.description.trim();
    }
    if (typeof body?.isActive === 'boolean') {
      planPayload.is_active = body.isActive;
    }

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
      updated_at: new Date().toISOString(),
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

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const access = await authorizeWrite();
    const { id } = await params;
    const db = resellerAdminClient();

    let planQuery = db
      .from('plans')
      .select('id, name, code, is_active, reseller_id')
      .eq('id', id);

    planQuery = access.mega
      ? planQuery.is('reseller_id', null)
      : planQuery.eq('reseller_id', access.resellerId);

    const { data: current, error: currentError } = await planQuery.single();
    if (currentError || !current) {
      return NextResponse.json({ error: 'Plano não encontrado.' }, { status: 404 });
    }

    // Check if subscriptions or resellers use this plan
    const { count: subCount } = await db
      .from('subscriptions')
      .select('id', { count: 'exact', head: true })
      .eq('plan_id', id);

    const { count: resellerCount } = await db
      .from('resellers')
      .select('id', { count: 'exact', head: true })
      .eq('plan_id', id);

    const isReferenced = (subCount ?? 0) > 0 || (resellerCount ?? 0) > 0;

    const url = new URL(request.url);
    const force = url.searchParams.get('force') === 'true';

    if (isReferenced && !force) {
      // Inactivate plan instead of hard deleting to prevent foreign key errors
      const { error: updateError } = await db
        .from('plans')
        .update({ is_active: false })
        .eq('id', id);

      if (updateError) {
        return NextResponse.json({ error: updateError.message }, { status: 400 });
      }

      return NextResponse.json({
        success: true,
        inactivated: true,
        message: 'O plano possui assinaturas ou revendas vinculadas e foi desativado com segurança.',
      });
    }

    // Hard delete
    await db.from('plan_limits').delete().eq('plan_id', id);
    const { error: deleteError } = await db.from('plans').delete().eq('id', id);
    if (deleteError) {
      return NextResponse.json({ error: deleteError.message }, { status: 400 });
    }

    return NextResponse.json({ success: true, deleted: true });
  } catch (err) {
    return toErrorResponse(err);
  }
}
