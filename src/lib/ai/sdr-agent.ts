import { createClient } from '@supabase/supabase-js';
import { getTenantIntegrationCredentials } from '@/lib/integrations/tenant-integrations';

function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('Supabase admin credentials missing.');
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}

export interface SdrObjectionRule {
  objection: string;
  response: string;
}

export interface SdrConfig {
  id?: string;
  account_id: string;
  is_active: boolean;
  agent_name: string;
  company_pitch: string;
  bant_questions: {
    budget: boolean;
    authority: boolean;
    need: boolean;
    timeline: boolean;
  };
  objection_playbook: SdrObjectionRule[];
  handoff_rules: {
    min_bant_score: number;
    auto_offer_meeting: boolean;
    booking_url: string;
  };
}

export interface BantAssessment {
  budget_status: 'unknown' | 'identified' | 'approved' | 'insufficient';
  authority_status: 'unknown' | 'decision_maker' | 'influencer' | 'gatekeeper';
  need_summary: string;
  timeline_status: 'unknown' | 'immediate' | 'quarter' | 'long_term';
  bant_score: number;
  stage: 'discovery' | 'qualifying' | 'objection_handling' | 'scheduling' | 'handed_off' | 'disqualified';
  reply_text: string;
  should_handoff: boolean;
  handoff_reason?: string;
}

/**
 * Deterministic BANT score calculator (0-100) from classified dimensions.
 */
export function computeBantScore(dims: {
  budget: BantAssessment['budget_status'];
  authority: BantAssessment['authority_status'];
  hasNeed: boolean;
  timeline: BantAssessment['timeline_status'];
}): number {
  let score = 0;

  // Budget (25 pts)
  if (dims.budget === 'approved') score += 25;
  else if (dims.budget === 'identified') score += 18;
  else if (dims.budget === 'insufficient') score += 0;

  // Authority (25 pts)
  if (dims.authority === 'decision_maker') score += 25;
  else if (dims.authority === 'influencer') score += 15;
  else if (dims.authority === 'gatekeeper') score += 5;

  // Need (25 pts)
  if (dims.hasNeed) score += 25;

  // Timeline (25 pts)
  if (dims.timeline === 'immediate') score += 25;
  else if (dims.timeline === 'quarter') score += 18;
  else if (dims.timeline === 'long_term') score += 8;

  return Math.min(100, Math.max(0, score));
}

export function parseSdrOutput(rawText: string, minHandoffScore: number = 70): BantAssessment {
  const fallback: BantAssessment = {
    budget_status: 'unknown',
    authority_status: 'unknown',
    need_summary: 'Necessidade ainda em descoberta',
    timeline_status: 'unknown',
    bant_score: 0,
    stage: 'discovery',
    reply_text: 'Olá! Como posso ajudar sua empresa hoje?',
    should_handoff: false,
  };

  if (!rawText || !rawText.trim()) return fallback;

  try {
    const cleaned = rawText.replace(/```json/gi, '').replace(/```/g, '').trim();
    const parsed = JSON.parse(cleaned);

    const budget = ['unknown', 'identified', 'approved', 'insufficient'].includes(parsed.budget_status)
      ? parsed.budget_status
      : 'unknown';
    const authority = ['unknown', 'decision_maker', 'influencer', 'gatekeeper'].includes(parsed.authority_status)
      ? parsed.authority_status
      : 'unknown';
    const timeline = ['unknown', 'immediate', 'quarter', 'long_term'].includes(parsed.timeline_status)
      ? parsed.timeline_status
      : 'unknown';
    const needSummary = typeof parsed.need_summary === 'string' && parsed.need_summary.trim()
      ? parsed.need_summary.trim()
      : 'Em descoberta';

    const hasNeed = Boolean(
      parsed.need_summary &&
      !['unknown', 'nenhuma', 'em descoberta', 'não identificada'].includes(needSummary.toLowerCase())
    );

    const calculatedScore = computeBantScore({ budget, authority, hasNeed, timeline });
    const finalScore = typeof parsed.bant_score === 'number' ? Math.max(calculatedScore, parsed.bant_score) : calculatedScore;

    const shouldHandoff = finalScore >= minHandoffScore || Boolean(parsed.should_handoff);

    return {
      budget_status: budget,
      authority_status: authority,
      need_summary: needSummary,
      timeline_status: timeline,
      bant_score: Math.min(100, Math.max(0, finalScore)),
      stage: parsed.stage || (shouldHandoff ? 'scheduling' : 'qualifying'),
      reply_text: parsed.reply_text || fallback.reply_text,
      should_handoff: shouldHandoff,
      handoff_reason: shouldHandoff
        ? parsed.handoff_reason || `Lead atingiu BANT score de ${finalScore}/100.`
        : undefined,
    };
  } catch {
    return fallback;
  }
}

