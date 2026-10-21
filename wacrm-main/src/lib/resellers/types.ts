export type ResellerStatus = 'active' | 'suspended' | 'trial'

export type ResellerRole = 'super_admin' | 'support'

export interface Reseller {
  id: string
  name: string
  slug: string
  document?: string | null
  contactEmail: string
  status: ResellerStatus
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
}
