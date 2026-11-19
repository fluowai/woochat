import { createClient } from '@supabase/supabase-js';
import { getTenantIntegrationCredentials } from '@/lib/integrations/tenant-integrations';

export interface CadenceSettings {
  daily_limit: number;
  stop_on_reply: boolean;
  business_hours_start: string; // "08:00"
  business_hours_end: string;   // "18:00"
  send_weekends: boolean;
}

export interface LeadContext {
  id: string;
  name: string;
  firstName?: string;
  tradeName?: string;
  companyName?: string;
  cnpj?: string;
  phone?: string;
  email?: string;
  city?: string;
  state?: string;
}

export interface CadenceStep {
  id: string;
  step_order: number;
  channel: 'whatsapp' | 'email' | 'task' | 'call' | 'linkedin';
  step_type: 'automated_message' | 'manual_task';
  delay_days: number;
  delay_hours: number;
  template_subject?: string;
  template_body: string;
  ai_personalize: boolean;
  ai_prompt?: string;
}

function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('Supabase admin credentials missing.');
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}

/**
 * Replace placeholders like {{name}}, {{first_name}}, {{company}}, etc.
 */
export function interpolateVariables(template: string, lead: LeadContext): string {
  if (!template) return '';
  const firstName = lead.firstName || lead.name.split(' ')[0] || '';
  const company = lead.companyName || lead.tradeName || lead.name;

  return template
    .replace(/\{\{\s*first_name\s*\}\}/gi, firstName)
    .replace(/\{\{\s*primeiro_nome\s*\}\}/gi, firstName)
    .replace(/\{\{\s*name\s*\}\}/gi, lead.name)
    .replace(/\{\{\s*nome\s*\}\}/gi, lead.name)
    .replace(/\{\{\s*company\s*\}\}/gi, company)
    .replace(/\{\{\s*empresa\s*\}\}/gi, company)
    .replace(/\{\{\s*trade_name\s*\}\}/gi, lead.tradeName || company)
    .replace(/\{\{\s*cnpj\s*\}\}/gi, lead.cnpj || '')
    .replace(/\{\{\s*phone\s*\}\}/gi, lead.phone || '')
    .replace(/\{\{\s*telefone\s*\}\}/gi, lead.phone || '')
    .replace(/\{\{\s*email\s*\}\}/gi, lead.email || '')
    .replace(/\{\{\s*city\s*\}\}/gi, lead.city || '')
    .replace(/\{\{\s*cidade\s*\}\}/gi, lead.city || '')
    .replace(/\{\{\s*state\s*\}\}/gi, lead.state || '')
    .replace(/\{\{\s*uf\s*\}\}/gi, lead.state || '');
}

/**
 * Check if the given date is within configured business hours and days.
 */
export function isWithinBusinessHours(
  date: Date,
  settings: Partial<CadenceSettings> = {}
): boolean {
  const sendWeekends = settings.send_weekends ?? false;
  const day = date.getDay(); // 0 is Sunday, 6 is Saturday
  if (!sendWeekends && (day === 0 || day === 6)) {
    return false;
  }

  const startHour = parseInt((settings.business_hours_start || '08:00').split(':')[0], 10);
  const endHour = parseInt((settings.business_hours_end || '18:00').split(':')[0], 10);
  const hour = date.getHours();

  return hour >= startHour && hour < endHour;
}

/**
 * Calculate the next execution time respecting delays and business hours.
 */
export function calculateNextStepTime(
  fromDate: Date,
  delayDays: number,
  delayHours: number,
  settings?: Partial<CadenceSettings>
): Date {
  const next = new Date(fromDate.getTime());
  next.setDate(next.getDate() + (delayDays || 0));
  next.setHours(next.getHours() + (delayHours || 0));

  // If outside business hours or on weekend, advance to next business morning at 09:00
  const startHour = parseInt((settings?.business_hours_start || '09:00').split(':')[0], 10);
  const sendWeekends = settings?.send_weekends ?? false;

  while (!sendWeekends && (next.getDay() === 0 || next.getDay() === 6)) {
    next.setDate(next.getDate() + 1);
    next.setHours(startHour, 0, 0, 0);
  }

  const currentHour = next.getHours();
  const endHour = parseInt((settings?.business_hours_end || '18:00').split(':')[0], 10);

  if (currentHour < startHour) {
    next.setHours(startHour, 0, 0, 0);
  } else if (currentHour >= endHour) {
    next.setDate(next.getDate() + 1);
    next.setHours(startHour, 0, 0, 0);
    // Re-check weekend if advanced
    while (!sendWeekends && (next.getDay() === 0 || next.getDay() === 6)) {
      next.setDate(next.getDate() + 1);
      next.setHours(startHour, 0, 0, 0);
    }
  }

  return next;
}

