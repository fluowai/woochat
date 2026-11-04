export interface LicensePayload {
  installationId: string
  resellerId?: string | null
  planCode: string
  validUntil: string
  gracePeriodDays: number
}

export interface LicenseValidationResult {
  valid: boolean
  inGracePeriod: boolean
  daysRemaining: number
  reason?: string
}
