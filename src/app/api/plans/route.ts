import { NextResponse } from 'next/server';
import { requirePlatformRole } from '@/lib/saas/platform-access';
import { requireResellerRole } from '@/lib/resellers/server';
import { resellerAdminClient } from '@/lib/resellers/admin-client';
import { toErrorResponse } from '@/lib/auth/account';

async function authorize(role: 'read' | 'write') {
  try {
    await requirePlatformRole('mega_admin');
    return;
  } catch {
    await requireResellerRole(role === 'write' ? 'super_admin' : 'support');
  }
}

export async function GET() {
  try {
    await authorize('read');
    const { data, error } = await resellerAdminClient()
      .from('plans')
      .select('id, code, name, description, is_active, plan_limits(*)')
      .order('created_at', { ascending: true });
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ plans: data ?? [] });
  } catch (err) {
    return toErrorResponse(err);
  }
}
