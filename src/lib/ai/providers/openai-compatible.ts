import { AiError, type ProviderResult } from '../types'
import { MAX_OUTPUT_TOKENS } from '../defaults'
import {
  mergeConsecutive,
  normalizeUsage,
  providerHttpError,
  toNetworkError,
  type ProviderArgs,
} from './shared'
import { AGENT_TOOLS, executeAgentTool, type ToolExecutionResult } from '../tools'
import { isDeliverableUrl } from '@/lib/webhooks/ssrf'
import { getT } from '@/lib/i18n/translate'

const t = getT('LibErrors')

const PRIVATE_HOST_ALLOWLIST_ENV = 'AI_PROVIDER_ALLOWED_PRIVATE_HOSTS'

function normalizeHost(host: string): string {
  return host.trim().toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '')
}

function allowedPrivateHosts(): Set<string> {
  return new Set(
    (process.env[PRIVATE_HOST_ALLOWLIST_ENV] ?? '')
      .split(',')
      .map(normalizeHost)
      .filter(Boolean),
  )
}

export function normalizeOpenAiCompatibleBaseUrl(baseUrl: string): string {
  const value = baseUrl.trim().replace(/\/+$/, '')
  if (!value) {
    throw new AiError(t('ai.compatBaseUrlRequired'), {
      code: 'invalid_base_url',
      status: 400,
    })
  }

  let parsed: URL
  try {
    parsed = new URL(value)
  } catch {
    throw new AiError(t('ai.compatBaseUrlInvalid'), {
      code: 'invalid_base_url',
      status: 400,
    })
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new AiError(t('ai.compatBaseUrlProtocol'), {
      code: 'invalid_base_url',
      status: 400,
    })
  }

  if (parsed.protocol === 'http:' && !allowedPrivateHosts().has(normalizeHost(parsed.hostname))) {
    throw new AiError(t('ai.compatBaseUrlHttpsRequired', { envVar: PRIVATE_HOST_ALLOWLIST_ENV }), {
      code: 'invalid_base_url',
      status: 400,
    })
  }

  if (parsed.username || parsed.password) {
    throw new AiError(t('ai.compatBaseUrlCredentials'), {
      code: 'invalid_base_url',
      status: 400,
    })
  }

  if (parsed.search || parsed.hash) {
    throw new AiError(t('ai.compatBaseUrlQuery'), {
      code: 'invalid_base_url',
      status: 400,
    })
  }

  const normalized = parsed.toString().replace(/\/+$/, '')
  return normalized.endsWith('/chat/completions')
    ? normalized
    : `${normalized}/chat/completions`
}

interface OpenAiCompatibleResponse {
  choices?: {
    message?: {
      content?: string | null
      tool_calls?: Array<{
        id: string
        type: 'function'
        function: { name: string; arguments: string }
      }>
    }
  }[]
  usage?: {
    prompt_tokens?: number
    completion_tokens?: number
    total_tokens?: number
  }
}

