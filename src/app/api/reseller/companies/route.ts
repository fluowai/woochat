// ============================================================
// /api/reseller/companies
//
// GET  — List client companies belonging to the caller's reseller
// POST — Provision a new client company bound to the reseller
// ============================================================

import { NextResponse } from 'next/server';
import { requireResellerRole } from '@/lib/resellers/server';
import { listResellerCompanies } from '@/lib/resellers/resellers';
import { toErrorResponse } from '@/lib/auth/account';
import { enforceProvisioning } from '@/lib/saas/enforce';
import { applyNicheModules } from '@/lib/saas/modules';
import { isSegmentId } from '@/lib/segments';
import { seedSegmentResources } from '@/lib/segments/seeding';
import { resellerAdminClient } from '@/lib/resellers/admin-client';
import { generateInviteToken, inviteExpiresAt } from '@/lib/auth/invitations';

export async function GET() {
  try {
    const { ctx, reseller } = await requireResellerRole('support');
    const companies = await listResellerCompanies(ctx.supabase, reseller.id);
    return NextResponse.json({ companies });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function POST(request: Request) {
  try {
    const { ctx, reseller } = await requireResellerRole('super_admin');

    const body = (await request.json().catch(() => null)) as {
      name?: unknown;
      segment?: unknown;
      adminEmail?: unknown;
      adminName?: unknown;
    } | null;

    const name = typeof body?.name === 'string' ? body.name.trim() : '';
    if (!name) {
      return NextResponse.json(
        { error: 'O nome da empresa é obrigatório.' },
        { status: 400 }
      );
    }

    const rawSegment =
      typeof body?.segment === 'string' ? body.segment.trim().toLowerCase() : 'generico';
    const segment = isSegmentId(rawSegment) ? rawSegment : 'generico';
    const adminEmail =
      typeof body?.adminEmail === 'string'
        ? body.adminEmail.trim().toLowerCase()
        : '';
    const adminName =
      typeof body?.adminName === 'string' ? body.adminName.trim() : '';

    // Enforce limits and license for this reseller organization
    await enforceProvisioning(reseller.id);

    const adminDb = resellerAdminClient();

    // 1. Create company account strictly bound to the reseller's id
    const { data: newAccount, error: accErr } = await adminDb
      .from('accounts')
      .insert({
        name,
        segment,
        reseller_id: reseller.id,
        onboarding_completed_at: new Date().toISOString(),
      })
      .select('id, name, segment, created_at')
      .single();

    if (accErr || !newAccount) {
      console.error('[reseller/companies] account insert error:', accErr);
      return NextResponse.json(
        { error: 'Não foi possível cadastrar a empresa cliente.' },
        { status: 400 }
      );
    }

    // 2. Automatically seed segment resources (funnel, stages, fields) + niche modules
    try {
      await seedSegmentResources(adminDb, {
        accountId: newAccount.id,
        userId: ctx.userId,
      });
    } catch (seedErr) {
      console.warn('[reseller/companies] seed resources warning:', seedErr);
    }

    try {
      await applyNicheModules(adminDb, newAccount.id, segment, { source: 'preset' });
    } catch (modErr) {
      console.warn('[reseller/companies] apply niche modules warning:', modErr);
    }

    // 3. Provision Company Admin invitation if email is provided
    let invitation = null;
    if (adminEmail) {
      const { token, hash } = generateInviteToken();
      const expiresAt = inviteExpiresAt(undefined);
      const { data: inv, error: invErr } = await adminDb
        .from('account_invitations')
        .insert({
          account_id: newAccount.id,
          token_hash: hash,
          role: 'admin',
          created_by_user_id: ctx.userId,
          label: adminName || adminEmail,
          expires_at: expiresAt.toISOString(),
        })
        .select('id, role, label, expires_at')
        .maybeSingle();

      if (!invErr && inv) {
        invitation = { ...inv, email: adminEmail, token };
      }
    }

    // 4. Audit trail with hierarchical actor role
    try {
      await adminDb.from('audit_log').insert({
        account_id: newAccount.id,
        actor_id: ctx.userId,
        actor_role: 'super_admin',
        action: 'reseller.company_created',
        target_id: newAccount.id,
        target_type: 'account',
        details: {
          company_name: name,
          segment,
          reseller_id: reseller.id,
          reseller_name: reseller.name,
          admin_email: adminEmail,
          admin_name: adminName,
        },
      });
    } catch (auditErr) {
      console.warn('[reseller/companies] audit logging warning:', auditErr);
    }

    return NextResponse.json({
      success: true,
      company: {
        id: newAccount.id,
        name: newAccount.name,
        segment: newAccount.segment ?? 'generico',
        createdAt: newAccount.created_at,
        subscriptionStatus: 'active',
      },
      invitation,
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}
