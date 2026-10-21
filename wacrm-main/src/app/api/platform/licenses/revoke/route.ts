import { NextResponse } from 'next/server';

import { toErrorResponse } from '@/lib/auth/account';
import { supabaseAdmin } from '@/lib/flows/admin-client';
import { recordAuditLog } from '@/lib/saas/audit';
import { requirePlatformRole } from '@/lib/saas/platform-access';

export const runtime = 'nodejs';

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const DEFAULT_REASON = 'revoked_by_platform';
const MAX_REASON_LEN = 200;

interface RevokeRequestBody {
  jti?: unknown;
  reason?: unknown;
}

export async function POST(request: Request) {
  try {
    const ctx = await requirePlatformRole('mega_admin');

    const body = (await request.json().catch(() => null)) as RevokeRequestBody | null;
    const jti = typeof body?.jti === 'string' ? body.jti.trim() : '';
    if (!UUID_PATTERN.test(jti)) {
      return NextResponse.json({ error: 'jti inválido.' }, { status: 400 });
    }

    const rawReason = typeof body?.reason === 'string' ? body.reason.trim() : '';
    const reason = rawReason
      ? rawReason.slice(0, MAX_REASON_LEN)
      : DEFAULT_REASON;

    const admin = supabaseAdmin();

    const { data: license, error: fetchError } = await admin
      .from('stack_licenses')
      .select('id, installation_id, status')
      .eq('jti', jti)
      .maybeSingle();

    if (fetchError) {
      console.error('[platform/licenses/revoke] lookup error:', fetchError);
      return NextResponse.json(
        { error: 'Falha ao localizar a licença.' },
        { status: 500 },
      );
    }
    if (!license) {
      return NextResponse.json({ error: 'Licença não encontrada.' }, { status: 404 });
    }

    const revokedAt = new Date().toISOString();

    const { error: revokeError } = await admin
      .from('stack_licenses')
      .update({
        status: 'revoked',
        revoked_at: revokedAt,
        revoked_reason: reason,
      })
      .eq('jti', jti);

    if (revokeError) {
      console.error('[platform/licenses/revoke] update error:', revokeError);
      return NextResponse.json(
        { error: 'Falha ao revogar a licença.' },
        { status: 500 },
      );
    }

    const { error: denialError } = await admin.from('license_denials').upsert(
      {
        jti,
        license_id: license.id,
        revoked_at: revokedAt,
        reason,
      },
      { onConflict: 'jti' },
    );

    if (denialError) {
      console.error('[platform/licenses/revoke] denial error:', denialError);
      return NextResponse.json(
        { error: 'Falha ao registrar a negação da licença.' },
        { status: 500 },
      );
    }

    const installationId = license.installation_id as string;
    const { error: stackError } = await admin
      .from('stacks')
      .update({ status: 'locked' })
      .eq('installation_id', installationId);

    if (stackError) {
      console.error('[platform/licenses/revoke] stack lock error:', stackError);
    }

    await recordAuditLog(admin, {
      actorId: ctx.userId,
      action: 'stack_license.revoked',
      targetType: 'stack_license',
      targetId: jti,
      details: {
        installation_id: installationId,
        reason,
        previous_status: license.status,
      },
    });

    return NextResponse.json({
      ok: true,
      jti,
      status: 'revoked',
      installation_id: installationId,
      stack_locked: !stackError,
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}
