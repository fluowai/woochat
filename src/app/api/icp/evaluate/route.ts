import { NextResponse } from 'next/server';
import { getCurrentAccount, toErrorResponse } from '@/lib/auth/account';
import { evaluateLeadWithIcp, IcpDefinition, LeadToEvaluate } from '@/lib/icp/scoring-engine';

function normalizeIcpWeights(raw: Record<string, unknown> | null | undefined) {
  const w = raw || {};
  const cnae = Number(w.cnae ?? 30);
  const sizeAndCapital = Number(w.sizeAndCapital ?? w.size_and_capital ?? 25);
  const location = Number(w.location ?? 15);
  const aiSemantic = Number(w.aiSemantic ?? w.ai_semantic ?? 30);
  return {
    cnae: Number.isFinite(cnae) ? cnae : 30,
    sizeAndCapital: Number.isFinite(sizeAndCapital) ? sizeAndCapital : 25,
    location: Number.isFinite(location) ? location : 15,
    aiSemantic: Number.isFinite(aiSemantic) ? aiSemantic : 30,
  };
}

export async function POST(request: Request) {
  try {
    const ctx = await getCurrentAccount();
    const body = await request.json().catch(() => ({}));
    const { leadIds, icpId, limit = 50 } = body as {
      leadIds?: string[];
      icpId?: string;
      limit?: number;
    };

    // 1. Fetch ICP definition
    let icp: IcpDefinition | undefined;
    if (icpId) {
      const { data } = await ctx.supabase
        .from('icp_definitions')
        .select('*')
        .eq('id', icpId)
        .eq('account_id', ctx.accountId)
        .single();
      if (data) {
        icp = {
          id: data.id,
          accountId: data.account_id,
          name: data.name,
          targetCnaes: data.target_cnaes || [],
          excludedCnaes: data.excluded_cnaes || [],
          targetStates: data.target_states || [],
          targetCities: data.target_cities || [],
          targetCompanySizes: data.target_company_sizes || ['ME', 'EPP', 'DEMAIS'],
          minCapitalSocial: Number(data.min_capital_social || 0),
          positiveKeywords: data.positive_keywords || [],
          negativeKeywords: data.negative_keywords || [],
          weights: normalizeIcpWeights(data.weights as Record<string, unknown>),
        };
      }
    } else {
      const { data } = await ctx.supabase
        .from('icp_definitions')
        .select('*')
        .eq('account_id', ctx.accountId)
        .eq('is_active', true)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (data) {
        icp = {
          id: data.id,
          accountId: data.account_id,
          name: data.name,
          targetCnaes: data.target_cnaes || [],
          excludedCnaes: data.excluded_cnaes || [],
          targetStates: data.target_states || [],
          targetCities: data.target_cities || [],
          targetCompanySizes: data.target_company_sizes || ['ME', 'EPP', 'DEMAIS'],
          minCapitalSocial: Number(data.min_capital_social || 0),
          positiveKeywords: data.positive_keywords || [],
          negativeKeywords: data.negative_keywords || [],
          weights: normalizeIcpWeights(data.weights as Record<string, unknown>),
        };
      }
    }

    // 2. Fetch Leads (`companies.website` is the real column name in migration 072)
    let leadsQuery = ctx.supabase
      .from('prospecting_leads')
      .select('*, companies(id, razao_social, cnae_principal, porte, situacao_cadastral, capital_social, website)')
      .eq('account_id', ctx.accountId);

    if (leadIds && leadIds.length > 0) {
      leadsQuery = leadsQuery.in('id', leadIds);
    } else {
      leadsQuery = leadsQuery.is('score', null).limit(Math.min(limit, 50));
    }

    const { data: leads, error: leadsErr } = await leadsQuery;
    if (leadsErr) {
      return NextResponse.json({ error: leadsErr.message }, { status: 400 });
    }

    if (!leads || leads.length === 0) {
      return NextResponse.json({
        evaluated: 0,
        results: [],
        message: 'Nenhum lead elegível para qualificação encontrado.',
      });
    }

    // 3. Evaluate each lead
    const results = [];
    for (const lead of leads) {
      const company = lead.companies;
      const leadInput: LeadToEvaluate = {
        id: lead.id,
        name: lead.name || company?.razao_social || 'Lead sem nome',
        cnpj: lead.cnpj,
        cnae: company?.cnae_principal || lead.cnae_principal,
        porte: company?.porte,
        situacaoCadastral: company?.situacao_cadastral || lead.registration_status,
        capitalSocial: company?.capital_social ? Number(company.capital_social) : undefined,
        state: lead.state,
        city: lead.city,
        website: lead.website || company?.website,
      };

      const res = await evaluateLeadWithIcp(ctx.accountId, leadInput, icp);
      results.push(res);
    }

    return NextResponse.json({
      evaluated: results.length,
      icpUsed: icp ? { id: icp.id, name: icp.name } : 'Padrão Wootech',
      results,
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}
