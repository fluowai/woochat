import {
  AiError,
  type AiConfig,
  type AiUsage,
  type ChatMessage,
  type GenerateResult,
} from './types'
import { HANDOFF_SENTINEL, aiRequestTimeoutMs } from './defaults'
import { generateOpenAi } from './providers/openai'
import { generateOpenAiCompatible } from './providers/openai-compatible'
import { generateAnthropic } from './providers/anthropic'
import { generateFreeLlm } from './providers/freellm'

export interface GenerateArgs {
  config: AiConfig
  /** Fully-built system prompt (see `buildSystemPrompt`). */
  systemPrompt: string
  /** Recent conversation turns, oldest first. */
  messages: ChatMessage[]
  /** Optional execution context for autonomous tools */
  toolContext?: {
    accountId: string
    conversationId?: string
    contactId?: string
    userId?: string
  }
}

/**
 * Generate the next reply from the account's configured provider.
 * Dispatches to the right adapter, executes autonomous tools when requested,
 * then parses the handoff sentinel out of the raw text. Throws `AiError` on any failure.
 */
export async function generateReply(args: GenerateArgs): Promise<GenerateResult> {
  const { config, systemPrompt, messages, toolContext } = args
  const timeoutMs = aiRequestTimeoutMs()
  const providerArgs = {
    apiKey: config.apiKey,
    model: config.model,
    systemPrompt,
    messages,
    timeoutMs,
    baseUrl: config.baseUrl,
    toolContext,
  }

  let result: {
    text: string
    usage: AiUsage | null
    actions?: Array<{ tool: string; success: boolean; data?: unknown; error?: string }>
  }

  switch (config.provider) {
    case 'openai':
      result = await generateOpenAi(providerArgs)
      break
    case 'openai_compatible':
      result = await generateOpenAiCompatible(providerArgs)
      break
    case 'anthropic':
      result = await generateAnthropic(providerArgs)
      break
    case 'freellm':
      result = await generateFreeLlm({
        ...providerArgs,
        endpointType: config.freellmEndpointType || 'chat_completions',
      })
      break
    default:
      throw new AiError(`Unsupported AI provider: ${config.provider}`, {
        code: 'unsupported_provider',
        status: 400,
      })
  }

  return parseGeneration(result.text, result.usage, result.actions)
}

/**
 * Split the raw model output into `{ text, handoff, usage, actions }`. The
 * sentinel can appear alone or trailing a partial reply; either way we
 * treat the turn as a handoff and strip the marker from any remaining
 * text. `usage` is passed straight through (null when the provider
 * didn't report it).
 */
export function parseGeneration(
  raw: string,
  usage: AiUsage | null = null,
  actions?: Array<{ tool: string; success: boolean; data?: unknown; error?: string }>,
): GenerateResult {
  const handoffFromSentinel = raw.includes(HANDOFF_SENTINEL)
  const handoffFromAction = Boolean(
    actions?.some((a) => a.tool === 'transfer_to_human' && a.success),
  )
  const handoff = handoffFromSentinel || handoffFromAction
  const text = raw.split(HANDOFF_SENTINEL).join('').trim()
  return { text, handoff, usage, actions }
}
