import { NextResponse } from 'next/server';
import { getCurrentAccount, toErrorResponse } from '@/lib/auth/account';
import { checkAccountQuota } from '@/lib/platform/plan-quotas';

export async function GET() {
  try {
    const ctx = await getCurrentAccount();

    const [leadsQuota, queriesQuota, cadencesQuota, emailsQuota] = await Promise.all([
      checkAccountQuota(ctx.accountId, 'prospecting_leads', 0),
      checkAccountQuota(ctx.accountId, 'prospecting_queries', 0),
      checkAccountQuota(ctx.accountId, 'cadences', 0),
      checkAccountQuota(ctx.accountId, 'daily_emails', 0),
    ]);

    return NextResponse.json({
      quotas: {
        prospectingLeads: leadsQuota,
        prospectingQueries: queriesQuota,
        cadences: cadencesQuota,
        dailyEmails: emailsQuota,
      },
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}
