import { NextResponse } from 'next/server';
import { requireRole, toErrorResponse } from '@/lib/auth/account';
import { buildGoogleMapsPreviewUrl } from '@/lib/google-business/haversine';

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { accountId, supabase } = await requireRole('admin');
    const { id } = await params;
    const body = await request.json().catch(() => null);

    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Payload inválido.' }, { status: 400 });
    }

    const updates: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };

    if (body.name !== undefined) updates.name = String(body.name).trim();
    if (body.address !== undefined) updates.address = body.address ? String(body.address).trim() : null;
    if (body.phone !== undefined) updates.phone = body.phone ? String(body.phone).trim() : null;
    if (body.category_id !== undefined) updates.category_id = body.category_id || null;
    if (body.google_place_id !== undefined) updates.google_place_id = body.google_place_id ? String(body.google_place_id).trim() : null;

    if (body.latitude !== undefined) {
      const lat = typeof body.latitude === 'number' ? body.latitude : parseFloat(body.latitude);
      if (isNaN(lat) || lat < -90 || lat > 90) {
        return NextResponse.json({ error: 'Latitude inválida.' }, { status: 400 });
      }
      updates.latitude = lat;
    }

    if (body.longitude !== undefined) {
      const lng = typeof body.longitude === 'number' ? body.longitude : parseFloat(body.longitude);
      if (isNaN(lng) || lng < -180 || lng > 180) {
        return NextResponse.json({ error: 'Longitude inválida.' }, { status: 400 });
      }
      updates.longitude = lng;
    }

    if (updates.latitude !== undefined || updates.longitude !== undefined || updates.name !== undefined) {
      const lat = (updates.latitude as number) ?? body.latitude;
      const lng = (updates.longitude as number) ?? body.longitude;
      const name = (updates.name as string) ?? body.name;
      if (lat !== undefined && lng !== undefined) {
        updates.google_maps_url = buildGoogleMapsPreviewUrl(lat, lng, name);
      }
    }

    const { data, error } = await supabase
      .from('place_locations')
      .update(updates)
      .eq('id', id)
      .eq('account_id', accountId)
      .select('*, category:place_categories(*)')
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ location: data });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { accountId, supabase } = await requireRole('admin');
    const { id } = await params;

    const { error } = await supabase
      .from('place_locations')
      .delete()
      .eq('id', id)
      .eq('account_id', accountId);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return toErrorResponse(err);
  }
}
