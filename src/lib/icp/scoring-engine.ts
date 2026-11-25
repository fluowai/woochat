import { createClient } from '@supabase/supabase-js';
import { crawlWebsiteSummary } from '@/lib/prospecting/site-crawler';
import { getTenantIntegrationCredentials } from '@/lib/integrations/tenant-integrations';

export interface IcpDefinition {
  id: string;
  accountId: string;
  name: string;
  targetCnaes: string[];
  excludedCnaes: string[];
  targetStates: string[];
  targetCities: string[];
  targetCompanySizes: string[];
  minCapitalSocial: number;
  positiveKeywords: string[];
  negativeKeywords: string[];
  weights: {
    cnae: number;
    sizeAndCapital: number;
    location: number;
    aiSemantic: number;
  };
}

export interface LeadToEvaluate {
  id: string;
  name: string;
  cnpj?: string;
  cnae?: string;
  porte?: string;
  situacaoCadastral?: string;
  capitalSocial?: number;
  state?: string;
  city?: string;
  website?: string;
}

export interface QualificationResult {
  leadId: string;
  score: number;
  tier: 'A' | 'B' | 'C';
  status: 'qualified' | 'in_review' | 'disqualified';
  summary: string;
  verifiedFacts: string[];
  inferences: string[];
  breakdown: {
    cnaeScore: number;
    sizeScore: number;
    locationScore: number;
    semanticScore: number;
  };
}

function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('Supabase admin credentials missing.');
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}

export const DEFAULT_ICP_WEIGHTS = {
  cnae: 30,
  sizeAndCapital: 25,
  location: 15,
  aiSemantic: 30,
};

function resolveWeights(raw?: IcpDefinition['weights'] | Record<string, unknown>) {
  const w = (raw || {}) as Record<string, unknown>;
  const cnae = Number(w.cnae ?? DEFAULT_ICP_WEIGHTS.cnae);
  const sizeAndCapital = Number(w.sizeAndCapital ?? w.size_and_capital ?? DEFAULT_ICP_WEIGHTS.sizeAndCapital);
  const location = Number(w.location ?? DEFAULT_ICP_WEIGHTS.location);
  const aiSemantic = Number(w.aiSemantic ?? w.ai_semantic ?? DEFAULT_ICP_WEIGHTS.aiSemantic);
  return {
    cnae: Number.isFinite(cnae) ? cnae : DEFAULT_ICP_WEIGHTS.cnae,
    sizeAndCapital: Number.isFinite(sizeAndCapital) ? sizeAndCapital : DEFAULT_ICP_WEIGHTS.sizeAndCapital,
    location: Number.isFinite(location) ? location : DEFAULT_ICP_WEIGHTS.location,
    aiSemantic: Number.isFinite(aiSemantic) ? aiSemantic : DEFAULT_ICP_WEIGHTS.aiSemantic,
  };
}

/**
 * Evaluate lead against active ICP definition.
 */
