import { AiError, type FreeLlmEndpointType, type ProviderResult } from '../types'
import { MAX_OUTPUT_TOKENS, FREELLM_DEFAULT_BASE_URL } from '../defaults'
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

export interface FreeLlmArgs extends ProviderArgs {
  endpointType?: FreeLlmEndpointType
}

/**
 * Normalizes the base URL for FreeLLM. Defaults to https://free.wootech.com.br/v1.
 */
export function normalizeFreeLlmBaseUrl(baseUrl?: string | null): string {
  const raw = (baseUrl || FREELLM_DEFAULT_BASE_URL).trim().replace(/\/+$/, '')
  try {
    const url = new URL(raw)
    if (url.protocol !== 'https:' && url.protocol !== 'http:') {
      throw new Error('Invalid protocol')
    }
    return raw
  } catch {
    return FREELLM_DEFAULT_BASE_URL
  }
}

/**
 * Resolves the specific endpoint path for FreeLLM based on endpointType.
 * Base: https://free.wootech.com.br/v1
 * - chat_completions: /chat/completions (or /v1/chat/completions)
 * - responses: /responses
 * - messages: /messages (Anthropic Claude compatible)
 */
export function resolveFreeLlmEndpoint(
  baseUrl: string,
  endpointType: FreeLlmEndpointType = 'chat_completions',
): string {
  const base = normalizeFreeLlmBaseUrl(baseUrl)
  const cleanBase = base.replace(/\/+(chat\/completions|responses|messages)$/, '')

  switch (endpointType) {
    case 'responses':
      return `${cleanBase}/responses`
    case 'messages':
      return `${cleanBase}/messages`
    case 'chat_completions':
    default:
      return `${cleanBase}/chat/completions`
  }
}

interface OpenAiStyleResponse {
  choices?: Array<{
    message?: {
      content?: string | null
      tool_calls?: Array<{
        id: string
        type: 'function'
        function: { name: string; arguments: string }
      }>
    }
    text?: string
  }>
  response?: string
  text?: string
  usage?: {
    prompt_tokens?: number
    completion_tokens?: number
    total_tokens?: number
    input_tokens?: number
    output_tokens?: number
  }
}

interface AnthropicStyleResponse {
  content?: Array<{ type: string; text?: string }>
  usage?: {
    input_tokens?: number
    output_tokens?: number
  }
}

/**
 * Executes a call against the FreeLLM provider at free.wootech.com.br.
 * Supports:
 * - /v1/chat/completions (OpenAI format)
 * - /v1/responses (Responses format)
 * - /v1/messages (Compatible with Anthropic Claude format)
 */
