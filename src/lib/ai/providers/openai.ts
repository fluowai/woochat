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
import { getT } from '@/lib/i18n/translate'

const t = getT('LibErrors')

const OPENAI_URL = 'https://api.openai.com/v1/chat/completions'

interface OpenAiToolCall {
  id: string
  type: 'function'
  function: {
    name: string
    arguments: string
  }
}

interface OpenAiResponse {
  choices?: {
    message?: {
      content?: string | null
      tool_calls?: OpenAiToolCall[]
    }
  }[]
  usage?: {
    prompt_tokens?: number
    completion_tokens?: number
    total_tokens?: number
  }
}

export async function generateOpenAi(args: ProviderArgs): Promise<ProviderResult> {
  const { apiKey, model, systemPrompt, messages, timeoutMs, toolContext } = args
  const actions: ToolExecutionResult[] = []

  const formattedMessages: unknown[] = [
    { role: 'system', content: systemPrompt },
    ...mergeConsecutive(messages),
  ]

  const enableTools = Boolean(toolContext && toolContext.accountId)

  // Use max_tokens vs max_completion_tokens based on model family
  const isO1orNewer = model.startsWith('o1') || model.startsWith('o3')
  const tokenParam = isO1orNewer
    ? { max_completion_tokens: MAX_OUTPUT_TOKENS }
    : { max_tokens: MAX_OUTPUT_TOKENS }

  const makeRequest = async (currentMessages: unknown[]): Promise<OpenAiResponse> => {
    let res: Response
    try {
      const body: Record<string, unknown> = {
        model,
        messages: currentMessages,
        ...tokenParam,
      }
      if (enableTools) {
        body.tools = AGENT_TOOLS
        body.tool_choice = 'auto'
      }

      res = await fetch(OPENAI_URL, {
        method: 'POST',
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

    if (!res.ok) {
      throw await providerHttpError('OpenAI', res)
    }

    return (await res.json().catch(() => null)) as OpenAiResponse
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

    // Call model again with tool results for natural final reply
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
        console.warn('[OpenAI] Failed to parse inline action:', e)
      }
    }
  }
  // Clean action tags out of client-facing text
  text = text.replace(actionRegex, '').trim()

  if (!text && actions.length > 0) {
    // Generate fallback confirmation text if model only emitted tool call without text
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
    throw new AiError(t('ai.emptyResponse', { provider: 'OpenAI' }), {
      code: 'empty_response',
    })
  }

  const usage = normalizeUsage({
    prompt: data?.usage?.prompt_tokens,
    completion: data?.usage?.completion_tokens,
    total: data?.usage?.total_tokens,
  })

  return { text, usage, actions: actions.length > 0 ? actions : undefined }
}
