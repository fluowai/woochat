import type { SupabaseClient } from '@supabase/supabase-js'
import { encrypt, decrypt } from '@/lib/whatsapp/encryption'
import { FREELLM_DEFAULT_BASE_URL } from './defaults'

export interface PlatformFreeLlmConfigRecord {
  id: string
  baseUrl: string
  hasApiKey: boolean
  defaultModel: string
  isActive: boolean
  updatedAt: string
}

export interface AccountFreeLlmCreditRecord {
  id: string
  accountId: string
  accountName?: string
  isEnabled: boolean
  allocatedTokens: number
  usedTokens: number
  remainingTokens: number
  allowAgents: boolean
  notes: string | null
  grantedBy: string | null
  createdAt: string
  updatedAt: string
  isReseller: boolean
  resellerName: string | null
}

export interface SetAccountCreditsInput {
  accountId: string
  isEnabled?: boolean
  allocatedTokens?: number
  usedTokens?: number
  allowAgents?: boolean
  notes?: string | null
  grantedBy?: string | null
}

/**
 * Loads the platform's global FreeLLM configuration.
 */
export async function getPlatformFreeLlmConfig(
  db: SupabaseClient,
): Promise<PlatformFreeLlmConfigRecord> {
  const { data, error } = await db
    .from('platform_freellm_config')
    .select('id, base_url, api_key_encrypted, default_model, is_active, updated_at')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (error) {
    console.warn('[freellm-platform] Failed to fetch platform config:', error)
  }

  const envKey = process.env.FREELLM_API_KEY
  const hasDbKey = Boolean(data?.api_key_encrypted)

  return {
    id: data?.id || 'default',
    baseUrl: data?.base_url || process.env.FREELLM_BASE_URL || FREELLM_DEFAULT_BASE_URL,
    hasApiKey: hasDbKey || Boolean(envKey),
    defaultModel: data?.default_model || 'auto',
    isActive: data?.is_active ?? true,
    updatedAt: data?.updated_at || new Date().toISOString(),
  }
}

/**
 * Returns the plaintext master API key for FreeLLM from platform settings or env.
 */
export async function getEffectiveFreeLlmMasterKey(
  db: SupabaseClient,
): Promise<string> {
  try {
    const { data } = await db
      .from('platform_freellm_config')
      .select('api_key_encrypted')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    if (data?.api_key_encrypted) {
      return decrypt(data.api_key_encrypted)
    }
  } catch (err) {
    console.error('[freellm-platform] Error decrypting master key:', err)
  }

  return process.env.FREELLM_API_KEY || ''
}

/**
 * Updates platform FreeLLM master settings (Mega Admin only).
 */
export async function savePlatformFreeLlmConfig(
  db: SupabaseClient,
  opts: {
    baseUrl?: string
    apiKey?: string
    defaultModel?: string
    isActive?: boolean
  },
): Promise<void> {
  const current = await getPlatformFreeLlmConfig(db)
  const baseUrl = (opts.baseUrl || current.baseUrl || FREELLM_DEFAULT_BASE_URL).trim()
  const defaultModel = (opts.defaultModel || current.defaultModel || 'auto').trim()
  const isActive = opts.isActive ?? current.isActive

  const updates: Record<string, unknown> = {
    base_url: baseUrl,
    default_model: defaultModel,
    is_active: isActive,
    updated_at: new Date().toISOString(),
  }

  if (opts.apiKey !== undefined && opts.apiKey.trim()) {
    updates.api_key_encrypted = encrypt(opts.apiKey.trim())
  }

  if (current.id && current.id !== 'default') {
    await db
      .from('platform_freellm_config')
      .update(updates)
      .eq('id', current.id)
  } else {
    await db.from('platform_freellm_config').insert(updates)
  }
}

/**
 * Gets credit allocation and usage for a specific tenant account.
 */
export async function getAccountFreeLlmCredits(
  db: SupabaseClient,
  accountId: string,
): Promise<AccountFreeLlmCreditRecord | null> {
  const { data, error } = await db
    .from('freellm_account_credits')
    .select('*')
    .eq('account_id', accountId)
    .maybeSingle()

  if (error || !data) return null

  const allocated = Number(data.allocated_tokens ?? 0)
  const used = Number(data.used_tokens ?? 0)

  return {
    id: data.id,
    accountId: data.account_id,
    isEnabled: Boolean(data.is_enabled),
    allocatedTokens: allocated,
    usedTokens: used,
    remainingTokens: Math.max(0, allocated - used),
    allowAgents: Boolean(data.allow_agents),
    notes: data.notes,
    grantedBy: data.granted_by,
    createdAt: data.created_at,
    updatedAt: data.updated_at,
    isReseller: false,
    resellerName: null,
  }
}

/**
 * Allocates or updates FreeLLM credits for an account (Mega Admin operation).
 * Example: Conta X can use credits for its agents.
 */
