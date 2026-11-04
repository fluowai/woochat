// ============================================================
// /api/platform/resellers
//
// GET   — List all reseller partner organizations across the platform
// POST  — Register a new reseller partner and assign super admin
// PATCH — Update reseller status (active, suspended, trial) or metadata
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
      .select('*, reseller_members(*), accounts(id)')
      .order('created_at', { ascending: false });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    type ResellerWithRelations = {
      id: string;
      name: string;
      slug: string;
      document?: string | null;
      contact_email: string;
      status: string;
      created_at: string;
      reseller_members?: Array<{ id: string; user_id: string; role: string }>;
      accounts?: Array<{ id: string }>;
    };

    const formatted = ((resellers ?? []) as unknown as ResellerWithRelations[]).map((r) => ({
      id: r.id,
      name: r.name,
      slug: r.slug,
      document: r.document,
      contactEmail: r.contact_email,
      status: r.status,
      createdAt: r.created_at,
      membersCount: r.reseller_members?.length ?? 0,
      companiesCount: r.accounts?.length ?? 0,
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
    } | null;

    const name = typeof body?.name === 'string' ? body.name.trim() : '';
    const rawSlug = typeof body?.slug === 'string' ? body.slug.trim().toLowerCase() : '';
    const slug = rawSlug.replace(/[^a-z0-9_-]/g, '-');
    const contactEmail =
      typeof body?.contactEmail === 'string' ? body.contactEmail.trim().toLowerCase() : '';
    const document = typeof body?.document === 'string' ? body.document.trim() : null;
    const status =
      body?.status === 'suspended' || body?.status === 'trial' ? body.status : 'active';
    const superAdminEmail =
      typeof body?.superAdminEmail === 'string' ? body.superAdminEmail.trim().toLowerCase() : '';

    if (!name || !slug || !contactEmail) {
      return NextResponse.json(
        { error: 'Nome, slug e e-mail de contato são obrigatórios.' },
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

    // 2. If superAdminEmail is provided, link user if already exists in profiles
    let memberLinked = false;
    if (superAdminEmail) {
      const { data: profile } = await db
        .from('profiles')
        .select('user_id')
        .eq('email', superAdminEmail)
        .maybeSingle();

      if (profile?.user_id) {
        await db.from('reseller_members').upsert(
          {
            reseller_id: newReseller.id,
            user_id: profile.user_id,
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
        meta: {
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
      },
    });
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
      contactEmail?: unknown;
    } | null;

    const resellerId = typeof body?.resellerId === 'string' ? body.resellerId.trim() : '';
    if (!resellerId) {
      return NextResponse.json(
        { error: 'ID da revenda é obrigatório.' },
        { status: 400 }
      );
    }

    const updates: Record<string, unknown> = {};
    if (body?.status === 'active' || body?.status === 'suspended' || body?.status === 'trial') {
      updates.status = body.status;
    }
    if (typeof body?.name === 'string' && body.name.trim()) {
      updates.name = body.name.trim();
    }
    if (typeof body?.contactEmail === 'string' && body.contactEmail.trim()) {
      updates.contact_email = body.contactEmail.trim().toLowerCase();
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
      .select('id, name, slug, contact_email, status, created_at')
      .single();

    if (updErr || !updated) {
      return NextResponse.json(
        { error: updErr?.message ?? 'Erro ao atualizar revenda.' },
        { status: 400 }
      );
    }

    try {
      await db.from('audit_log').insert({
        actor_id: ctx.userId,
        actor_role: 'mega_admin',
        action: 'platform.reseller_updated',
        target_id: resellerId,
        target_type: 'reseller',
        meta: updates,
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
