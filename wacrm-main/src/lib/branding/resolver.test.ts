import { describe, it, expect } from 'vitest'
import { resolveBrandIdentity } from './resolver'
import { BRAND } from '@/lib/brand'

describe('Brand identity resolver', () => {
  it('falls back to build-time Woodesk defaults when no custom override is provided', () => {
    const resolved = resolveBrandIdentity(null)
    expect(resolved.name).toBe(BRAND.name)
    expect(resolved.shortName).toBe(BRAND.shortName)
    expect(resolved.primaryColor).toBe('#FF6A00')
  })

  it('applies custom white label brand overrides accurately', () => {
    const resolved = resolveBrandIdentity({
      brandName: 'Nexus Imóveis CRM',
      shortName: 'Nexus CRM',
      primaryColor: '#059669',
      logoUrl: 'https://nexus.test/logo.png',
      customDomain: 'crm.nexusimoveis.com.br',
    })

    expect(resolved.name).toBe('Nexus Imóveis CRM')
    expect(resolved.shortName).toBe('Nexus CRM')
    expect(resolved.primaryColor).toBe('#059669')
    expect(resolved.logoUrl).toBe('https://nexus.test/logo.png')
    expect(resolved.customDomain).toBe('crm.nexusimoveis.com.br')
  })
})
