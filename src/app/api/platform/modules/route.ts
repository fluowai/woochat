import { NextResponse } from 'next/server';
import { requirePlatformRole } from '@/lib/saas/platform-access';
import { toErrorResponse } from '@/lib/auth/account';
import { resellerAdminClient } from '@/lib/resellers/admin-client';

export const runtime = 'nodejs';

export async function GET() {
  try {
    await requirePlatformRole('mega_admin');
    const admin = resellerAdminClient();
    const [
      { data: modules, error: modulesError },
      { data: plans, error: plansError },
    ] = await Promise.all([
      admin
        .from('modules')
        .select(
          'id, code, name, description, category, is_active, is_core, sort_order'
        )
        .eq('is_active', true)
        .order('sort_order'),
      admin
        .from('plans')
        .select('id, code, name, plan_modules(module_id, enabled)'),
    ]);

    if (modulesError || plansError) {
      return NextResponse.json(
        { error: modulesError?.message ?? plansError?.message },
        { status: 400 }
      );
    }

    return NextResponse.json({ modules: modules ?? [], plans: plans ?? [] });
  } catch (err) {
    return toErrorResponse(err);
  }
}
