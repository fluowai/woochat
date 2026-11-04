import { createHmac } from 'node:crypto'
import type { LicensePayload, LicenseValidationResult } from './types'

export function computeLicenseSignature(payload: LicensePayload, secret: string): string {
  const canonical = JSON.stringify({
    installationId: payload.installationId,
    resellerId: payload.resellerId ?? null,
    planCode: payload.planCode,
    validUntil: payload.validUntil,
    gracePeriodDays: payload.gracePeriodDays,
  })
  return createHmac('sha256', secret).update(canonical).digest('hex')
}

export function verifyLicenseSignature(
  payload: LicensePayload,
  signature: string,
  secret: string,
): boolean {
  if (!signature || !secret) return false
  const expected = computeLicenseSignature(payload, secret)
  return signature === expected
}

export function evaluateLicenseValidity(
  payload: LicensePayload,
  now: Date = new Date(),
): LicenseValidationResult {
  const validUntilDate = new Date(payload.validUntil)
  if (Number.isNaN(validUntilDate.getTime())) {
    return {
      valid: false,
      inGracePeriod: false,
      daysRemaining: 0,
      reason: 'Data de validade da licença inválida.',
    }
  }

  const diffMs = validUntilDate.getTime() - now.getTime()
  const daysRemaining = Math.ceil(diffMs / (1000 * 60 * 60 * 24))

  if (daysRemaining > 0) {
    return {
      valid: true,
      inGracePeriod: false,
      daysRemaining,
    }
  }

  // Check grace period (offline tolerance without disrupting messaging)
  const gracePeriodDays = payload.gracePeriodDays ?? 14
  const graceLimitMs = validUntilDate.getTime() + gracePeriodDays * 24 * 60 * 60 * 1000

  if (now.getTime() <= graceLimitMs) {
    return {
      valid: true,
      inGracePeriod: true,
      daysRemaining: 0,
      reason: `Licença expirada. Em período de tolerância (${gracePeriodDays} dias). O atendimento permanece ativo.`,
    }
  }

  return {
    valid: false,
    inGracePeriod: false,
    daysRemaining,
    reason: 'Licença e período de tolerância expirados.',
  }
}
