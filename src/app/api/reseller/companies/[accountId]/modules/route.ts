import { NextResponse } from 'next/server';
import { requireResellerRole } from '@/lib/resellers/server';
import { toErrorResponse } from '@/lib/auth/account';
import { resellerAdminClient } from '@/lib/resellers/admin-client';
import { setAccountModuleEnabled } from '@/lib/saas/modules';

export const runtime = 'nodejs';

export async function PATCH(request: Request, { params }: { params: Promise<{ accountId: string }> }) {
  try {
    const { ctx, reseller } = await requireResellerRole('super_admin');
    const { accountId } = await params;
    const body = (await request.json().catch(() => null)) as { enabled?: unknown; reason?: unknown } | null;
    if (typeof body?.enabled !== 'boolean') return NextResponse.json({ error: 'Informe enabled como booleano.' }, { status: 400 });
    const admin = resellerAdminClient();
    const { data: account } = await admin.from('accounts').select('id, reseller_id').eq('id', accountId).maybeSingle();
    if (!account || account.reseller_id !== reseller.id) return NextResponse.json({ error: 'Conta não pertence a esta revenda.' }, { status: 403 });
    const modules = await setAccountModuleEnabled(admin, accountId, 'medical_clinic_commercial', body.enabled, 'admin');
    await admin.from('audit_log').insert({
      account_id: accountId, actor_id: ctx.userId, actor_role: 'super_admin',
      action: 'module.medical_clinic_commercial.toggle', target_id: accountId, target_type: 'account',
      details: { enabled: body.enabled, reason: typeof body.reason === 'string' ? body.reason.trim() : null, source: 'super_admin', reseller_id: reseller.id },
    });
    return NextResponse.json({ ok: true, enabled: modules.find((m) => m.code === 'medical_clinic_commercial')?.effectiveEnabled === true });
  } catch (err) { return toErrorResponse(err); }
}
