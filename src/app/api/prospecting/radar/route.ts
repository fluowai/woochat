import { NextResponse } from 'next/server';
import { getCurrentAccount, toErrorResponse } from '@/lib/auth/account';
import {
  searchRadarCompanies,
  type RadarSearchParams,
} from '@/lib/prospecting/radar-service';
import { requireModule } from '@/lib/saas/modules';
import { checkAccountQuota } from '@/lib/platform/plan-quotas';

export async function POST(request: Request) {
  try {
    const ctx = await getCurrentAccount();
    await requireModule(ctx.supabase, ctx.accountId, 'radar_cnpj');
    const [queryQuota, leadQuota] = await Promise.all([
      checkAccountQuota(ctx.accountId, 'prospecting_queries', 1),
      checkAccountQuota(ctx.accountId, 'prospecting_leads', 0),
    ]);
    if (!queryQuota.allowed) return NextResponse.json({ error: 'Limite de consultas de prospecção atingido.', quota: queryQuota }, { status: 429 });
    if (!leadQuota.allowed) return NextResponse.json({ error: 'Limite de leads qualificados atingido.', quota: leadQuota }, { status: 429 });
    const body = (await request
      .json()
      .catch(() => null)) as RadarSearchParams | null;

    if (!body || typeof body !== 'object') {
      return NextResponse.json(
        { error: 'Payload JSON inválido.' },
        { status: 400 }
      );
    }

    const result = await searchRadarCompanies({
      cnae: body.cnae,
      cnaes: body.cnaes,
      uf: body.uf,
      city: body.city,
      days: typeof body.days === 'number' ? body.days : 90,
      minCapital:
        typeof body.minCapital === 'number' ? body.minCapital : undefined,
      maxCapital:
        typeof body.maxCapital === 'number' ? body.maxCapital : undefined,
      onlyDecisionMaker: Boolean(body.onlyDecisionMaker),
      onlyCellPhone: body.onlyCellPhone !== false, // default true
      excludeMei: body.excludeMei !== false, // default true
      limit: typeof body.limit === 'number' ? Math.min(body.limit, leadQuota.remaining, 100) : Math.min(25, leadQuota.remaining),
    });
    await ctx.supabase.from('prospecting_searches').insert({ account_id: ctx.accountId, provider_internal: result.providerUsed, result_count: result.leads.length });

    return NextResponse.json({ ...result, providerUsed: 'WooChat Leads' });
  } catch (err) {
    return toErrorResponse(err);
  }
}
