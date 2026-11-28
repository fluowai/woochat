export interface PlatformPlanLimits {
  maxUsers: number;
  maxChannels: number;
  maxAutomations: number;
  maxContacts: number;
  maxAiTokensMonthly: number;
}

export interface PlatformPlanItem {
  id: string;
  code: string;
  name: string;
  description?: string;
  isActive?: boolean;
  limits?: PlatformPlanLimits;
}

export interface TenantUserItem {
  userId: string;
  fullName: string;
  email: string | null;
  role: string;
}

export interface TenantSubscriptionItem {
  planId: string;
  planCode: string;
  planName: string;
  status: string;
  currentPeriodStart: string;
  currentPeriodEnd: string;
}

export interface TenantItem {
  id: string;
  name: string;
  segment: string;
  resellerId: string | null;
  resellerName: string;
  isDirect: boolean;
  ownerUserId: string | null;
  ownerName: string;
  ownerEmail: string | null;
  users: TenantUserItem[];
  channelsCount: number;
  usersCount: number;
  subscription: TenantSubscriptionItem | null;
  createdAt: string;
  medicalClinicCommercialEnabled?: boolean;
}

export interface ResellerItem {
  id: string;
  name: string;
  slug: string;
  document?: string | null;
  contactEmail: string;
  status: 'active' | 'suspended' | 'trial';
  createdAt: string;
  membersCount: number;
  companiesCount: number;
  planId?: string | null;
  plan?: { id: string; code?: string; name: string } | null;
  subscriptionStatus?: string | null;
  subscriptionEndsAt?: string | null;
  notes?: string | null;
}

export const FALLBACK_PLANS: PlatformPlanItem[] = [
  {
    id: 'starter',
    code: 'starter',
    name: 'Woodesk Starter',
    description: 'Plano de entrada para pequenas operações.',
    limits: {
      maxUsers: 3,
      maxChannels: 1,
      maxAutomations: 5,
      maxContacts: 1000,
      maxAiTokensMonthly: 50000,
    },
  },
  {
    id: 'pro',
    code: 'pro',
    name: 'Woodesk Pro',
    description: 'Plano profissional com múltiplos canais e automações.',
    limits: {
      maxUsers: 10,
      maxChannels: 3,
      maxAutomations: 25,
      maxContacts: 10000,
      maxAiTokensMonthly: 250000,
    },
  },
  {
    id: 'enterprise',
    code: 'enterprise',
    name: 'Woodesk Enterprise',
    description: 'Operação corporativa com limites ampliados.',
    limits: {
      maxUsers: 50,
      maxChannels: 10,
      maxAutomations: 100,
      maxContacts: 100000,
      maxAiTokensMonthly: 1000000,
    },
  },
];

