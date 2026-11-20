import { NextResponse } from 'next/server';
import { getCurrentAccount, requireRole, toErrorResponse } from '@/lib/auth/account';
import { buildGoogleReviewUrl } from '@/lib/google-business/haversine';

export async function GET() {
  try {
    const { supabase, accountId } = await getCurrentAccount();
    const { data, error } = await supabase
      .from('google_business_configs')
      .select('*')
      .eq('account_id', accountId)
      .maybeSingle();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ config: data });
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

    const businessName = body.business_name ? String(body.business_name).trim() : null;
    const mainPlaceId = body.main_place_id ? String(body.main_place_id).trim() : null;
    let reviewLink = body.review_link ? String(body.review_link).trim() : null;
    const autoReviewRequest = Boolean(body.auto_review_request);
    const minSatisfactionScore = typeof body.min_satisfaction_score === 'number' ? body.min_satisfaction_score : 4;

    // Se o usuário informou o Place ID e não informou o reviewLink, geramos o link oficial automaticamente
    if (mainPlaceId && !reviewLink) {
      reviewLink = buildGoogleReviewUrl(mainPlaceId);
    }

    const { data, error } = await supabase
      .from('google_business_configs')
      .upsert(
        {
          account_id: accountId,
          business_name: businessName,
          main_place_id: mainPlaceId,
          review_link: reviewLink,
          auto_review_request: autoReviewRequest,
          min_satisfaction_score: minSatisfactionScore,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'account_id' }
      )
      .select('*')
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ config: data });
  } catch (err) {
    return toErrorResponse(err);
  }
}