export async function setAccountFreeLlmCredits(
  db: SupabaseClient,
  input: SetAccountCreditsInput,
): Promise<AccountFreeLlmCreditRecord> {
  const {
    accountId,
    isEnabled = true,
    allocatedTokens = 1000000,
    usedTokens,
    allowAgents = true,
    notes = null,
    grantedBy = null,
  } = input

  const upsertData: Record<string, unknown> = {
    account_id: accountId,
    is_enabled: isEnabled,
    allocated_tokens: allocatedTokens,
    allow_agents: allowAgents,
    notes,
    updated_at: new Date().toISOString(),
  }

  if (usedTokens !== undefined) {
    upsertData.used_tokens = usedTokens
  }
  if (grantedBy) {
    upsertData.granted_by = grantedBy
  }

  const { data, error } = await db
    .from('freellm_account_credits')
    .upsert(upsertData, { onConflict: 'account_id' })
    .select()
    .single()

  if (error || !data) {
    throw new Error(`Failed to update account FreeLLM credits: ${error?.message}`)
  }

  const allocated = Number(data.allocated_tokens ?? 0)
  const used = Number(data.used_tokens ?? 0)

  return {
    id: data.id,
    accountId: data.account_id,
    isEnabled: Boolean(data.is_enabled),
    allocatedTokens: allocated,
    usedTokens: used,
    remainingTokens: Math.max(0, allocated - used),
    allowAgents: Boolean(data.allow_agents),
    notes: data.notes,
    grantedBy: data.granted_by,
    createdAt: data.created_at,
    updatedAt: data.updated_at,
    isReseller: false,
    resellerName: null,
  }
}

function getResellerName(resellerObj: unknown): string | null {
  if (!resellerObj) return null
  if (Array.isArray(resellerObj)) {
    const first = resellerObj[0] as { name?: string } | undefined
    return first?.name || null
  }
  return (resellerObj as { name?: string })?.name || null
}

type AccountWithReseller = {
  id: string
  name: string | null
  reseller_id: string | null
  resellers: unknown
}

/**
 * Lists all accounts with FreeLLM credit status for the Mega Admin overview.
 */
export async function listAllAccountFreeLlmCredits(
  db: SupabaseClient,
): Promise<AccountFreeLlmCreditRecord[]> {
  const { data: accounts } = await db
    .from('accounts')
    .select('id, name, reseller_id, resellers(name)')
    .order('name', { ascending: true })

  const { data: credits, error } = await db
    .from('freellm_account_credits')
    .select('*')

  if (error) {
    console.error('[freellm-platform] Error listing credits:', error)
    return []
  }

  const accountRows = (accounts || []) as unknown as AccountWithReseller[]
  const accountMap = new Map(accountRows.map((a) => [a.id, a]))
  const creditsMap = new Map((credits || []).map((c) => [c.account_id, c]))

  const results: AccountFreeLlmCreditRecord[] = []

  // Add all existing credit records
  for (const c of credits || []) {
    const allocated = Number(c.allocated_tokens ?? 0)
    const used = Number(c.used_tokens ?? 0)
    results.push({
      id: c.id,
      accountId: c.account_id,
      accountName: accountMap.get(c.account_id)?.name || 'Conta sem nome',
      isEnabled: Boolean(c.is_enabled),
      allocatedTokens: allocated,
      usedTokens: used,
      remainingTokens: Math.max(0, allocated - used),
      allowAgents: Boolean(c.allow_agents),
      notes: c.notes,
      grantedBy: c.granted_by,
      createdAt: c.created_at,
      updatedAt: c.updated_at,
      isReseller: Boolean(accountMap.get(c.account_id)?.reseller_id),
      resellerName: getResellerName(accountMap.get(c.account_id)?.resellers),
    })
  }

  // Also include any accounts that don't have a credit row yet as 0-token defaults
  for (const acc of accountRows) {
    if (!creditsMap.has(acc.id)) {
      results.push({
        id: `unallocated-${acc.id}`,
        accountId: acc.id,
        accountName: acc.name || 'Conta sem nome',
        isEnabled: false,
        allocatedTokens: 0,
        usedTokens: 0,
        remainingTokens: 0,
        allowAgents: false,
        notes: null,
        grantedBy: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        isReseller: Boolean(acc.reseller_id),
        resellerName: getResellerName(acc.resellers),
      })
    }
  }

  return results
}

/**
 * Atomically deducts tokens from the account's FreeLLM pool.
 */
export async function consumeAccountFreeLlmTokens(
  db: SupabaseClient,
  accountId: string,
  tokens: number,
): Promise<void> {
  if (tokens <= 0) return

  try {
    const { data: existing } = await db
      .from('freellm_account_credits')
      .select('id, used_tokens')
      .eq('account_id', accountId)
      .maybeSingle()

    if (existing) {
      const nextUsed = Number(existing.used_tokens ?? 0) + tokens
      await db
        .from('freellm_account_credits')
        .update({
          used_tokens: nextUsed,
          updated_at: new Date().toISOString(),
        })
        .eq('id', existing.id)
    }
  } catch (err) {
    console.error('[freellm-platform] Error consuming tokens:', err)
  }
}
