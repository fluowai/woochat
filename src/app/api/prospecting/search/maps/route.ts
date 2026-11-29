import { NextResponse } from 'next/server';
import { getCurrentAccount, toErrorResponse } from '@/lib/auth/account';
import { ProspectingError } from '@/lib/prospecting/errors';
import {
  searchPlacesForTenant,
  type MapsSearchProvider,
} from '@/lib/prospecting/google-maps';

const ALLOWED_PROVIDERS: MapsSearchProvider[] = [
  'auto',
  'garimpo_rastro',
  'gosom',
  'scraper_kit',
  'serper',
  'openstreetmap',
  'google_places',
];

export async function POST(request: Request) {
  try {
    const ctx = await getCurrentAccount();
    const body = await request.json().catch(() => null);

    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Payload inválido.' }, { status: 400 });
    }

    const { query, city, state, provider } = body as {
      query: string;
      city?: string;
      state?: string;
      provider?: string;
    };

    if (!query || !query.trim()) {
      return NextResponse.json(
        { error: 'Termo de busca obrigatório (ex: "Clínicas Odontológicas").' },
        { status: 400 }
      );
    }

    const safeProvider =
      provider && ALLOWED_PROVIDERS.includes(provider as MapsSearchProvider)
        ? (provider as MapsSearchProvider)
        : undefined;

    const result = await searchPlacesForTenant(ctx.accountId, {
      query: query.trim(),
      city: city?.trim(),
      state: state?.trim(),
      provider: safeProvider,
    });

    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof ProspectingError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return toErrorResponse(err);
  }
}
