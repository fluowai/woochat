import { describe, expect, it, vi } from 'vitest';
import {
  applyNicheModules,
  FeatureNotIncludedError,
  getEffectiveAccountModules,
  hasModule,
  ModuleToggleError,
  requireModule,
  setAccountModuleEnabled,
} from './modules';

function fakeDb(
  rows: unknown[],
  subscription: { plan_id: string; status: string } | null = {
    plan_id: 'plan-1',
    status: 'active',
  },
  options: {
    modulesRows?: unknown[];
    accountModulesRows?: unknown[];
    onUpsert?: (table: string, payload: unknown) => void;
  } = {}
) {
  return {
    from(table: string) {
      const state = { table, filters: {} as Record<string, string> };
      const chain = {
        select() {
          return this;
        },
        eq(key: string, value: string) {
          state.filters[key] = value;
          return this;
        },
        order() {
          return this;
        },
        async maybeSingle() {
          return {
            data: table === 'subscriptions' ? subscription : null,
            error: null,
          };
        },
        async upsert(payload: unknown) {
          options.onUpsert?.(table, payload);
          return { data: null, error: null };
        },
        async then(resolve: (value: unknown) => unknown) {
          if (table === 'plan_modules') {
            return resolve({ data: rows, error: null });
          }
          if (table === 'modules') {
            return resolve({ data: options.modulesRows ?? [], error: null });
          }
          if (table === 'account_modules') {
            let result = options.accountModulesRows ?? [];
            if (state.filters.source) {
              result = (result as Array<{ source?: string }>).filter(
                (r) => r.source === state.filters.source
              );
            }
            return resolve({ data: result, error: null });
          }
          return resolve({ data: [], error: null });
        },
      };
      return chain;
    },
  } as never;
}

describe('plan modules', () => {
  it('allows legacy accounts when module configuration is unavailable', async () => {
    expect(await hasModule(fakeDb([]), 'account-1', 'ai_agents')).toBe(true);
  });

  it('denies a configured module that is disabled', async () => {
    const db = fakeDb([
      {
        enabled: false,
        modules: { code: 'ai_agents', name: 'Agentes', is_core: false },
      },
    ]);
    await expect(
      requireModule(db, 'account-1', 'ai_agents')
    ).rejects.toBeInstanceOf(FeatureNotIncludedError);
  });
});

describe('effective account modules (plan + niche)', () => {
  it('keeps all entitled modules active for legacy accounts with no account_modules rows', async () => {
    const db = fakeDb(
      [
        {
          enabled: false,
          modules: { code: 'radar_cnpj', name: 'Radar CNPJ', is_core: false },
        },
        {
          enabled: true,
          modules: { code: 'prospecting', name: 'Prospecção B2B', is_core: false },
        },
      ],
      { plan_id: 'plan-1', status: 'active' },
      { accountModulesRows: [] }
    );

    const effective = await getEffectiveAccountModules(db, 'acc-legacy');
    const radar = effective.find((m) => m.code === 'radar_cnpj');
    const prospecting = effective.find((m) => m.code === 'prospecting');

    expect(radar?.entitledByPlan).toBe(false);
    expect(radar?.effectiveEnabled).toBe(false);
    expect(prospecting?.entitledByPlan).toBe(true);
    expect(prospecting?.enabledByAccount).toBe(true);
    expect(prospecting?.effectiveEnabled).toBe(true);
    expect(prospecting?.source).toBe('legacy');
  });

  it('intersects plan_modules with account_modules overrides', async () => {
    const db = fakeDb(
      [
        {
          enabled: true,
          modules: { code: 'prospecting', name: 'Prospecção B2B', is_core: false },
        },
        {
          enabled: true,
          modules: { code: 'ai_agents', name: 'Agentes de IA', is_core: false },
        },
      ],
      { plan_id: 'plan-1', status: 'active' },
      {
        accountModulesRows: [
          { module_code: 'prospecting', enabled: false, source: 'preset' },
          { module_code: 'ai_agents', enabled: true, source: 'preset' },
        ],
      }
    );

    const effective = await getEffectiveAccountModules(db, 'acc-niche');
    expect(effective.find((m) => m.code === 'prospecting')?.effectiveEnabled).toBe(false);
    expect(effective.find((m) => m.code === 'ai_agents')?.effectiveEnabled).toBe(true);
    expect(effective.find((m) => m.code === 'crm')?.effectiveEnabled).toBe(true);
  });

  it('blocks disabling core modules and blocks enabling unentitled modules', async () => {
    const db = fakeDb([
      {
        enabled: false,
        modules: { code: 'radar_cnpj', name: 'Radar CNPJ', is_core: false },
      },
    ]);

    await expect(
      setAccountModuleEnabled(db, 'acc-1', 'crm', false)
    ).rejects.toBeInstanceOf(ModuleToggleError);

    await expect(
      setAccountModuleEnabled(db, 'acc-1', 'radar_cnpj', true)
    ).rejects.toBeInstanceOf(ModuleToggleError);
  });

  it('applies niche preset while optionally preserving manual overrides', async () => {
    const upsertSpy = vi.fn();
    const db = fakeDb([], null, {
      modulesRows: [
        { code: 'crm', is_core: true },
        { code: 'prospecting', is_core: false },
        { code: 'real_estate', is_core: false },
      ],
      accountModulesRows: [
        { module_code: 'prospecting', enabled: true, source: 'manual' },
      ],
      onUpsert: upsertSpy,
    });

    await applyNicheModules(db, 'acc-1', 'imobiliarias', { preserveManual: true });
    expect(upsertSpy).toHaveBeenCalledTimes(1);
    const [, rows] = upsertSpy.mock.calls[0] as [string, Array<{ module_code: string; enabled: boolean }>];
    expect(rows.map((r) => r.module_code)).toEqual(['crm', 'real_estate']);
    expect(rows.find((r) => r.module_code === 'real_estate')?.enabled).toBe(true);
  });
});
