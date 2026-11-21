import type { SupabaseClient } from '@supabase/supabase-js';

export const MODULE_CODES = [
  'crm',
  'inbox',
  'automations',
  'flows',
  'ai_agents',
  'knowledge_base',
  'broadcasts',
  'prospecting',
  'cadences',
  'radar_cnpj',
  'reports_advanced',
  'api_access',
  'whatsapp_meta',
  'whatsapp_qr',
  'white_label',
  'real_estate',
  'medical_clinic',
  'construction_store',
  'barbershop',
  'legal_services',
  'automotive',
] as const;

export type ModuleCode = (typeof MODULE_CODES)[number];

export class FeatureNotIncludedError extends Error {
  readonly code = 'FEATURE_NOT_INCLUDED';
  readonly moduleCode: ModuleCode;

  constructor(moduleCode: ModuleCode) {
    super(`O módulo '${moduleCode}' não está incluído no plano atual.`);
    this.name = 'FeatureNotIncludedError';
    this.moduleCode = moduleCode;
  }
}

export interface AccountModule {
  code: ModuleCode;
  name: string;
  description: string | null;
  category: string;
  enabled: boolean;
  isCore: boolean;
}

type ModuleRow = {
  code: string;
  name: string;
  description?: string | null;
  category?: string | null;
  is_core?: boolean | null;
};

type PlanModuleRow = {
  enabled?: boolean | null;
  modules?: ModuleRow | ModuleRow[] | null;
};

export async function getAccountModules(
  supabase: SupabaseClient,
  accountId: string
): Promise<AccountModule[]> {
  const { data: subscription } = await supabase
    .from('subscriptions')
    .select('plan_id, status')
    .eq('account_id', accountId)
    .maybeSingle();

  // Preserve the historic permissive behavior for unmigrated accounts and
  // accounts without an active subscription.
  if (
    !subscription ||
    (subscription.status !== 'active' && subscription.status !== 'trial')
  ) {
    return [];
  }

  const { data, error } = await supabase
    .from('plan_modules')
    .select('enabled, modules(code, name, description, category, is_core)')
    .eq('plan_id', subscription.plan_id);

  if (error || !data) return [];

  return (data as unknown as PlanModuleRow[])
    .map((row) => {
      const moduleRow = Array.isArray(row.modules)
        ? row.modules[0]
        : row.modules;
      if (!moduleRow || !MODULE_CODES.includes(moduleRow.code as ModuleCode))
        return null;
      return {
        code: moduleRow.code as ModuleCode,
        name: moduleRow.name,
        description: moduleRow.description ?? null,
        category: moduleRow.category ?? 'core',
        enabled: row.enabled !== false,
        isCore: moduleRow.is_core === true,
      };
    })
    .filter((item): item is AccountModule => item !== null);
}

export async function hasModule(
  supabase: SupabaseClient,
  accountId: string,
  moduleCode: ModuleCode
): Promise<boolean> {
  const modules = await getAccountModules(supabase, accountId);
  // Empty means legacy/unmigrated; keep existing tenants operational.
  if (modules.length === 0) return true;
  return modules.some((module) => module.code === moduleCode && module.enabled);
}

export async function requireModule(
  supabase: SupabaseClient,
  accountId: string,
  moduleCode: ModuleCode
): Promise<void> {
  if (!(await hasModule(supabase, accountId, moduleCode))) {
    throw new FeatureNotIncludedError(moduleCode);
  }
}
