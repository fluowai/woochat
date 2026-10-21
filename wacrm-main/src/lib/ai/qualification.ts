// ============================================================
// AI Lead Qualification & Next-Action Assistant
// Designed for vertical segments (real estate, services, etc.)
// Ensures no hallucinated property data or fake promises.
// ============================================================

export type LeadIntent = 'buy' | 'rent' | 'sell' | 'invest' | 'unknown'
export type UrgencyLevel = 'immediate' | 'short_term' | 'medium_term' | 'curious'

export interface LeadQualificationResult {
  intent: LeadIntent
  propertyType?: string | null
  preferredLocations: string[]
  budgetMax?: number | null
  urgency: UrgencyLevel
  recommendedNextAction: string
  stageSuggestion: string
  qualificationSummary: string
}

export function buildQualificationSystemPrompt(segment: string = 'imobiliarias'): string {
  return [
    'You are an expert sales qualification assistant for a CRM.',
    `Target segment: ${segment}.`,
    'Analyze the provided customer conversation and extract key qualification signals.',
    'CRITICAL RULES:',
    '- NEVER invent, hallucinate, or assume specific real estate listings, property addresses, or unmentioned prices.',
    '- If information is missing, explicitly state it as not specified or unknown.',
    '- Suggest a concrete, human-led next action (e.g., "Schedule a call to define budget", "Send catalogue of 2-bedroom units in Zone X").',
    'Return your analysis STRICTLY as valid JSON matching this schema:',
    '{',
    '  "intent": "buy" | "rent" | "sell" | "invest" | "unknown",',
    '  "propertyType": string | null,',
    '  "preferredLocations": string[],',
    '  "budgetMax": number | null,',
    '  "urgency": "immediate" | "short_term" | "medium_term" | "curious",',
    '  "recommendedNextAction": string,',
    '  "stageSuggestion": string,',
    '  "qualificationSummary": string',
    '}',
  ].join('\n')
}

export function parseQualificationOutput(rawOutput: string): LeadQualificationResult {
  const fallback: LeadQualificationResult = {
    intent: 'unknown',
    propertyType: null,
    preferredLocations: [],
    budgetMax: null,
    urgency: 'curious',
    recommendedNextAction: 'Realizar contato inicial para identificar interesse e orçamento.',
    stageSuggestion: 'Em atendimento',
    qualificationSummary: 'Dados insuficientes na conversa para qualificação automática detalhada.',
  }

  if (!rawOutput || !rawOutput.trim()) {
    return fallback
  }

  try {
    // Strip code block markers if LLM wrapped output in markdown
    const cleaned = rawOutput
      .replace(/```json/gi, '')
      .replace(/```/g, '')
      .trim()
    const parsed = JSON.parse(cleaned)

    const validIntents: LeadIntent[] = ['buy', 'rent', 'sell', 'invest', 'unknown']
    const intent = validIntents.includes(parsed.intent) ? parsed.intent : 'unknown'

    const validUrgencies: UrgencyLevel[] = ['immediate', 'short_term', 'medium_term', 'curious']
    const urgency = validUrgencies.includes(parsed.urgency) ? parsed.urgency : 'curious'

    return {
      intent,
      propertyType: typeof parsed.propertyType === 'string' ? parsed.propertyType : null,
      preferredLocations: Array.isArray(parsed.preferredLocations)
        ? parsed.preferredLocations.map(String).filter(Boolean)
        : [],
      budgetMax: typeof parsed.budgetMax === 'number' && !Number.isNaN(parsed.budgetMax) ? parsed.budgetMax : null,
      urgency,
      recommendedNextAction:
        typeof parsed.recommendedNextAction === 'string' && parsed.recommendedNextAction.trim()
          ? parsed.recommendedNextAction.trim()
          : fallback.recommendedNextAction,
      stageSuggestion:
        typeof parsed.stageSuggestion === 'string' && parsed.stageSuggestion.trim()
          ? parsed.stageSuggestion.trim()
          : fallback.stageSuggestion,
      qualificationSummary:
        typeof parsed.qualificationSummary === 'string' && parsed.qualificationSummary.trim()
          ? parsed.qualificationSummary.trim()
          : fallback.qualificationSummary,
    }
  } catch {
    return fallback
  }
}
