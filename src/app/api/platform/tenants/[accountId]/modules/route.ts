import { NextResponse } from 'next/server';
import { requirePlatformRole } from '@/lib/saas/platform-access';
import { toErrorResponse } from '@/lib/auth/account';
import { resellerAdminClient } from '@/lib/resellers/admin-client';
import { setAccountModuleEnabled } from '@/lib/saas/modules';

export const runtime = 'nodejs';

export async function PATCH(request: Request, { params }: { params: Promise<{ accountId: string }> }) {
  try {
    const ctx = await requirePlatformRole('mega_admin');
    const { accountId } = await params;
    const body = (await request.json().catch(() => null)) as { enabled?: unknown; reason?: unknown } | null;
    if (typeof body?.enabled !== 'boolean') {
      return NextResponse.json({ error: 'Informe enabled como booleano.' }, { status: 400 });
    }
    const admin = resellerAdminClient();
    const { data: account } = await admin.from('accounts').select('id').eq('id', accountId).maybeSingle();
    if (!account) return NextResponse.json({ error: 'Conta não encontrada.' }, { status: 404 });
    const modules = await setAccountModuleEnabled(admin, accountId, 'medical_clinic_commercial', body.enabled, 'admin');
    await admin.from('audit_log').insert({
      account_id: accountId, actor_id: ctx.userId, actor_role: 'mega_admin',
      action: 'module.medical_clinic_commercial.toggle', target_id: accountId, target_type: 'account',
      details: { enabled: body.enabled, reason: typeof body.reason === 'string' ? body.reason.trim() : null, source: 'mega_admin' },
    });
    return NextResponse.json({ ok: true, enabled: modules.find((m) => m.code === 'medical_clinic_commercial')?.effectiveEnabled === true });
  } catch (err) { return toErrorResponse(err); }
}