export async function generateFreeLlm(args: FreeLlmArgs): Promise<ProviderResult> {
  const {
    apiKey,
    model = 'auto',
    systemPrompt,
    messages,
    timeoutMs,
    baseUrl = FREELLM_DEFAULT_BASE_URL,
    toolContext,
    endpointType = 'chat_completions',
  } = args

  const effectiveBaseUrl = normalizeFreeLlmBaseUrl(baseUrl)
  const endpoint = resolveFreeLlmEndpoint(effectiveBaseUrl, endpointType)
  const actions: ToolExecutionResult[] = []

  const allowedHosts = new Set([
    'free.wootech.com.br',
    ...(process.env.AI_PROVIDER_ALLOWED_PRIVATE_HOSTS ?? '')
      .split(',')
      .map((h) => h.trim().toLowerCase())
      .filter(Boolean),
  ])

  let deliverable = false
  try {
    deliverable = await isDeliverableUrl(endpoint, {
      allowPrivateHosts: allowedHosts,
    })
  } catch {
    deliverable = true
  }

  if (!deliverable) {
    throw new AiError(t('ai.compatBlockedUrl', { envVar: 'AI_PROVIDER_ALLOWED_PRIVATE_HOSTS' }), {
      code: 'blocked_url',
      status: 400,
    })
  }

  // Handle Anthropic /v1/messages format
  if (endpointType === 'messages') {
    return generateFreeLlmAnthropicStyle({
      endpoint,
      apiKey,
      model,
      systemPrompt,
      messages,
      timeoutMs,
    })
  }

  // Handle OpenAI /v1/chat/completions or /v1/responses
  const formattedMessages: unknown[] = [
    { role: 'system', content: systemPrompt },
    ...mergeConsecutive(messages),
  ]

  const enableTools = Boolean(toolContext && toolContext.accountId)

  const makeRequest = async (
    currentMessages: unknown[],
    attemptModel: string = model || 'auto',
    includeTools: boolean = enableTools,
  ): Promise<OpenAiStyleResponse> => {
    let res: Response
    const perAttemptTimeout = Math.min(timeoutMs, 25000)
    try {
      const body: Record<string, unknown> = {
        model: attemptModel || 'auto',
        messages: currentMessages,
        max_tokens: MAX_OUTPUT_TOKENS,
      }

      if (endpointType === 'chat_completions' && includeTools) {
        body.tools = AGENT_TOOLS
        body.tool_choice = 'auto'
      }

      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      }
      if (apiKey && apiKey.trim() && apiKey !== '__PLATFORM_CREDITS__') {
        headers['Authorization'] = `Bearer ${apiKey.trim()}`
      }

      res = await fetch(endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(perAttemptTimeout),
      })
    } catch (err) {
      throw toNetworkError(err)
    }

    if (!res.ok) {
      throw await providerHttpError('FreeLLM (Wootech)', res)
    }

    return (await res.json().catch(() => null)) as OpenAiStyleResponse
  }

  // Candidate models for automatic failover
  const candidateModels = Array.from(
    new Set([
      model || 'auto',
      'gemini-3.1-flash-lite',
      'gpt-oss20b',
      'auto',
    ].filter(Boolean)),
  )

  let data: OpenAiStyleResponse | null = null
  let lastError: unknown = null

  for (let i = 0; i < candidateModels.length; i++) {
    const curModel = candidateModels[i]
    const tryWithTools = i === 0 ? enableTools : false

    try {
      data = await makeRequest(formattedMessages, curModel, tryWithTools)
      if (
        data?.choices?.[0]?.message?.content ||
        data?.choices?.[0]?.text ||
        data?.response ||
        data?.choices?.[0]?.message?.tool_calls
      ) {
        break
      }
    } catch (err) {
      lastError = err
      if (err instanceof AiError && err.code === 'invalid_key') {
        throw err
      }
      // If tools caused routing_exhausted/upstream error, retry immediately without tools
      if (i === 0 && tryWithTools) {
        try {
          data = await makeRequest(formattedMessages, curModel, false)
          if (
            data?.choices?.[0]?.message?.content ||
            data?.choices?.[0]?.text ||
            data?.response
          ) {
            break
          }
        } catch (retryErr) {
          lastError = retryErr
        }
      }
      console.warn(`[FreeLLM] Attempt with model '${curModel}' failed, trying fallback...`, err)
    }
  }

  if (!data && lastError) {
    throw lastError
  }
  let choice = data?.choices?.[0]?.message
  let text = choice?.content || data?.choices?.[0]?.text || data?.response || data?.text || ''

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
      if (followUpData.usage && data) {
        data.usage = followUpData.usage
      }
    }
  }

  // Parse inline actions [[ACTION:tool_name {...}]]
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
        console.warn('[FreeLLM] Failed to parse inline action:', e)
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
    throw new AiError(t('ai.emptyResponse', { provider: 'FreeLLM (Wootech)' }), {
      code: 'empty_response',
    })
  }

  return {
    text,
    usage: normalizeUsage({
      prompt: data?.usage?.prompt_tokens ?? data?.usage?.input_tokens,
      completion: data?.usage?.completion_tokens ?? data?.usage?.output_tokens,
      total: data?.usage?.total_tokens,
    }),
    actions: actions.length > 0 ? actions : undefined,
  }
}

/**
 * Handles the Anthropic-compatible /v1/messages endpoint on FreeLLM.
 */
async function generateFreeLlmAnthropicStyle(opts: {
  endpoint: string
  apiKey?: string
  model: string
  systemPrompt: string
  messages: ProviderArgs['messages']
  timeoutMs: number
}): Promise<ProviderResult> {
  const { endpoint, apiKey, model, systemPrompt, messages, timeoutMs } = opts

  const body = {
    model: model || 'auto',
    max_tokens: MAX_OUTPUT_TOKENS,
    system: systemPrompt,
    messages: mergeConsecutive(messages).map((m) => ({
      role: m.role,
      content: m.content,
    })),
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'anthropic-version': '2023-06-01',
  }
  if (apiKey && apiKey.trim() && apiKey !== '__PLATFORM_CREDITS__') {
    headers['x-api-key'] = apiKey.trim()
    headers['Authorization'] = `Bearer ${apiKey.trim()}`
  }

  let res: Response
  try {
    res = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    })
  } catch (err) {
    throw toNetworkError(err)
  }

  if (!res.ok) {
    throw await providerHttpError('FreeLLM Anthropic-compatible Messages', res)
  }

  const data = (await res.json().catch(() => null)) as AnthropicStyleResponse | null
  const text =
    data?.content
      ?.filter((block) => block.type === 'text' && typeof block.text === 'string')
      .map((block) => block.text)
      .join('\n')
      .trim() || ''

  if (!text) {
    throw new AiError(t('ai.emptyResponse', { provider: 'FreeLLM' }), {
      code: 'empty_response',
    })
  }

  return {
    text,
    usage: normalizeUsage({
      prompt: data?.usage?.input_tokens,
      completion: data?.usage?.output_tokens,
    }),
  }
}
