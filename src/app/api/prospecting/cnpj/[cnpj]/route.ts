import { NextResponse } from 'next/server';
import { getCurrentAccount, toErrorResponse } from '@/lib/auth/account';
import { getOrEnrichCompany, cleanCnpj } from '@/lib/prospecting/cnpj-service';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ cnpj: string }> }
) {
  try {
    const ctx = await getCurrentAccount();
    const { cnpj } = await params;
    const clean = cleanCnpj(cnpj);

    if (clean.length !== 14) {
      return NextResponse.json({ error: 'CNPJ inválido (deve conter 14 dígitos).' }, { status: 400 });
    }

    const { searchParams } = new URL(request.url);
    const forceRefresh = searchParams.get('refresh') === 'true';

    const company = await getOrEnrichCompany(ctx.accountId, clean, { forceRefresh });
    return NextResponse.json({ company });
  } catch (err) {
    return toErrorResponse(err);
  }
}
