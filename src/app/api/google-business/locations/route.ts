import { NextResponse } from 'next/server';
import { getCurrentAccount, requireRole, toErrorResponse } from '@/lib/auth/account';
import { buildGoogleMapsPreviewUrl } from '@/lib/google-business/haversine';

export async function GET() {
  try {
    const { supabase, accountId } = await getCurrentAccount();
    const { data, error } = await supabase
      .from('place_locations')
      .select('*, category:place_categories(*)')
      .eq('account_id', accountId)
      .order('created_at', { ascending: false });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ locations: data ?? [] });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function POST(request: Request) {
  try {
    const { accountId, supabase } = await requireRole('admin');
    const body = await request.json().catch(() => null);

    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Payload inválido.' }, { status: 400 });
    }

    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const address = typeof body.address === 'string' ? body.address.trim() : null;
    const phone = typeof body.phone === 'string' ? body.phone.trim() : null;
    const categoryId = body.category_id || null;
    const googlePlaceId = typeof body.google_place_id === 'string' ? body.google_place_id.trim() : null;

    const lat = typeof body.latitude === 'number' ? body.latitude : parseFloat(body.latitude);
    const lng = typeof body.longitude === 'number' ? body.longitude : parseFloat(body.longitude);

    if (!name) {
      return NextResponse.json({ error: 'O nome da unidade/filial é obrigatório.' }, { status: 400 });
    }

    if (isNaN(lat) || lat < -90 || lat > 90) {
      return NextResponse.json({ error: 'Latitude inválida (deve estar entre -90 e 90).' }, { status: 400 });
    }

    if (isNaN(lng) || lng < -180 || lng > 180) {
      return NextResponse.json({ error: 'Longitude inválida (deve estar entre -180 e 180).' }, { status: 400 });
    }

    const mapsUrl = buildGoogleMapsPreviewUrl(lat, lng, name);

    const { data, error } = await supabase
      .from('place_locations')
      .insert({
        account_id: accountId,
        category_id: categoryId,
        name,
        address,
        phone,
        latitude: lat,
        longitude: lng,
        google_place_id: googlePlaceId,
        google_maps_url: mapsUrl,
      })
      .select('*, category:place_categories(*)')
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ location: data }, { status: 201 });
  } catch (err) {
    return toErrorResponse(err);
  }
}
