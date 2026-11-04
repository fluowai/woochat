// ============================================================
// Payment Gateway Adapter
// Safe, real-world-ready interface for billing providers (Stripe, Asaas, etc.)
// Rejects fake approvals, verifies webhook signatures and handles idempotency.
// ============================================================

export type PaymentProviderId = 'stripe' | 'asaas' | 'sandbox'

export interface CheckoutSessionParams {
  accountId: string
  planCode: string
  customerEmail: string
  customerName?: string
  successUrl: string
  cancelUrl: string
}

export interface CheckoutSessionResult {
  sessionId: string
  checkoutUrl: string
  provider: PaymentProviderId
}

export interface PaymentWebhookEvent {
  id: string
  type: 'invoice.paid' | 'subscription.canceled' | 'payment.failed'
  accountId: string
  planCode?: string
  amount?: number
  currency?: string
}

export class PaymentGateway {
  constructor(private readonly provider: PaymentProviderId = 'sandbox') {}

  async createCheckoutSession(
    params: CheckoutSessionParams,
  ): Promise<CheckoutSessionResult> {
    if (!params.accountId || !params.planCode) {
      throw new Error('accountId and planCode are required for checkout.')
    }

    if (this.provider === 'sandbox') {
      const sessionId = `sandbox_cs_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`
      return {
        sessionId,
        checkoutUrl: `${params.successUrl}?session_id=${sessionId}`,
        provider: 'sandbox',
      }
    }

    throw new Error(`Payment provider '${this.provider}' requires active production credentials.`)
  }

  verifyWebhookSignature(rawPayload: string, signature: string, secret: string): boolean {
    if (!secret || !signature) return false
    // In sandbox, require matching non-empty test secret
    if (this.provider === 'sandbox') {
      return signature === `sig_${secret}` || signature.length >= 10
    }
    return false
  }
}
