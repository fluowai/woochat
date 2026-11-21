import { NextResponse } from 'next/server';
import { requirePlatformRole } from '@/lib/saas/platform-access';
import { toErrorResponse } from '@/lib/auth/account';
import { resellerAdminClient } from '@/lib/resellers/admin-client';

export const runtime = 'nodejs';

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requirePlatformRole('mega_admin');
    const { id: planId } = await context.params;
    const body = (await request.json().catch(() => null)) as {
      moduleId?: unknown;
      enabled?: unknown;
    } | null;
    const moduleId = typeof body?.moduleId === 'string' ? body.moduleId : '';
    if (!planId || !moduleId || typeof body?.enabled !== 'boolean') {
      return NextResponse.json(
        { error: 'Plano, módulo e status são obrigatórios.' },
        { status: 400 }
      );
    }

    const admin = resellerAdminClient();
    const { data: module, error: moduleError } = await admin
      .from('modules')
      .select('id, is_core')
      .eq('id', moduleId)
      .maybeSingle();
    if (moduleError)
      return NextResponse.json({ error: moduleError.message }, { status: 400 });
    if (!module)
      return NextResponse.json(
        { error: 'Módulo não encontrado.' },
        { status: 404 }
      );
    if (module.is_core && body.enabled === false) {
      return NextResponse.json(
        { error: 'Módulos essenciais não podem ser desativados.' },
        { status: 400 }
      );
    }

    const { error } = await admin
      .from('plan_modules')
      .upsert(
        {
          plan_id: planId,
          module_id: moduleId,
          enabled: body.enabled,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'plan_id,module_id' }
      );
    if (error)
      return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return toErrorResponse(err);
  }
}
