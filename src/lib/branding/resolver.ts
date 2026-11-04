import { BRAND } from '@/lib/brand'

export interface CustomBrandInput {
  brandName?: string | null
  shortName?: string | null
  logoUrl?: string | null
  faviconUrl?: string | null
  primaryColor?: string | null
  customDomain?: string | null
}

export interface ResolvedBrand {
  name: string
  shortName: string
  org: string
  logoUrl?: string | null
  faviconUrl?: string | null
  primaryColor: string
  customDomain?: string | null
  pageTitle: string
}

export function resolveBrandIdentity(custom?: CustomBrandInput | null): ResolvedBrand {
  const name = custom?.brandName?.trim() || BRAND.name
  const shortName = custom?.shortName?.trim() || BRAND.shortName
  const primaryColor = custom?.primaryColor?.trim() || '#FF6A00'

  return {
    name,
    shortName,
    org: BRAND.org,
    logoUrl: custom?.logoUrl ?? null,
    faviconUrl: custom?.faviconUrl ?? null,
    primaryColor,
    customDomain: custom?.customDomain ?? null,
    pageTitle: `${name}`,
  }
}
