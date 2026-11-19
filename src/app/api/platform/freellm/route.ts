import { NextResponse } from 'next/server'
import { requirePlatformRole } from '@/lib/saas/platform-access'
import { toErrorResponse } from '@/lib/auth/account'
import {
  getPlatformFreeLlmConfig,
  savePlatformFreeLlmConfig,
  listAllAccountFreeLlmCredits,
  getEffectiveFreeLlmMasterKey,
} from '@/lib/ai/freellm-platform'

/**
 * GET /api/platform/freellm
 *
 * Mega Admin endpoint to view global FreeLLM configuration and
 * all tenant credit allocations and consumptions.
 */
export async function GET() {
  try {
    const { supabase } = await requirePlatformRole('support')

    const [config, accounts] = await Promise.all([
      getPlatformFreeLlmConfig(supabase),
      listAllAccountFreeLlmCredits(supabase),
    ])

    const totalAllocated = accounts.reduce((acc, a) => acc + (a.isEnabled ? a.allocatedTokens : 0), 0)
    const totalUsed = accounts.reduce((acc, a) => acc + a.usedTokens, 0)

    return NextResponse.json({
      config,
      accounts,
      stats: {
        totalAccountsWithCredits: accounts.filter((a) => a.isEnabled).length,
        totalAllocatedTokens: totalAllocated,
        totalUsedTokens: totalUsed,
        totalRemainingTokens: Math.max(0, totalAllocated - totalUsed),
      },
    })
  } catch (err) {
    return toErrorResponse(err)
  }
}

/**
 * POST /api/platform/freellm
 *
 * Mega Admin endpoint to update the platform's Master FreeLLM settings
 * (Base URL, Master API Key, Default Model, Master Switch).
 */
export async function POST(request: Request) {
  try {
    const { supabase } = await requirePlatformRole('mega_admin')

    const body = await request.json().catch(() => null)
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Corpo da requisição inválido.' }, { status: 400 })
    }

    if (body.action === 'test') {
      const candidateBaseUrl = typeof body.baseUrl === 'string' && body.baseUrl.trim()
        ? body.baseUrl.trim()
        : 'https://free.wootech.com.br/v1'

      let candidateKey = typeof body.apiKey === 'string' ? body.apiKey.trim() : ''
      if (!candidateKey) {
        candidateKey = await getEffectiveFreeLlmMasterKey(supabase)
      }

      const testEndpoint = `${candidateBaseUrl.replace(/\/+$/, '')}/chat/completions`
      const headers: Record<string, string> = { 'Content-Type': 'application/json' }
      if (candidateKey) {
        headers['Authorization'] = `Bearer ${candidateKey}`
      }

      const res = await fetch(testEndpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          model: typeof body.defaultModel === 'string' && body.defaultModel.trim() ? body.defaultModel.trim() : 'auto',
          messages: [{ role: 'user', content: 'ping' }],
          max_tokens: 5,
        }),
        signal: AbortSignal.timeout(10000),
      })

      if (!res.ok) {
        const text = await res.text().catch(() => '')
        return NextResponse.json(
          { error: `FreeLLM retornou HTTP ${res.status}: ${text || res.statusText}` },
          { status: 400 },
        )
      }

      return NextResponse.json({ ok: true, success: true })
    }

    const { baseUrl, apiKey, defaultModel, isActive } = body

    await savePlatformFreeLlmConfig(supabase, {
      baseUrl: typeof baseUrl === 'string' ? baseUrl.trim() : undefined,
      apiKey: typeof apiKey === 'string' ? apiKey.trim() : undefined,
      defaultModel: typeof defaultModel === 'string' ? defaultModel.trim() : undefined,
      isActive: typeof isActive === 'boolean' ? isActive : undefined,
    })

    const updated = await getPlatformFreeLlmConfig(supabase)
    return NextResponse.json({ success: true, config: updated })
  } catch (err) {
    return toErrorResponse(err)
  }
}
