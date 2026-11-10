import { NextResponse } from 'next/server';
import { getCurrentAccount, requireRole, toErrorResponse } from '@/lib/auth/account';

export async function GET() {
  try {
    const ctx = await getCurrentAccount();
    const { data, error } = await ctx.supabase
      .from('icp_definitions')
      .select('*')
      .eq('account_id', ctx.accountId)
      .order('created_at', { ascending: false });

    if (error) throw error;
    return NextResponse.json({ definitions: data || [] });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireRole('admin');
    const body = await request.json().catch(() => null);

    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Payload inválido.' }, { status: 400 });
    }

    const {
      id,
      name,
      description,
      targetCnaes,
      excludedCnaes,
      targetStates,
      targetCities,
      targetCompanySizes,
      minCapitalSocial,
      positiveKeywords,
      negativeKeywords,
      weights,
    } = body as Record<string, unknown>;

    if (!name || typeof name !== 'string') {
      return NextResponse.json({ error: 'Nome do ICP é obrigatório.' }, { status: 400 });
    }

    const row = {
      account_id: ctx.accountId,
      name,
      description: description ? String(description) : null,
      target_cnaes: Array.isArray(targetCnaes) ? targetCnaes : [],
      excluded_cnaes: Array.isArray(excludedCnaes) ? excludedCnaes : [],
      target_states: Array.isArray(targetStates) ? targetStates : [],
      target_cities: Array.isArray(targetCities) ? targetCities : [],
      target_company_sizes: Array.isArray(targetCompanySizes) ? targetCompanySizes : ['ME', 'EPP', 'DEMAIS'],
      min_capital_social: Number(minCapitalSocial || 0),
      positive_keywords: Array.isArray(positiveKeywords) ? positiveKeywords : [],
      negative_keywords: Array.isArray(negativeKeywords) ? negativeKeywords : [],
      weights: (weights as Record<string, number>) || {
        cnae: 30,
        size_and_capital: 25,
        location: 15,
        ai_semantic: 30,
      },
    };

    let query = ctx.supabase.from('icp_definitions');

    if (id) {
      const { data, error } = await query
        .update(row)
        .eq('id', id)
        .eq('account_id', ctx.accountId)
        .select()
        .single();
      if (error) throw error;
      return NextResponse.json({ definition: data });
    } else {
      const { data, error } = await query.insert(row).select().single();
      if (error) throw error;
      return NextResponse.json({ definition: data });
    }
  } catch (err) {
    return toErrorResponse(err);
  }
}
