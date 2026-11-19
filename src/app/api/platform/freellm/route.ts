import { NextResponse } from 'next/server'
import { requirePlatformRole } from '@/lib/saas/platform-access'
import { toErrorResponse } from '@/lib/auth/account'
import {
  getPlatformFreeLlmConfig,
  savePlatformFreeLlmConfig,
  listAllAccountFreeLlmCredits,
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
