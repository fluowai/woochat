import { NextResponse } from 'next/server';
import { requireResellerRole } from '@/lib/resellers/server';
import { listResellerCompanies } from '@/lib/resellers/resellers';
import { toErrorResponse } from '@/lib/auth/account';

export const runtime = 'nodejs';

export async function GET() {
  try {
    const { ctx, reseller, membership } = await requireResellerRole('support');
    const companies = await listResellerCompanies(ctx.supabase, reseller.id);
    return NextResponse.json({
      reseller,
      membership,
      companies,
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}