export async function evaluateLeadWithIcp(
  accountId: string,
  lead: LeadToEvaluate,
  icp?: IcpDefinition,
  options?: { persist?: boolean }
): Promise<QualificationResult> {
  const weights = resolveWeights(icp?.weights);

  // 1. Hard Cut: Situacao Cadastral
  const situacao = (lead.situacaoCadastral || 'ATIVA').toUpperCase();
  if (['BAIXADA', 'INAPTA', 'SUSPENSA', 'NULA'].includes(situacao)) {
    return {
      leadId: lead.id,
      score: 0,
      tier: 'C',
      status: 'disqualified',
      summary: `Empresa desqualificada imediatamente devido à situação cadastral "${situacao}" na Receita Federal.`,
      verifiedFacts: [`Situação cadastral: ${situacao}`],
      inferences: [],
      breakdown: { cnaeScore: 0, sizeScore: 0, locationScore: 0, semanticScore: 0 },
    };
  }

  // 2. CNAE Evaluation (30 pts)
  let cnaeScore = 0;
  const cnaeClean = (lead.cnae || '').replace(/\D/g, '');
  if (icp?.excludedCnaes && icp.excludedCnaes.some((e) => cnaeClean.startsWith(e.replace(/\D/g, '')))) {
    return {
      leadId: lead.id,
      score: 0,
      tier: 'C',
      status: 'disqualified',
      summary: `Empresa com atividade econômica incompatível (CNAE excluído nas regras do ICP).`,
      verifiedFacts: [`CNAE fiscal: ${lead.cnae}`],
      inferences: [],
      breakdown: { cnaeScore: 0, sizeScore: 0, locationScore: 0, semanticScore: 0 },
    };
  }

  if (icp?.targetCnaes && icp.targetCnaes.length > 0) {
    const isTarget = icp.targetCnaes.some((t) => cnaeClean.startsWith(t.replace(/\D/g, '')));
    cnaeScore = isTarget ? weights.cnae : Math.round(weights.cnae * 0.3);
  } else {
    // If no specific CNAE filter, award default points
    cnaeScore = Math.round(weights.cnae * 0.8);
  }

  // 3. Size & Capital Social Evaluation (25 pts)
  let sizeScore = 0;
  const porte = (lead.porte || 'ME').toUpperCase();
  const capital = lead.capitalSocial || 0;
  const minCap = icp?.minCapitalSocial || 0;

  const sizeMatch = !icp?.targetCompanySizes?.length || icp.targetCompanySizes.includes(porte);
  const capitalMatch = capital >= minCap;

  if (sizeMatch && capitalMatch) {
    sizeScore = weights.sizeAndCapital;
  } else if (sizeMatch || capitalMatch) {
    sizeScore = Math.round(weights.sizeAndCapital * 0.6);
  } else {
    sizeScore = Math.round(weights.sizeAndCapital * 0.2);
  }

  // 4. Geographic Location Evaluation (15 pts)
  let locationScore = 0;
  const state = (lead.state || '').toUpperCase();
  const city = (lead.city || '').toLowerCase();

  const stateMatch = !icp?.targetStates?.length || icp.targetStates.includes(state);
  const cityMatch = !icp?.targetCities?.length || icp.targetCities.some((c) => city.includes(c.toLowerCase()));

  if (stateMatch && cityMatch) {
    locationScore = weights.location;
  } else if (stateMatch) {
    locationScore = Math.round(weights.location * 0.7);
  } else {
    locationScore = Math.round(weights.location * 0.3);
  }

  // 5. Semantic Website & Activity Evaluation (30 pts)
  let semanticScore = Math.round(weights.aiSemantic * 0.5); // Baseline 15 pts
  let aiSummary = `Empresa com CNAE e porte compatíveis com o ICP "${icp?.name || 'Padrão'}".`;
  const verifiedFacts: string[] = [
    `Porte: ${porte}`,
    `CNAE: ${lead.cnae || 'Geral'}`,
    `Localização: ${lead.city || 'Não especificada'} - ${lead.state || ''}`,
  ];
  const inferences: string[] = [];

  if (lead.website) {
    try {
      const crawl = await crawlWebsiteSummary(lead.website);
      if (crawl.isAccessible) {
        verifiedFacts.push(`Website acessível: ${crawl.url}`);
        if (crawl.title) verifiedFacts.push(`Título da página: "${crawl.title}"`);

        const textSample = (crawl.cleanTextSample + ' ' + (crawl.description || '')).toLowerCase();

        // Check positive keywords
        const posMatches = (icp?.positiveKeywords || []).filter((kw) => textSample.includes(kw.toLowerCase()));
        const negMatches = (icp?.negativeKeywords || []).filter((kw) => textSample.includes(kw.toLowerCase()));

        if (posMatches.length > 0) {
          semanticScore = Math.min(weights.aiSemantic, semanticScore + posMatches.length * 5);
          inferences.push(`Palavras-chave de alto fit encontradas no site: ${posMatches.join(', ')}.`);
        }

        if (negMatches.length > 0) {
          semanticScore = Math.max(0, semanticScore - negMatches.length * 8);
          inferences.push(`Termos de descarte ou baixo alinhamento detectados: ${negMatches.join(', ')}.`);
        }

        aiSummary = `Presença digital verificada (${crawl.title || 'Site institucional'}). Alinhamento semântico com a proposta de valor do ICP com ${posMatches.length} indicadores positivos detectados.`;
      } else {
        inferences.push(`Website ${lead.website} não pôde ser lido (HTTP ${crawl.error || 'timeout'}). Avaliação realizada com base nos dados cadastrais.`);
      }
    } catch {
      inferences.push('Leitura de website indisponível no momento.');
    }
  }

  // Calculate Total Score (0 - 100)
  const totalScore = Math.min(100, Math.max(0, cnaeScore + sizeScore + locationScore + semanticScore));

  let tier: 'A' | 'B' | 'C' = 'C';
  let status: 'qualified' | 'in_review' | 'disqualified' = 'disqualified';

  if (totalScore >= 75) {
    tier = 'A';
    status = 'qualified';
  } else if (totalScore >= 50) {
    tier = 'B';
    status = 'in_review';
  } else {
    tier = 'C';
    status = 'disqualified';
  }

  const result: QualificationResult = {
    leadId: lead.id,
    score: totalScore,
    tier,
    status,
    summary: aiSummary,
    verifiedFacts,
    inferences,
    breakdown: { cnaeScore, sizeScore, locationScore, semanticScore },
  };

  // Persist into lead_qualifications & update prospecting_leads if persist is enabled
  if (options?.persist !== false) {
    try {
      const supabase = getSupabaseAdmin();

      await supabase.from('lead_qualifications').insert({
        account_id: accountId,
        lead_id: lead.id,
        icp_id: icp?.id || null,
        score: totalScore,
        tier,
        status,
        deterministic_breakdown: result.breakdown,
        semantic_ai_score: semanticScore,
        ai_summary: aiSummary,
        ai_verified_facts: verifiedFacts,
        ai_inferences: inferences,
      });

      await supabase
        .from('prospecting_leads')
        .update({
          score: totalScore,
          score_tier: tier,
          score_reason: aiSummary,
          status: status === 'qualified' ? 'qualified' : status === 'disqualified' ? 'disqualified' : 'enriched',
        })
        .eq('id', lead.id);
    } catch (err) {
      console.warn('[ScoringEngine] Could not persist qualification result:', err);
    }
  }

  return result;
}
