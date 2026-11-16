import { timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/flows/admin-client';
import { resolveFallbackPolicy } from '@/lib/flows/fallback';
import { getHostedTenantAdminClients } from '@/lib/tenancy/request-admin';
import { runWithTenantDb } from '@/lib/tenancy/runtime';

type FlowRun = {
  id: string;
  last_advanced_at: string;
  flows: { fallback_policy: unknown } | { fallback_policy: unknown }[] | null;
};

export async function GET(request: Request) {
  const expected = process.env.AUTOMATION_CRON_SECRET;
  if (!expected)
    return NextResponse.json({ error: 'cron not configured' }, { status: 503 });
  const supplied = Buffer.from(request.headers.get('x-cron-secret') ?? '');
  const expectedBuffer = Buffer.from(expected);
  if (
    supplied.length !== expectedBuffer.length ||
    !timingSafeEqual(supplied, expectedBuffer)
  ) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const now = new Date();
  const tenants = await getHostedTenantAdminClients();
  const results = await Promise.allSettled(
    tenants.map(({ resellerId, db }) =>
      runWithTenantDb(db, async () => {
        const admin = supabaseAdmin();
        const { data: runs, error } = await admin
          .from('flow_runs')
          .select('id, last_advanced_at, flows ( fallback_policy )')
          .eq('status', 'active');
        if (error) throw new Error(error.message);

        let swept = 0;
        for (const run of (runs ?? []) as FlowRun[]) {
          const flow = Array.isArray(run.flows) ? run.flows[0] : run.flows;
          const policy = resolveFallbackPolicy(flow?.fallback_policy ?? null);
          const ageHours =
            (now.getTime() - new Date(run.last_advanced_at).getTime()) /
            (1000 * 60 * 60);
          if (ageHours < policy.on_timeout_hours) continue;

          const { data: updated } = await admin
            .from('flow_runs')
            .update({
              status: 'timed_out',
              ended_at: now.toISOString(),
              end_reason: 'stale_sweep',
            })
            .eq('id', run.id)
            .eq('status', 'active')
            .select('id');

          if (Array.isArray(updated) && updated.length > 0) {
            await admin.from('flow_run_events').insert({
              flow_run_id: run.id,
              event_type: 'timeout',
              payload: {
                age_hours: Math.round(ageHours * 10) / 10,
                policy_hours: policy.on_timeout_hours,
              },
            });
            swept += 1;
          }
        }
        return { resellerId, swept };
      })
    )
  );

  return NextResponse.json({
    tenants: results.map((result) =>
      result.status === 'fulfilled'
        ? result.value
        : {
            error:
              result.reason instanceof Error
                ? result.reason.message
                : 'tenant failed',
          }
    ),
  });
}