/**
 * Personalize message using tenant LLM if requested.
 */
export async function personalizeMessageWithAi(
  accountId: string,
  baseText: string,
  lead: LeadContext,
  customPrompt?: string
): Promise<string> {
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
    // Fallback: return interpolated template without AI modification
    return interpolateVariables(baseText, lead);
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

  const systemPrompt = `Você é um copywriter especialista em vendas B2B e prospecção ativa.
Sua missão é reescrever levemente a mensagem de abordagem mantendo seu objetivo comercial e chamada para ação, mas tornando-a altamente personalizada, empática e natural para o contato.
Nunca invente fatos falsos sobre a empresa. Mantenha o texto conciso, direto e sem clichês de spam.
Retorne APENAS o texto da mensagem final pronto para envio, sem introduções ou aspas.`;

  const userPrompt = `Mensagem base:
"""
${interpolateVariables(baseText, lead)}
"""

Dados do Lead:
- Nome: ${lead.name}
- Empresa: ${lead.companyName || lead.tradeName || 'Não especificada'}
- Cidade/UF: ${lead.city || ''} / ${lead.state || ''}
${customPrompt ? `\nInstrução específica adicional:\n${customPrompt}` : ''}
`;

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
          { role: 'user', content: userPrompt },
        ],
        temperature: 0.6,
        max_tokens: 400,
      }),
    });

    if (res.ok) {
      const data = await res.json();
      const output = data.choices?.[0]?.message?.content?.trim();
      if (output) return output;
    }
  } catch (err) {
    console.warn('[CadenceEngine] AI personalization failed, using base template:', err);
  }

  return interpolateVariables(baseText, lead);
}

/**
 * Enroll a lead into a cadence.
 */
export async function enrollLeadInCadence(
  accountId: string,
  cadenceId: string,
  leadId: string,
  options?: { contactId?: string }
) {
  const supabase = getSupabaseAdmin();

  // Check if cadence exists and is active
  const { data: cadence, error: cadErr } = await supabase
    .from('cadences')
    .select('*, cadence_steps(*)')
    .eq('id', cadenceId)
    .eq('account_id', accountId)
    .single();

  if (cadErr || !cadence) {
    throw new Error('Cadência não encontrada ou inativa');
  }

  // Check for existing active enrollment
  const { data: existing } = await supabase
    .from('cadence_enrollments')
    .select('id, status')
    .eq('cadence_id', cadenceId)
    .eq('lead_id', leadId)
    .in('status', ['active', 'paused'])
    .maybeSingle();

  if (existing) {
    return { enrollmentId: existing.id, alreadyEnrolled: true };
  }

  // First step delay calculation
  const steps: CadenceStep[] = (cadence.cadence_steps || []).sort(
    (a: CadenceStep, b: CadenceStep) => a.step_order - b.step_order
  );

  const firstStep = steps[0];
  const nextStepAt = firstStep
    ? calculateNextStepTime(new Date(), firstStep.delay_days, firstStep.delay_hours, cadence.settings)
    : new Date();

  const { data: enrollment, error: enrollErr } = await supabase
    .from('cadence_enrollments')
    .insert({
      cadence_id: cadenceId,
      account_id: accountId,
      lead_id: leadId,
      contact_id: options?.contactId || null,
      status: 'active',
      current_step_order: 1,
      next_step_at: nextStepAt.toISOString(),
    })
    .select()
    .single();

  if (enrollErr) {
    throw new Error(enrollErr.message);
  }

  return { enrollmentId: enrollment.id, alreadyEnrolled: false };
}
