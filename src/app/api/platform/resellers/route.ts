// ============================================================
// /api/platform/resellers
//
// GET   — List all reseller partner organizations across the platform
// POST  — Register a new reseller partner and assign super admin
// PATCH — Update reseller status (active, suspended, trial) or metadata
// DELETE — Remove a reseller partner and its dependent control-plane records
// ============================================================

import { NextResponse } from 'next/server';
import { requirePlatformRole } from '@/lib/saas/platform-access';
import { toErrorResponse } from '@/lib/auth/account';
import { resellerAdminClient } from '@/lib/resellers/admin-client';

export async function GET() {
  try {
    await requirePlatformRole('mega_admin');
    const db = resellerAdminClient();

    const { data: resellers, error } = await db
      .from('resellers')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    type ResellerRow = {
      id: string;
      name: string;
      slug: string;
      document?: string | null;
      contact_email: string;
      status: string;
      created_at: string;
      plan_id?: string | null;
      subscription_status?: string;
      subscription_ends_at?: string | null;
      notes?: string | null;
    };

    const resellerRows = (resellers ?? []) as unknown as ResellerRow[];
    const resellerIds = resellerRows.map((reseller) => reseller.id);
    const planIds = resellerRows
      .map((reseller) => reseller.plan_id)
      .filter((planId): planId is string => Boolean(planId));

    const [{ data: members }, { data: accounts }, { data: plans }] =
      await Promise.all([
        resellerIds.length
          ? db.from('reseller_members').select('reseller_id').in('reseller_id', resellerIds)
          : Promise.resolve({ data: [], error: null }),
        resellerIds.length
          ? db.from('accounts').select('id, reseller_id').in('reseller_id', resellerIds)
          : Promise.resolve({ data: [], error: null }),
        planIds.length
          ? db.from('plans').select('id, code, name').in('id', planIds)
          : Promise.resolve({ data: [], error: null }),
      ]);

    const membersByReseller = new Map<string, number>();
    for (const member of members ?? []) {
      membersByReseller.set(member.reseller_id, (membersByReseller.get(member.reseller_id) ?? 0) + 1);
    }
    const accountsByReseller = new Map<string, number>();
    for (const account of accounts ?? []) {
      accountsByReseller.set(account.reseller_id, (accountsByReseller.get(account.reseller_id) ?? 0) + 1);
    }
    const plansById = new Map((plans ?? []).map((plan) => [plan.id, plan]));

    const formatted = resellerRows.map((r) => ({
      id: r.id,
      name: r.name,
      slug: r.slug,
      document: r.document,
      contactEmail: r.contact_email,
      status: r.status,
      createdAt: r.created_at,
      membersCount: membersByReseller.get(r.id) ?? 0,
      companiesCount: accountsByReseller.get(r.id) ?? 0,
      planId: r.plan_id ?? null,
      plan: r.plan_id ? plansById.get(r.plan_id) ?? null : null,
      subscriptionStatus: r.subscription_status ?? null,
      subscriptionEndsAt: r.subscription_ends_at ?? null,
      notes: r.notes ?? null,
    }));

    return NextResponse.json({ resellers: formatted });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requirePlatformRole('mega_admin');

    const body = (await request.json().catch(() => null)) as {
      name?: unknown;
      slug?: unknown;
      contactEmail?: unknown;
      document?: unknown;
      status?: unknown;
      superAdminEmail?: unknown;
      superAdminPassword?: unknown;
      planId?: unknown;
      subscriptionStatus?: unknown;
      subscriptionEndsAt?: unknown;
      periodDays?: unknown;
      notes?: unknown;
    } | null;

    const name = typeof body?.name === 'string' ? body.name.trim() : '';
    const rawSlug =
      typeof body?.slug === 'string' ? body.slug.trim().toLowerCase() : '';
    const slug = rawSlug.replace(/[^a-z0-9_-]/g, '-');
    const contactEmail =
      typeof body?.contactEmail === 'string'
        ? body.contactEmail.trim().toLowerCase()
        : '';
    const document =
      typeof body?.document === 'string' ? body.document.trim() : null;
    const status =
      body?.status === 'suspended' || body?.status === 'trial'
        ? body.status
        : 'active';
    const superAdminEmail =
      typeof body?.superAdminEmail === 'string'
        ? body.superAdminEmail.trim().toLowerCase()
        : '';
    const superAdminPassword =
      typeof body?.superAdminPassword === 'string'
        ? body.superAdminPassword
        : '';
    const planId =
      typeof body?.planId === 'string' && body.planId.trim()
        ? body.planId.trim()
        : null;
    const rawSubscriptionStatus =
      typeof body?.subscriptionStatus === 'string'
        ? body.subscriptionStatus
        : '';
    const subscriptionStatus = [
      'active',
      'trial',
      'past_due',
      'suspended',
      'canceled',
    ].includes(rawSubscriptionStatus)
      ? rawSubscriptionStatus
      : 'active';
    const periodDays = Number(body?.periodDays);
    const rawEndsAt =
      typeof body?.subscriptionEndsAt === 'string'
        ? body.subscriptionEndsAt
        : '';
    const subscriptionEndsAt = rawEndsAt
      ? new Date(rawEndsAt)
      : Number.isFinite(periodDays) && periodDays > 0
        ? new Date(Date.now() + periodDays * 86_400_000)
        : null;
    const notes =
      typeof body?.notes === 'string' ? body.notes.trim() || null : null;

    if (subscriptionEndsAt && Number.isNaN(subscriptionEndsAt.getTime())) {
      return NextResponse.json(
        { error: 'A data de vencimento é inválida.' },
        { status: 400 }
      );
    }

    if (!name || !slug || !contactEmail) {
      return NextResponse.json(
        { error: 'Nome, slug e e-mail de contato são obrigatórios.' },
        { status: 400 }
      );
    }

    if (superAdminPassword && !superAdminEmail) {
      return NextResponse.json(
        {
          error: 'Informe o e-mail do Super Admin para criar o acesso inicial.',
        },
        { status: 400 }
      );
    }

    if (superAdminPassword && superAdminPassword.length < 6) {
      return NextResponse.json(
        { error: 'A senha inicial deve ter pelo menos 6 caracteres.' },
        { status: 400 }
      );
    }

    const db = resellerAdminClient();

    // 1. Insert reseller
    const { data: newReseller, error: resErr } = await db
      .from('resellers')
      .insert({
        name,
        slug,
        contact_email: contactEmail,
        document,
        status,
        plan_id: planId,
        subscription_status: subscriptionStatus,
        subscription_ends_at: subscriptionEndsAt?.toISOString() ?? null,
        notes,
      })
      .select('id, name, slug, contact_email, status, created_at')
      .single();

    if (resErr || !newReseller) {
      console.error('[platform/resellers] insert error:', resErr);
      return NextResponse.json(
        { error: resErr?.message ?? 'Erro ao cadastrar revenda.' },
        { status: 400 }
      );
    }

    // 2. Link an existing user or create the initial Super Admin access.
    let memberLinked = false;
    if (superAdminEmail) {
      let userId: string | null = null;
      const { data: profile } = await db
        .from('profiles')
        .select('user_id')
        .eq('email', superAdminEmail)
        .maybeSingle();
      userId = profile?.user_id ?? null;

      if (!userId && superAdminPassword) {
        const { data: authData, error: authErr } =
          await db.auth.admin.createUser({
            email: superAdminEmail,
            password: superAdminPassword,
            email_confirm: true,
            user_metadata: { full_name: name },
          });

        if (authErr || !authData?.user) {
          await db.from('resellers').delete().eq('id', newReseller.id);
          const duplicate = /already|exists|registered/i.test(
            authErr?.message ?? ''
          );
          return NextResponse.json(
            {
              error: duplicate
                ? 'Já existe um usuário cadastrado com este e-mail.'
                : (authErr?.message ?? 'Erro ao criar usuário de acesso.'),
            },
            { status: duplicate ? 409 : 400 }
          );
        }
        userId = authData.user.id;
      }

      if (userId) {
        await db.from('reseller_members').upsert(
          {
            reseller_id: newReseller.id,
            user_id: userId,
            role: 'super_admin',
          },
          { onConflict: 'reseller_id, user_id' }
        );
        memberLinked = true;
      }
    }

    // 3. Audit trail
    try {
      await db.from('audit_log').insert({
        actor_id: ctx.userId,
        actor_role: 'mega_admin',
        action: 'platform.reseller_created',
        target_id: newReseller.id,
        target_type: 'reseller',
        details: {
          name,
          slug,
          contact_email: contactEmail,
          status,
          super_admin_email: superAdminEmail,
          super_admin_linked: memberLinked,
        },
      });
    } catch (auditErr) {
      console.warn('[platform/resellers] audit log warning:', auditErr);
    }

    return NextResponse.json({
      success: true,
      reseller: {
        id: newReseller.id,
        name: newReseller.name,
        slug: newReseller.slug,
        contactEmail: newReseller.contact_email,
        status: newReseller.status,
        createdAt: newReseller.created_at,
        membersCount: memberLinked ? 1 : 0,
        companiesCount: 0,
        planId,
        subscriptionStatus,
        subscriptionEndsAt: subscriptionEndsAt?.toISOString() ?? null,
      },
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function DELETE(request: Request) {
  try {
    const ctx = await requirePlatformRole('mega_admin');
    const body = (await request.json().catch(() => null)) as {
      resellerId?: unknown;
    } | null;
    const resellerId =
      typeof body?.resellerId === 'string' ? body.resellerId.trim() : '';

    if (!resellerId) {
      return NextResponse.json(
        { error: 'ID da revenda é obrigatório.' },
        { status: 400 }
      );
    }

    const db = resellerAdminClient();
    const { data: reseller, error: findError } = await db
      .from('resellers')
      .select('id, name, slug')
      .eq('id', resellerId)
      .maybeSingle();

    if (findError) {
      return NextResponse.json({ error: findError.message }, { status: 400 });
    }
    if (!reseller) {
      return NextResponse.json(
        { error: 'Revenda não encontrada.' },
        { status: 404 }
      );
    }

    const { error: deleteError } = await db
      .from('resellers')
      .delete()
      .eq('id', resellerId);
    if (deleteError) {
      return NextResponse.json({ error: deleteError.message }, { status: 400 });
    }

    try {
      await db.from('audit_log').insert({
        actor_id: ctx.userId,
        actor_role: 'mega_admin',
        action: 'platform.reseller_deleted',
        target_id: resellerId,
        target_type: 'reseller',
        details: { name: reseller.name, slug: reseller.slug },
      });
    } catch (auditErr) {
      console.warn('[platform/resellers] audit delete warning:', auditErr);
    }

    return NextResponse.json({ success: true, resellerId });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function PATCH(request: Request) {
  try {
    const ctx = await requirePlatformRole('mega_admin');

    const body = (await request.json().catch(() => null)) as {
      resellerId?: unknown;
      status?: unknown;
      name?: unknown;
      slug?: unknown;
      contactEmail?: unknown;
      document?: unknown;
      planId?: unknown;
      subscriptionStatus?: unknown;
      subscriptionEndsAt?: unknown;
      notes?: unknown;
    } | null;

    const resellerId =
      typeof body?.resellerId === 'string' ? body.resellerId.trim() : '';
    if (!resellerId) {
      return NextResponse.json(
        { error: 'ID da revenda é obrigatório.' },
        { status: 400 }
      );
    }

    const updates: Record<string, unknown> = {};
    if (
      body?.status === 'active' ||
      body?.status === 'suspended' ||
      body?.status === 'trial'
    ) {
      updates.status = body.status;
    }
    if (typeof body?.name === 'string' && body.name.trim()) {
      updates.name = body.name.trim();
    }
    if (body && 'slug' in body) {
      const normalizedSlug =
        typeof body.slug === 'string'
          ? body.slug
              .trim()
              .toLowerCase()
              .replace(/[^a-z0-9_-]/g, '-')
              .replace(/^-+|-+$/g, '')
          : '';
      if (!normalizedSlug) {
        return NextResponse.json({ error: 'Slug inválido.' }, { status: 400 });
      }
      updates.slug = normalizedSlug;
    }
    if (typeof body?.contactEmail === 'string' && body.contactEmail.trim()) {
      updates.contact_email = body.contactEmail.trim().toLowerCase();
    }
    if (body && 'document' in body) {
      updates.document =
        typeof body.document === 'string'
          ? body.document.trim() || null
          : null;
    }
    if (body && 'planId' in body) {
      updates.plan_id =
        typeof body.planId === 'string' && body.planId.trim()
          ? body.planId.trim()
          : null;
    }
    if (
      body &&
      'subscriptionStatus' in body &&
      body.subscriptionStatus !== undefined &&
      body.subscriptionStatus !== null &&
      body.subscriptionStatus !== ''
    ) {
      if (
        typeof body.subscriptionStatus !== 'string' ||
        !['active', 'trial', 'past_due', 'suspended', 'canceled'].includes(
          body.subscriptionStatus
        )
      ) {
        return NextResponse.json(
          { error: 'Status da assinatura inválido.' },
          { status: 400 }
        );
      }
      updates.subscription_status = body.subscriptionStatus;
    }
    if (body && 'subscriptionEndsAt' in body) {
      if (
        body.subscriptionEndsAt === null ||
        (typeof body.subscriptionEndsAt === 'string' &&
          !body.subscriptionEndsAt.trim())
      ) {
        updates.subscription_ends_at = null;
      } else if (typeof body.subscriptionEndsAt === 'string') {
        const trimmed = body.subscriptionEndsAt.trim();
        const parsed = /^\d{4}-\d{2}-\d{2}$/.test(trimmed)
          ? new Date(`${trimmed}T12:00:00.000Z`)
          : new Date(trimmed);
        if (Number.isNaN(parsed.getTime())) {
          return NextResponse.json(
            { error: 'A data de vencimento é inválida.' },
            { status: 400 }
          );
        }
        updates.subscription_ends_at = parsed.toISOString();
      } else {
        return NextResponse.json(
          { error: 'A data de vencimento é inválida.' },
          { status: 400 }
        );
      }
    }
    if (body && 'notes' in body) {
      updates.notes =
        typeof body.notes === 'string' ? body.notes.trim() || null : null;
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json(
        { error: 'Nenhum campo para atualizar informado.' },
        { status: 400 }
      );
    }

    const db = resellerAdminClient();

    const { data: updated, error: updErr } = await db
      .from('resellers')
      .update(updates)
      .eq('id', resellerId)
      .select(
        'id, name, slug, document, contact_email, status, created_at, plan_id, subscription_status, subscription_ends_at, notes'
      )
      .single();

    if (updErr || !updated) {
      const duplicateSlug =
        (updErr as { code?: string } | null)?.code === '23505' ||
        /duplicate|unique/i.test(updErr?.message ?? '');
      return NextResponse.json(
        {
          error: duplicateSlug
            ? 'Já existe outra revenda usando este slug.'
            : (updErr?.message ?? 'Erro ao atualizar revenda.'),
        },
        { status: duplicateSlug ? 409 : 400 }
      );
    }

    try {
      await db.from('audit_log').insert({
        actor_id: ctx.userId,
        actor_role: 'mega_admin',
        action: 'platform.reseller_updated',
        target_id: resellerId,
        target_type: 'reseller',
        details: updates,
      });
    } catch (auditErr) {
      console.warn('[platform/resellers] audit update warning:', auditErr);
    }

    return NextResponse.json({
      success: true,
      reseller: updated,
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}
