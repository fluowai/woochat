import { NextResponse } from 'next/server';
import { requirePlatformRole } from '@/lib/saas/platform-access';
import { toErrorResponse } from '@/lib/auth/account';
import { resellerAdminClient } from '@/lib/resellers/admin-client';

export const runtime = 'nodejs';

type RawLimit = {
  plan_id?: string;
  max_users?: number | null;
  max_channels?: number | null;
  max_automations?: number | null;
  max_contacts?: number | null;
  max_ai_tokens_monthly?: number | null;
  max_reseller_clients?: number | null;
  max_users_per_client?: number | null;
  max_channels_per_client?: number | null;
  allow_white_label?: boolean | null;
  allow_custom_domain?: boolean | null;
  allow_client_billing?: boolean | null;
};

type RawPlan = {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  is_active: boolean;
  reseller_id?: string | null;
  audience?: 'user' | 'reseller' | null;
  created_at?: string;
};

function integer(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0
    ? value
    : fallback;
}

export async function GET(request: Request) {
  try {
    await requirePlatformRole('mega_admin');
    const admin = resellerAdminClient();

    const url = new URL(request.url);
    const activeOnly = url.searchParams.get('activeOnly') === 'true';

    let query = admin
      .from('plans')
      .select('id, code, name, description, is_active, reseller_id, audience, created_at')
      .is('reseller_id', null)
      .order('created_at', { ascending: true });

    if (activeOnly) {
      query = query.eq('is_active', true);
    }

    const primaryResult = await query;
    let data = primaryResult.data as unknown as RawPlan[] | null;
    let error = primaryResult.error;
    // Keep the platform screen readable while an older deployment is awaiting
    // the additive audience migration.
    if (error && /audience/i.test(error.message)) {
      const legacyQuery = admin
        .from('plans')
        .select('id, code, name, description, is_active, reseller_id, created_at')
        .is('reseller_id', null)
        .order('created_at', { ascending: true });
      if (activeOnly) legacyQuery.eq('is_active', true);
      const legacyResult = await legacyQuery;
      data = legacyResult.data as unknown as RawPlan[] | null;
      error = legacyResult.error;
    }
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    const rawPlans = data ?? [];
    const planIds = rawPlans.map((plan) => plan.id);

    const { data: limitRows, error: limitsError } = planIds.length
      ? await admin
          .from('plan_limits')
          .select('*')
          .in('plan_id', planIds)
      : { data: [], error: null };

    if (limitsError) {
      return NextResponse.json({ error: limitsError.message }, { status: 400 });
    }

    const limitsByPlan = new Map(
      (limitRows ?? []).map((limit) => [limit.plan_id, limit as RawLimit]),
    );

    const plans = rawPlans.map((p) => {
      const limits = limitsByPlan.get(p.id);
      return {
        id: p.id,
        code: p.code,
        name: p.name,
        description: p.description ?? '',
        isActive: p.is_active,
        audience: p.audience === 'reseller' ? 'reseller' : 'user',
        limits: {
          maxUsers: Number(limits?.max_users ?? 5),
          maxChannels: Number(limits?.max_channels ?? 1),
          maxAutomations: Number(limits?.max_automations ?? 10),
          maxContacts: Number(limits?.max_contacts ?? 1000),
          maxAiTokensMonthly: Number(limits?.max_ai_tokens_monthly ?? 100000),
          reseller: {
            maxClients: Number(limits?.max_reseller_clients ?? 0),
            maxUsersPerClient: Number(limits?.max_users_per_client ?? 0),
            maxChannelsPerClient: Number(limits?.max_channels_per_client ?? 0),
            allowWhiteLabel: limits?.allow_white_label ?? false,
            allowCustomDomain: limits?.allow_custom_domain ?? false,
            allowClientBilling: limits?.allow_client_billing ?? false,
          },
        },
      };
    });

    return NextResponse.json({ plans });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function POST(request: Request) {
  try {
    await requirePlatformRole('mega_admin');
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const name = typeof body?.name === 'string' ? body.name.trim() : '';
    const audience = body?.audience === 'reseller' ? 'reseller' : 'user';
    const code =
      typeof body?.code === 'string'
        ? body.code.trim().toLowerCase().replace(/[^a-z0-9_-]+/g, '-')
        : '';

    if (!name || !code) {
      return NextResponse.json({ error: 'Nome e código são obrigatórios.' }, { status: 422 });
    }

    const db = resellerAdminClient();
    const { data: plan, error: planError } = await db
      .from('plans')
      .insert({
        code,
        name,
        description: typeof body?.description === 'string' ? body.description.trim() : '',
        is_active: body?.isActive !== false,
        reseller_id: null,
        audience,
      })
      .select('id')
      .single();

    if (planError || !plan) {
      return NextResponse.json(
        { error: planError?.message ?? 'Não foi possível criar o plano.' },
        { status: 400 },
      );
    }

    const { error: limitError } = await db.from('plan_limits').insert({
      plan_id: plan.id,
      max_users: integer(body?.maxUsers, 5),
      max_channels: integer(body?.maxChannels, 1),
      max_automations: integer(body?.maxAutomations, 10),
      max_contacts: integer(body?.maxContacts, 1000),
      max_ai_tokens_monthly: integer(body?.maxAiTokensMonthly, 100000),
      max_reseller_clients: integer(body?.maxResellerClients, 0),
      max_users_per_client: integer(body?.maxUsersPerClient, 0),
      max_channels_per_client: integer(body?.maxChannelsPerClient, 0),
      allow_white_label: body?.allowWhiteLabel === true,
      allow_custom_domain: body?.allowCustomDomain === true,
      allow_client_billing: body?.allowClientBilling === true,
    });

    if (limitError) {
      return NextResponse.json({ error: limitError.message }, { status: 400 });
    }

    return NextResponse.json({ success: true, id: plan.id }, { status: 201 });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function PATCH(request: Request) {
  try {
    await requirePlatformRole('mega_admin');
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const id = typeof body?.id === 'string' ? body.id : '';

    if (!id) {
      return NextResponse.json({ error: 'ID do plano é obrigatório.' }, { status: 422 });
    }

    const db = resellerAdminClient();
    const { data: current, error: currentError } = await db
      .from('plans')
      .select('id, name, description, is_active')
      .eq('id', id)
      .is('reseller_id', null)
      .single();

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
      const { error: updateError } = await db.from('plans').update(planPayload).eq('id', id);
      if (updateError) {
        return NextResponse.json({ error: updateError.message }, { status: 400 });
      }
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

    if (limitError) {
      return NextResponse.json({ error: limitError.message }, { status: 400 });
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function DELETE(request: Request) {
  try {
    await requirePlatformRole('mega_admin');
    const url = new URL(request.url);
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const id = url.searchParams.get('id') || (typeof body?.id === 'string' ? body.id : '');

    if (!id) {
      return NextResponse.json({ error: 'ID do plano é obrigatório.' }, { status: 422 });
    }

    const db = resellerAdminClient();
    const { data: current, error: currentError } = await db
      .from('plans')
      .select('id, name, code, is_active')
      .eq('id', id)
      .is('reseller_id', null)
      .single();

    if (currentError || !current) {
      return NextResponse.json({ error: 'Plano não encontrado.' }, { status: 404 });
    }

    // Check if referenced
    const { count: subCount } = await db
      .from('subscriptions')
      .select('id', { count: 'exact', head: true })
      .eq('plan_id', id);

    const { count: resellerCount } = await db
      .from('resellers')
      .select('id', { count: 'exact', head: true })
      .eq('plan_id', id);

    const isReferenced = (subCount ?? 0) > 0 || (resellerCount ?? 0) > 0;
    const force = url.searchParams.get('force') === 'true';

    if (isReferenced && !force) {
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
