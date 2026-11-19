import { NextResponse } from 'next/server'
import { requirePlatformRole } from '@/lib/saas/platform-access'
import { toErrorResponse } from '@/lib/auth/account'
import {
  getAccountFreeLlmCredits,
  setAccountFreeLlmCredits,
} from '@/lib/ai/freellm-platform'

/**
 * GET /api/platform/tenants/[id]/freellm
 *
 * View FreeLLM credit status for a specific tenant.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params
    const { supabase } = await requirePlatformRole('support')

    const credits = await getAccountFreeLlmCredits(supabase, id)
    return NextResponse.json({ credits })
  } catch (err) {
    return toErrorResponse(err)
  }
}

/**
 * POST /api/platform/tenants/[id]/freellm
 *
 * Mega Admin endpoint to grant, adjust, or revoke FreeLLM credits for Conta X.
 * Allows Conta X to use the platform's FreeLLM tokens for its agents.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params
    const { supabase, userId } = await requirePlatformRole('mega_admin')

    const body = await request.json().catch(() => null)
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Corpo da requisição inválido.' }, { status: 400 })
    }

    const { isEnabled, allocatedTokens, usedTokens, allowAgents, notes } = body

    const updated = await setAccountFreeLlmCredits(supabase, {
      accountId: id,
      isEnabled: typeof isEnabled === 'boolean' ? isEnabled : true,
      allocatedTokens: typeof allocatedTokens === 'number' ? allocatedTokens : undefined,
      usedTokens: typeof usedTokens === 'number' ? usedTokens : undefined,
      allowAgents: typeof allowAgents === 'boolean' ? allowAgents : true,
      notes: typeof notes === 'string' ? notes.trim() : notes === null ? null : undefined,
      grantedBy: userId,
    })

    return NextResponse.json({ success: true, credits: updated })
  } catch (err) {
    return toErrorResponse(err)
  }
}