export async function generateOpenAiCompatible(
  args: ProviderArgs,
): Promise<ProviderResult> {
  const { apiKey, model, systemPrompt, messages, timeoutMs, baseUrl, toolContext } = args
  const endpoint = normalizeOpenAiCompatibleBaseUrl(baseUrl ?? '')
  const actions: ToolExecutionResult[] = []

  let deliverable = false
  try {
    deliverable = await isDeliverableUrl(endpoint, {
      allowPrivateHosts: allowedPrivateHosts(),
    })
  } catch {
    deliverable = false
  }

  if (!deliverable) {
    throw new AiError(t('ai.compatBlockedUrl', { envVar: PRIVATE_HOST_ALLOWLIST_ENV }), {
      code: 'blocked_url',
      status: 400,
    })
  }

  const formattedMessages: unknown[] = [
    { role: 'system', content: systemPrompt },
    ...mergeConsecutive(messages),
  ]

  const enableTools = Boolean(toolContext && toolContext.accountId)

  const makeRequest = async (currentMessages: unknown[]): Promise<OpenAiCompatibleResponse> => {
    let res: Response
    try {
      const body: Record<string, unknown> = {
        model,
        messages: currentMessages,
        max_tokens: MAX_OUTPUT_TOKENS,
      }
      if (enableTools) {
        body.tools = AGENT_TOOLS
        body.tool_choice = 'auto'
      }

      res = await fetch(endpoint, {
        method: 'POST',
        redirect: 'manual',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
      })
    } catch (err) {
      throw toNetworkError(err)
    }

    if (!res.ok) throw await providerHttpError('OpenAI-compatible provider', res)
    return (await res.json().catch(() => null)) as OpenAiCompatibleResponse
  }

  let data = await makeRequest(formattedMessages)
  let choice = data?.choices?.[0]?.message
  let text = choice?.content || ''

  // Process Tool Calls if returned
  if (choice?.tool_calls && choice.tool_calls.length > 0 && toolContext) {
    const assistantMsg = {
      role: 'assistant',
      content: choice.content || null,
      tool_calls: choice.tool_calls,
    }
    const toolResultMsgs: unknown[] = []

    for (const toolCall of choice.tool_calls) {
      let toolArgs: Record<string, unknown> = {}
      try {
        toolArgs = JSON.parse(toolCall.function.arguments || '{}')
      } catch {
        toolArgs = {}
      }

      const execResult = await executeAgentTool(
        toolCall.function.name,
        toolArgs,
        toolContext,
      )
      actions.push(execResult)

      toolResultMsgs.push({
        role: 'tool',
        tool_call_id: toolCall.id,
        content: JSON.stringify(execResult.data || { success: execResult.success, error: execResult.error }),
      })
    }

    const followUpMessages = [
      ...formattedMessages,
      assistantMsg,
      ...toolResultMsgs,
    ]
    const followUpData = await makeRequest(followUpMessages).catch(() => null)
    if (followUpData?.choices?.[0]?.message?.content) {
      text = followUpData.choices[0].message.content
      if (followUpData.usage) {
        data.usage = followUpData.usage
      }
    }
  }

  // Also support inline action tag parsing: [[ACTION:tool_name {...}]]
  const actionRegex = /\[\[ACTION:([a-zA-Z0-9_]+)\s*(\{[\s\S]*?\})\]\]/g
  let match: RegExpExecArray | null
  while ((match = actionRegex.exec(text)) !== null) {
    if (toolContext) {
      const toolName = match[1]
      try {
        const parsedArgs = JSON.parse(match[2])
        const execResult = await executeAgentTool(toolName, parsedArgs, toolContext)
        actions.push(execResult)
      } catch (e) {
        console.warn('[OpenAICompatible] Failed to parse inline action:', e)
      }
    }
  }
  text = text.replace(actionRegex, '').trim()

  if (!text && actions.length > 0) {
    const firstAction = actions[0]
    if (firstAction.tool === 'schedule_meeting') {
      text = 'Sua reunião foi agendada com sucesso no calendário! Nosso especialista entrará em contato.'
    } else if (firstAction.tool === 'transfer_to_human') {
      text = 'Estou transferindo seu atendimento para um de nossos especialistas. Um momento por favor.'
    } else {
      text = 'Entendido! Atualizei suas informações no sistema. Como posso te ajudar mais?'
    }
  }

  if (!text || typeof text !== 'string' || !text.trim()) {
    throw new AiError(t('ai.emptyResponse', { provider: 'OpenAI-compatible provider' }), {
      code: 'empty_response',
    })
  }

  return {
    text,
    usage: normalizeUsage({
      prompt: data?.usage?.prompt_tokens,
      completion: data?.usage?.completion_tokens,
      total: data?.usage?.total_tokens,
    }),
    actions: actions.length > 0 ? actions : undefined,
  }
}
