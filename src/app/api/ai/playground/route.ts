import { NextResponse } from 'next/server'
import { requireRole, toErrorResponse } from '@/lib/auth/account'
import { checkRateLimit, rateLimitResponse, RATE_LIMITS } from '@/lib/rate-limit'
import { loadAiConfig } from '@/lib/ai/config'
import { retrieveKnowledge } from '@/lib/ai/knowledge'
import { generateReply } from '@/lib/ai/generate'
import { buildSystemPrompt } from '@/lib/ai/defaults'
import { latestUserMessage } from '@/lib/ai/query'
import { AiError, type ChatMessage } from '@/lib/ai/types'
import { getT } from '@/lib/i18n/translate'

const t = getT('Api')

// Keep the tested transcript bounded, mirroring the live context window.
const MAX_TURNS = 20

interface SelectedAgent {
  name: string
  system_prompt: string
  company_pitch: string | null
  objection_playbook: Array<{ objection: string; response: string }> | null
  handoff_rules: { booking_url?: string; min_bant_score?: number } | null
}

/**
 * POST /api/ai/playground  (agent+)
 *
 * Test-chat with the account's autonomous agent WITHOUT touching WhatsApp.
 * Runs the exact same path the auto-reply bot uses — knowledge-base retrieval +
 * SDR context + autonomous tool execution + the configured provider.
 */
export async function POST(request: Request) {
  try {
    const { supabase, accountId, userId } = await requireRole('agent')

    const limit = checkRateLimit(`ai-playground:${userId}`, RATE_LIMITS.aiDraft)
    if (!limit.success) return rateLimitResponse(limit)

    const body = await request.json().catch(() => null)
    const rawMessages = Array.isArray(body?.messages) ? body.messages : null
    const requestedAgentId = typeof body?.agent_id === 'string' ? body.agent_id.trim() : ''
    if (!rawMessages) {
      return NextResponse.json({ error: t('ai.messagesRequired') }, { status: 400 })
    }

    const messages: ChatMessage[] = rawMessages
      .filter(
        (m: unknown): m is ChatMessage =>
          !!m &&
          typeof m === 'object' &&
          ((m as ChatMessage).role === 'user' ||
            (m as ChatMessage).role === 'assistant') &&
          typeof (m as ChatMessage).content === 'string' &&
          (m as ChatMessage).content.trim().length > 0,
      )
      .slice(-MAX_TURNS)

    if (messages.length === 0) {
      return NextResponse.json(
        { error: t('ai.sendMessageToTest') },
        { status: 400 },
      )
    }

    const config = await loadAiConfig(supabase, accountId, {
      requireActive: false,
    }).catch((err) => {
      console.error('[ai/playground] loadAiConfig error:', err)
      throw new AiError(t('ai.storedKeyUndecryptable'), {
        code: 'key_decrypt_failed',
        status: 400,
      })
    })
    if (!config) {
      return NextResponse.json(
        {
          error: t('ai.noAgentConfigured'),
          code: 'ai_not_configured',
        },
        { status: 400 },
      )
    }

    // O Playground deve testar a persona salva, e não apenas o prompt global.
    // O filtro por account_id evita que um ID de outra conta seja usado.
    let selectedAgent: SelectedAgent | null = null
    if (requestedAgentId) {
      const { data } = await supabase
        .from('ai_agent_presets')
        .select('id, name, system_prompt, company_pitch, objection_playbook, handoff_rules, is_active')
        .eq('id', requestedAgentId)
        .eq('account_id', accountId)
        .maybeSingle()
      if (!data) {
        return NextResponse.json({ error: 'Agente selecionado não encontrado.' }, { status: 404 })
      }
      selectedAgent = data
    }

    // Check if SDR agent is active for this tenant
    let sdrContext:
      | {
          agentName?: string
          companyPitch?: string
          objections?: Array<{ objection: string; response: string }>
          bookingUrl?: string
          minBantScore?: number
        }
      | undefined

    try {
      const { data: sdrData } = await supabase
        .from('sdr_configurations')
        .select('*')
        .eq('account_id', accountId)
        .eq('is_active', true)
        .maybeSingle()

      if (sdrData) {
        sdrContext = {
          agentName: sdrData.agent_name,
          companyPitch: sdrData.company_pitch,
          objections: sdrData.objection_playbook || [],
          bookingUrl: sdrData.handoff_rules?.booking_url,
          minBantScore: sdrData.handoff_rules?.min_bant_score,
        }
      }
    } catch {
      // Best-effort SDR config
    }

    if (selectedAgent) {
      sdrContext = {
        agentName: selectedAgent.name,
        companyPitch: selectedAgent.company_pitch || undefined,
        objections: selectedAgent.objection_playbook || [],
        bookingUrl: selectedAgent.handoff_rules?.booking_url,
        minBantScore: selectedAgent.handoff_rules?.min_bant_score,
      }
    }

    const knowledge = await retrieveKnowledge(
      supabase,
      accountId,
      config,
      latestUserMessage(messages),
    )
    const systemPrompt = buildSystemPrompt({
      userPrompt: selectedAgent?.system_prompt || config.systemPrompt,
      mode: 'auto_reply',
      knowledge,
      sdrContext,
    })

    const { text, handoff, actions } = await generateReply({
      config,
      systemPrompt,
      messages,
      toolContext: {
        accountId,
        userId,
      },
    })

    return NextResponse.json({ reply: text, handoff, actions })
  } catch (err) {
    if (err instanceof AiError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: err.status },
      )
    }
    return toErrorResponse(err)
  }
}
