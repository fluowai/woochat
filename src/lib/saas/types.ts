export type SubscriptionStatus =
  | 'active'
  | 'trial'
  | 'past_due'
  | 'suspended'
  | 'canceled'

export interface PlanLimits {
  maxUsers: number
  maxChannels: number
  maxAutomations: number
  maxContacts: number
  maxAiTokensMonthly: number
}

export interface Plan {
  id: string
  code: string
  name: string
  description?: string | null
  isActive: boolean
  limits?: PlanLimits
}

export interface Subscription {
  id: string
  accountId: string
  planId: string
  status: SubscriptionStatus
  currentPeriodStart: string
  currentPeriodEnd: string
  cancelAtPeriodEnd: boolean
  plan?: Plan
}

export type UsageMetric =
  | 'users'
  | 'channels'
  | 'automations'
  | 'contacts'
  | 'ai_tokens'

export interface UsageQuotaCheck {
  allowed: boolean
  current: number
  limit: number
  metric: UsageMetric
  reason?: string
}
