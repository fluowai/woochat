import { describe, it, expect } from 'vitest'
import { evaluateQuota } from './limits'
import { isAccountOperational } from './subscriptions'
import { PaymentGateway } from './gateway'

describe('SaaS Quotas and Limits', () => {
  it('allows action when current usage is below limit', () => {
    const check = evaluateQuota(2, 5, 'users')
    expect(check.allowed).toBe(true)
    expect(check.current).toBe(2)
    expect(check.limit).toBe(5)
    expect(check.reason).toBeUndefined()
  })

  it('blocks action when current usage reaches or exceeds limit', () => {
    const check = evaluateQuota(5, 5, 'users')
    expect(check.allowed).toBe(false)
    expect(check.reason).toContain('Limite do plano atingido para users')
  })

  it('determines account operational status accurately', () => {
    expect(isAccountOperational('active')).toBe(true)
    expect(isAccountOperational('trial')).toBe(true)
    expect(isAccountOperational('suspended')).toBe(false)
    expect(isAccountOperational('canceled')).toBe(false)
    expect(isAccountOperational('past_due')).toBe(false)
  })

  it('sandbox payment gateway generates checkout session and verifies signatures', async () => {
    const gateway = new PaymentGateway('sandbox')
    const session = await gateway.createCheckoutSession({
      accountId: 'acc-123',
      planCode: 'pro',
      customerEmail: 'test@example.com',
      successUrl: 'https://woodesk.example/success',
      cancelUrl: 'https://woodesk.example/cancel',
    })

    expect(session.provider).toBe('sandbox')
    expect(session.sessionId).toContain('sandbox_cs_')
    expect(session.checkoutUrl).toContain('https://woodesk.example/success')

    expect(gateway.verifyWebhookSignature('payload', 'sig_test_secret', 'test_secret')).toBe(true)
    expect(gateway.verifyWebhookSignature('payload', 'any_long_signature', 'test_secret')).toBe(false)
    expect(gateway.verifyWebhookSignature('payload', '', 'test_secret')).toBe(false)
    expect(gateway.verifyWebhookSignature('payload', 'sig_test_secret', '')).toBe(false)
  })
})
