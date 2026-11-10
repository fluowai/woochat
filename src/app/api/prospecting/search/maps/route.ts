import { NextResponse } from 'next/server';
import { getCurrentAccount, toErrorResponse } from '@/lib/auth/account';
import { searchPlacesForTenant } from '@/lib/prospecting/google-maps';

export async function POST(request: Request) {
  try {
    const ctx = await getCurrentAccount();
    const body = await request.json().catch(() => null);

    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Payload inválido.' }, { status: 400 });
    }

    const { query, city, state } = body as {
      query: string;
      city?: string;
      state?: string;
    };

    if (!query || !query.trim()) {
      return NextResponse.json({ error: 'Termo de busca obrigatório (ex: "Clínicas Odontológicas").' }, { status: 400 });
    }

    const result = await searchPlacesForTenant(ctx.accountId, {
      query: query.trim(),
      city: city?.trim(),
      state: state?.trim(),
    });

    return NextResponse.json(result);
  } catch (err) {
    return toErrorResponse(err);
  }
}
