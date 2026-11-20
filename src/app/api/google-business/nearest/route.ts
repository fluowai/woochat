import { NextResponse } from 'next/server';
import { getCurrentAccount, toErrorResponse } from '@/lib/auth/account';
import { findNearestLocation } from '@/lib/google-business/haversine';
import type { PlaceLocation } from '@/lib/google-business/types';

export async function POST(request: Request) {
  try {
    const { supabase, accountId } = await getCurrentAccount();
    const body = await request.json().catch(() => null);

    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Payload inválido.' }, { status: 400 });
    }

    const lat = typeof body.latitude === 'number' ? body.latitude : parseFloat(body.latitude);
    const lng = typeof body.longitude === 'number' ? body.longitude : parseFloat(body.longitude);
    const categoryId = body.category_id || null;

    if (isNaN(lat) || isNaN(lng)) {
      return NextResponse.json({ error: 'Coordenadas latitude e longitude são obrigatórias.' }, { status: 400 });
    }

    let query = supabase
      .from('place_locations')
      .select('*, category:place_categories(*)')
      .eq('account_id', accountId);

    if (categoryId) {
      query = query.eq('category_id', categoryId);
    }

    const { data: locations, error } = await query;

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    if (!locations || locations.length === 0) {
      return NextResponse.json({
        found: false,
        message: 'Nenhuma filial cadastrada nesta categoria ou conta.',
      });
    }

    const result = findNearestLocation<PlaceLocation>(lat, lng, locations as PlaceLocation[]);

    if (!result) {
      return NextResponse.json({ found: false });
    }

    return NextResponse.json({
      found: true,
      nearest: result.location,
      distanceKm: result.distanceKm,
      mapsUrl: result.location.google_maps_url,
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}
