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
    const rows = data || [];
    return NextResponse.json({ definitions: rows, icps: rows });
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

    const payload = body as Record<string, unknown>;
    const id = payload.id;
    const name = payload.name;
    const description = payload.description;
    const isActive = payload.isActive ?? payload.is_active;
    const targetCnaes = payload.targetCnaes ?? payload.target_cnaes;
    const excludedCnaes = payload.excludedCnaes ?? payload.excluded_cnaes;
    const targetStates = payload.targetStates ?? payload.target_states;
    const targetCities = payload.targetCities ?? payload.target_cities;
    const targetCompanySizes = payload.targetCompanySizes ?? payload.target_company_sizes;
    const minCapitalSocial = payload.minCapitalSocial ?? payload.min_capital_social;
    const positiveKeywords = payload.positiveKeywords ?? payload.positive_keywords;
    const negativeKeywords = payload.negativeKeywords ?? payload.negative_keywords;
    const aiEvaluationPrompt = payload.aiEvaluationPrompt ?? payload.ai_evaluation_prompt;
    const weights = payload.weights;

    if (!name || typeof name !== 'string' || !name.trim()) {
      return NextResponse.json({ error: 'Nome do ICP é obrigatório.' }, { status: 400 });
    }

    const row = {
      account_id: ctx.accountId,
      name: name.trim(),
      description: description ? String(description) : null,
      is_active: typeof isActive === 'boolean' ? isActive : true,
      target_cnaes: Array.isArray(targetCnaes) ? targetCnaes : [],
      excluded_cnaes: Array.isArray(excludedCnaes) ? excludedCnaes : [],
      target_states: Array.isArray(targetStates) ? targetStates : [],
      target_cities: Array.isArray(targetCities) ? targetCities : [],
      target_company_sizes: Array.isArray(targetCompanySizes) ? targetCompanySizes : ['ME', 'EPP', 'DEMAIS'],
      min_capital_social: Number(minCapitalSocial || 0),
      positive_keywords: Array.isArray(positiveKeywords) ? positiveKeywords : [],
      negative_keywords: Array.isArray(negativeKeywords) ? negativeKeywords : [],
      ai_evaluation_prompt: aiEvaluationPrompt ? String(aiEvaluationPrompt) : null,
      weights: (weights as Record<string, number>) || {
        cnae: 30,
        size_and_capital: 25,
        location: 15,
        ai_semantic: 30,
      },
    };

    const query = ctx.supabase.from('icp_definitions');

    if (id && typeof id === 'string') {
      const { data, error } = await query
        .update(row)
        .eq('id', id)
        .eq('account_id', ctx.accountId)
        .select()
        .single();
      if (error) throw error;
      return NextResponse.json({ definition: data, icp: data });
    } else {
      const { data, error } = await query.insert(row).select().single();
      if (error) throw error;
      return NextResponse.json({ definition: data, icp: data });
    }
  } catch (err) {
    return toErrorResponse(err);
  }
}
