import { describe, it, expect } from 'vitest'
import {
  computeLicenseSignature,
  verifyLicenseSignature,
  evaluateLicenseValidity,
} from './validator'
import type { LicensePayload } from './types'

describe('License validator', () => {
  const secret = 'wootech_master_licensing_key_secret_123'
  const validPayload: LicensePayload = {
    installationId: 'inst_abc123',
    resellerId: 'res_alpha',
    planCode: 'enterprise',
    validUntil: '2026-12-31T23:59:59Z',
    gracePeriodDays: 14,
  }

  it('computes and verifies authentic license signatures', () => {
    const signature = computeLicenseSignature(validPayload, secret)
    expect(signature).toHaveLength(64)
    expect(verifyLicenseSignature(validPayload, signature, secret)).toBe(true)
    expect(verifyLicenseSignature(validPayload, 'tampered_signature', secret)).toBe(false)
  })

  it('evaluates active license as valid with positive days remaining', () => {
    const fixedNow = new Date('2026-10-12T00:00:00Z')
    const result = evaluateLicenseValidity(validPayload, fixedNow)
    expect(result.valid).toBe(true)
    expect(result.inGracePeriod).toBe(false)
    expect(result.daysRemaining).toBeGreaterThan(0)
  })

  it('enters grace period when license just expired but within grace days', () => {
    const expiredPayload: LicensePayload = {
      ...validPayload,
      validUntil: '2026-10-10T00:00:00Z',
      gracePeriodDays: 14,
    }
    const fixedNow = new Date('2026-10-12T00:00:00Z') // 2 days past expiration
    const result = evaluateLicenseValidity(expiredPayload, fixedNow)
    expect(result.valid).toBe(true)
    expect(result.inGracePeriod).toBe(true)
    expect(result.reason).toContain('período de tolerância')
  })

  it('fails completely when grace period is also exhausted', () => {
    const expiredPayload: LicensePayload = {
      ...validPayload,
      validUntil: '2026-09-01T00:00:00Z',
      gracePeriodDays: 14,
    }
    const fixedNow = new Date('2026-10-12T00:00:00Z')
    const result = evaluateLicenseValidity(expiredPayload, fixedNow)
    expect(result.valid).toBe(false)
    expect(result.inGracePeriod).toBe(false)
    expect(result.reason).toContain('expirados')
  })
})