/**
 * Evaluate a conversation using the tenant's SDR configuration & LLM credentials.
 */
export async function runSdrTurn(args: {
  accountId: string;
  messages: { role: 'user' | 'assistant'; content: string }[];
  conversationId?: string;
  contactId?: string;
  leadId?: string;
  persist?: boolean;
}): Promise<BantAssessment> {
  const { accountId, messages, conversationId, contactId, leadId, persist = true } = args;
  const supabase = getSupabaseAdmin();

  // 1. Load SDR Configuration
  const { data: config } = await supabase
    .from('sdr_configurations')
    .select('*')
    .eq('account_id', accountId)
    .maybeSingle();

  const agentName = config?.agent_name || 'Agente SDR Wootech';
  const companyPitch = config?.company_pitch || 'Soluções B2B de automação comercial e CRM.';
  const minHandoffScore = config?.handoff_rules?.min_bant_score ?? 70;
  const bookingUrl = config?.handoff_rules?.booking_url || '';
  const objections: SdrObjectionRule[] = config?.objection_playbook || [];

  // 2. Load Tenant LLM Credentials
  const aiIntegration = await getTenantIntegrationCredentials(accountId, 'ai_provider');
  const aiProvider = String(aiIntegration?.config?.provider || aiIntegration?.credentials?.provider || 'openai').toLowerCase();
  const tenantApiKey = String(aiIntegration?.credentials?.apiKey || '').trim();
  const apiKey =
    tenantApiKey ||
    process.env.FREELLM_API_KEY ||
    process.env.OPENAI_API_KEY ||
    process.env.GROQ_API_KEY ||
    '';

  if (!apiKey && aiProvider !== 'freellm') {
    // Deterministic fallback if no LLM key is configured
    const lastUserMsg = [...messages].reverse().find((m) => m.role === 'user')?.content || '';
    const lower = lastUserMsg.toLowerCase();

    // Check objection match
    const matchedObj = objections.find((o) =>
      lower.includes(o.objection.toLowerCase())
    );

    const budget: BantAssessment['budget_status'] =
      lower.includes('orçamento') || lower.includes('valor') || lower.includes('preço') ? 'identified' : 'unknown';
    const authority: BantAssessment['authority_status'] =
      lower.includes('sócio') || lower.includes('diretor') || lower.includes('decido') ? 'decision_maker' : 'unknown';
    const timeline: BantAssessment['timeline_status'] =
      lower.includes('urgente') || lower.includes('essa semana') || lower.includes('agora') ? 'immediate' : 'unknown';

    const score = computeBantScore({
      budget,
      authority,
      hasNeed: lastUserMsg.length > 20,
      timeline,
    });

    const fallbackResult: BantAssessment = {
      budget_status: budget,
      authority_status: authority,
      need_summary: lastUserMsg.slice(0, 120) || 'Contato inicial',
      timeline_status: timeline,
      bant_score: score,
      stage: matchedObj ? 'objection_handling' : score >= minHandoffScore ? 'scheduling' : 'qualifying',
      reply_text: matchedObj
        ? matchedObj.response
        : `Olá! Sou ${agentName}. Entendi seu ponto — para direcionar melhor, qual o principal desafio comercial que vocês buscam resolver hoje e qual o prazo ideal para começar?`,
      should_handoff: score >= minHandoffScore,
    };

    return fallbackResult;
  }

  const isFreeLlm = aiProvider === 'freellm' || (!tenantApiKey && Boolean(process.env.FREELLM_API_KEY));
  const useGroq = !isFreeLlm && (tenantApiKey ? aiProvider === 'groq' : (!process.env.OPENAI_API_KEY && Boolean(process.env.GROQ_API_KEY)));
  const customBaseUrl = String(aiIntegration?.config?.baseUrl || aiIntegration?.credentials?.baseUrl || '').trim();
  const endpoint = aiProvider === 'custom' && customBaseUrl
    ? `${customBaseUrl.replace(/\/+$/, '')}/chat/completions`
    : isFreeLlm
      ? `${(customBaseUrl || 'https://free.wootech.com.br/v1').replace(/\/+$/, '')}/chat/completions`
      : useGroq
        ? 'https://api.groq.com/openai/v1/chat/completions'
        : 'https://api.openai.com/v1/chat/completions';
  const model = String(aiIntegration?.config?.model || aiIntegration?.credentials?.model || '').trim() ||
    (isFreeLlm ? 'auto' : useGroq ? 'llama-3.3-70b-versatile' : 'gpt-4o-mini');

  const objectionsBlock = objections.length > 0
    ? `\nPlaybook de Objeções:\n${objections.map((o) => `- Se disser "${o.objection}": responda "${o.response}"`).join('\n')}`
    : '';

  const systemPrompt = `Você é ${agentName}, um SDR (Sales Development Representative) B2B consultivo e humano.
Proposta de valor da empresa: ${companyPitch}
${objectionsBlock}

Objetivo da conversa: Qualificar o lead usando a metodologia BANT (Budget, Authority, Need, Timeline) de forma natural, fazer no máximo 1-2 perguntas por turno, contornar objeções com empatia e, quando o BANT Score atingir ${minHandoffScore}+ pontos, oferecer agendamento de reunião com um especialista${bookingUrl ? ` (link de agenda: ${bookingUrl})` : ''}.

NUNCA invente preços não informados ou promessas irreais.

Retorne STRICTAMENTE um JSON válido com esta estrutura exata:
{
  "budget_status": "unknown" | "identified" | "approved" | "insufficient",
  "authority_status": "unknown" | "decision_maker" | "influencer" | "gatekeeper",
  "need_summary": "resumo curto da dor/necessidade identificada",
  "timeline_status": "unknown" | "immediate" | "quarter" | "long_term",
  "bant_score": 0 a 100,
  "stage": "discovery" | "qualifying" | "objection_handling" | "scheduling" | "handed_off" | "disqualified",
  "reply_text": "sua resposta conversacional natural para enviar ao lead no WhatsApp/E-mail",
  "should_handoff": true ou false,
  "handoff_reason": "motivo se should_handoff for true"
}`;

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: systemPrompt },
          ...messages.slice(-10),
        ],
        temperature: 0.4,
        max_tokens: 550,
      }),
    });

    if (res.ok) {
      const data = await res.json();
      const rawContent = data.choices?.[0]?.message?.content || '';
      const assessment = parseSdrOutput(rawContent, minHandoffScore);

      if (persist && conversationId) {
        const { data: existingQual } = await supabase
          .from('sdr_qualifications')
          .select('id')
          .eq('conversation_id', conversationId)
          .maybeSingle();

        const payload = {
          account_id: accountId,
          conversation_id: conversationId,
          contact_id: contactId || null,
          lead_id: leadId || null,
          budget_status: assessment.budget_status,
          authority_status: assessment.authority_status,
          need_summary: assessment.need_summary,
          timeline_status: assessment.timeline_status,
          bant_score: assessment.bant_score,
          stage: assessment.stage,
          handoff_reason: assessment.handoff_reason || null,
        };

        if (existingQual) {
          await supabase.from('sdr_qualifications').update(payload).eq('id', existingQual.id);
        } else {
          await supabase.from('sdr_qualifications').insert(payload);
        }
      }

      return assessment;
    }
  } catch (err) {
    console.warn('[SdrAgent] Evaluation failed:', err);
  }

  return parseSdrOutput('', minHandoffScore);
}
