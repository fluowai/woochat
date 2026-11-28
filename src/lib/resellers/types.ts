export type ResellerStatus = 'active' | 'suspended' | 'trial'

export type ResellerRole = 'super_admin' | 'support'

export interface ResellerBranding {
  brand_name?: string | null;
  brand_short?: string | null;
  tagline?: string | null;
  logo_url?: string | null;
  logo_dark_url?: string | null;
  favicon_url?: string | null;
  primary_color?: string | null;
  theme_preset?: string | null;
  support_url?: string | null;
  terms_url?: string | null;
  onboarding_completed?: boolean;
}

export interface Reseller {
  id: string
  name: string
  slug: string
  document?: string | null
  contactEmail: string
  status: ResellerStatus
  branding?: ResellerBranding | null
  createdAt: string
}

export interface ResellerMember {
  id: string
  resellerId: string
  userId: string
  role: ResellerRole
  createdAt: string
}

export interface ResellerManagedCompany {
  id: string
  name: string
  segment: string
  createdAt: string
  usersCount?: number
  channelsCount?: number
  subscriptionStatus?: string
  medicalClinicCommercialEnabled?: boolean
}
