import { NextResponse } from 'next/server';
import { getCurrentAccount, toErrorResponse } from '@/lib/auth/account';
import {
  searchRadarCompanies,
  type RadarSearchParams,
} from '@/lib/prospecting/radar-service';
import { requireModule } from '@/lib/saas/modules';

export async function POST(request: Request) {
  try {
    const ctx = await getCurrentAccount();
    await requireModule(ctx.supabase, ctx.accountId, 'radar_cnpj');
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
      limit: typeof body.limit === 'number' ? Math.min(body.limit, 100) : 25,
    });

    return NextResponse.json(result);
  } catch (err) {
    return toErrorResponse(err);
  }
}
