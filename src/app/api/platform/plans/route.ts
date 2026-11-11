import { NextResponse } from 'next/server';
import { requirePlatformRole } from '@/lib/saas/platform-access';
import { toErrorResponse } from '@/lib/auth/account';
import { resellerAdminClient } from '@/lib/resellers/admin-client';

export const runtime = 'nodejs';

export async function GET() {
  try {
    await requirePlatformRole('mega_admin');
    const admin = resellerAdminClient();

    const { data, error } = await admin
      .from('plans')
      .select('id, code, name, description, is_active, plan_limits(*)')
      .eq('is_active', true)
      .order('created_at', { ascending: true });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    type RawLimit = {
      max_users?: number | null;
      max_channels?: number | null;
      max_automations?: number | null;
      max_contacts?: number | null;
      max_ai_tokens_monthly?: number | null;
    };

    type RawPlan = {
      id: string;
      code: string;
      name: string;
      description?: string | null;
      is_active: boolean;
      plan_limits?: RawLimit[] | RawLimit | null;
    };

    const plans = ((data ?? []) as unknown as RawPlan[]).map((p) => {
      const limits = Array.isArray(p.plan_limits) ? p.plan_limits[0] : p.plan_limits;
      return {
        id: p.id,
        code: p.code,
        name: p.name,
        description: p.description ?? '',
        isActive: p.is_active,
        limits: {
          maxUsers: Number(limits?.max_users ?? 5),
          maxChannels: Number(limits?.max_channels ?? 1),
          maxAutomations: Number(limits?.max_automations ?? 10),
          maxContacts: Number(limits?.max_contacts ?? 1000),
          maxAiTokensMonthly: Number(limits?.max_ai_tokens_monthly ?? 100000),
        },
      };
    });

    return NextResponse.json({ plans });
  } catch (err) {
    return toErrorResponse(err);
  }
}

