import type { SupabaseClient } from '@supabase/supabase-js'
import { decrypt } from '@/lib/whatsapp/encryption'
import type { AiConfig, AiProvider, FreeLlmEndpointType } from './types'
import { FREELLM_DEFAULT_BASE_URL } from './defaults'
import { getAccountFreeLlmCredits, getEffectiveFreeLlmMasterKey } from './freellm-platform'

interface AiConfigRow {
  provider: AiProvider
  model: string
  base_url: string | null
  api_key: string | null
  system_prompt: string | null
  is_active: boolean
  auto_reply_enabled: boolean
  auto_reply_max_per_conversation: number
  handoff_agent_id: string | null
  embeddings_api_key: string | null
  use_platform_credits?: boolean
  freellm_endpoint_type?: FreeLlmEndpointType
}

const CONFIG_COLUMNS =
  'provider, model, base_url, api_key, system_prompt, is_active, auto_reply_enabled, auto_reply_max_per_conversation, handoff_agent_id, embeddings_api_key, use_platform_credits, freellm_endpoint_type'

/**
 * Load and decrypt the account's AI config for *use* (draft or
 * auto-reply). Returns `null` when there's no row or the master switch
 * (`is_active`) is off — both mean "AI is not available", which callers
 * treat identically. Throws only if the stored key can't be decrypted
 * (mismatched `ENCRYPTION_KEY`), so that distinct failure surfaces
 * rather than looking like "not configured".
 *
 * If the Mega Admin released FreeLLM credits for this account, or the
 * account selected `use_platform_credits`, this function automatically
 * resolves the platform's FreeLLM pool.
 */
export async function loadAiConfig(
  db: SupabaseClient,
  accountId: string,
  opts: { requireActive?: boolean } = {},
): Promise<AiConfig | null> {
  const { requireActive = true } = opts
  const { data, error } = await db
    .from('ai_configs')
    .select(CONFIG_COLUMNS)
    .eq('account_id', accountId)
    .maybeSingle()

  if (error) throw error

  // Check if account has FreeLLM credits granted by Mega Admin
  const credits = await getAccountFreeLlmCredits(db, accountId).catch(() => null)

  if (!data) {
    // If there is no custom ai_configs row, but Mega Admin granted FreeLLM credits
    if (credits && credits.isEnabled && credits.allowAgents) {
      const masterKey = await getEffectiveFreeLlmMasterKey(db).catch(() => '')
      return {
        provider: 'freellm',
        model: 'auto',
        baseUrl: FREELLM_DEFAULT_BASE_URL,
        apiKey: masterKey || '__PLATFORM_CREDITS__',
        systemPrompt: null,
        isActive: true,
        autoReplyEnabled: true,
        autoReplyMaxPerConversation: 3,
        handoffAgentId: null,
        embeddingsApiKey: masterKey || '__PLATFORM_CREDITS__',
        usePlatformCredits: true,
        freellmEndpointType: 'chat_completions',
        freellmCredits: {
          allocatedTokens: credits.allocatedTokens,
          usedTokens: credits.usedTokens,
          isEnabled: credits.isEnabled,
          allowAgents: credits.allowAgents,
        },
      }
    }
    return null
  }

  const row = data as AiConfigRow

  // The Playground passes requireActive:false so an admin can test the
  // agent before flipping the master switch on.
  if (requireActive && !row.is_active) return null

  const usesPlatformCredits =
    Boolean(row.use_platform_credits) ||
    (row.provider === 'freellm' && !row.api_key && credits?.isEnabled)

  let resolvedApiKey = ''
  if (usesPlatformCredits) {
    const masterKey = await getEffectiveFreeLlmMasterKey(db).catch(() => '')
    resolvedApiKey = masterKey || '__PLATFORM_CREDITS__'
  } else if (row.api_key) {
    try {
      resolvedApiKey = decrypt(row.api_key)
    } catch {
      resolvedApiKey = ''
    }
  }

  // If no usable key could be found, treat as not configured
  if (!resolvedApiKey) return null

  let embeddingsApiKey: string | null = null
  if (row.embeddings_api_key) {
    try {
      embeddingsApiKey = decrypt(row.embeddings_api_key)
    } catch {
      console.error(
        `[ai config] embeddings key for account ${accountId} could not be decrypted — check ENCRYPTION_KEY; semantic search is disabled until it is re-entered.`,
      )
      embeddingsApiKey = null
    }
  } else if (row.provider === 'freellm' || usesPlatformCredits) {
    // If FreeLLM is active, embeddings can use the FreeLLM key seamlessly
    embeddingsApiKey = resolvedApiKey
  }

  return {
    provider: row.provider,
    model: row.model || (row.provider === 'freellm' ? 'auto' : 'gpt-4o-mini'),
    baseUrl: row.base_url || (row.provider === 'freellm' ? FREELLM_DEFAULT_BASE_URL : null),
    apiKey: resolvedApiKey,
    systemPrompt: row.system_prompt,
    isActive: row.is_active,
    autoReplyEnabled: row.auto_reply_enabled,
    autoReplyMaxPerConversation: row.auto_reply_max_per_conversation,
    handoffAgentId: row.handoff_agent_id,
    embeddingsApiKey,
    usePlatformCredits: usesPlatformCredits,
    freellmEndpointType: row.freellm_endpoint_type || 'chat_completions',
    freellmCredits: credits
      ? {
          allocatedTokens: credits.allocatedTokens,
          usedTokens: credits.usedTokens,
          isEnabled: credits.isEnabled,
          allowAgents: credits.allowAgents,
        }
      : null,
  }
}

/**
 * Load + decrypt just the embeddings key, independent of `is_active`.
 * Used by the knowledge-base ingest routes so the KB gets embedded (and
 * semantic search works) whenever an embeddings key is present, even if
 * the assistant's master switch is currently off.
 *
 * Returns `{ key, corrupt }`: `key` is null when there's no key OR it
 * can't be decrypted; `corrupt` distinguishes those cases so callers can
 * warn ("a key is set but unusable") rather than silently indexing
 * lexical-only and reporting success.
 */
export async function loadEmbeddingsKey(
  db: SupabaseClient,
  accountId: string,
): Promise<{ key: string | null; corrupt: boolean }> {
  const { data, error } = await db
    .from('ai_configs')
    .select('embeddings_api_key')
    .eq('account_id', accountId)
    .maybeSingle()
  if (error || !data?.embeddings_api_key) return { key: null, corrupt: false }
  try {
    return { key: decrypt(data.embeddings_api_key), corrupt: false }
  } catch {
    console.error(
      `[ai config] embeddings key for account ${accountId} could not be decrypted — check ENCRYPTION_KEY.`,
    )
    return { key: null, corrupt: true }
  }
}
