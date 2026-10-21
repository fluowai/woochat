import { NextResponse } from 'next/server';

import { toErrorResponse } from '@/lib/auth/account';
import { requirePlatformRole } from '@/lib/saas/platform-access';

export const runtime = 'nodejs';

const STACK_COLUMNS =
  'installation_id, reseller_id, mode, app_version, host, last_seen, status';

export async function GET() {
  try {
    const ctx = await requirePlatformRole('support');

    const { data, error } = await ctx.supabase
      .from('stacks')
      .select(STACK_COLUMNS)
      .order('last_seen', { ascending: false });

    if (error) {
      console.error('[platform/stacks] list error:', error);
      return NextResponse.json(
        { error: 'Falha ao carregar as stacks.' },
        { status: 500 },
      );
    }

    return NextResponse.json({ stacks: data ?? [] });
  } catch (err) {
    return toErrorResponse(err);
  }
}
