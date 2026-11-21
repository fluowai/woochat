import { describe, expect, it } from 'vitest';
import { FeatureNotIncludedError, hasModule, requireModule } from './modules';

function fakeDb(
  rows: unknown[],
  subscription = { plan_id: 'plan-1', status: 'active' }
) {
  return {
    from(table: string) {
      const state = { table, filters: {} as Record<string, string> };
      return {
        select() {
          return this;
        },
        eq(key: string, value: string) {
          state.filters[key] = value;
          return this;
        },
        async maybeSingle() {
          return {
            data: table === 'subscriptions' ? subscription : null,
            error: null,
          };
        },
        async then(resolve: (value: unknown) => unknown) {
          return resolve({
            data: table === 'plan_modules' ? rows : [],
            error: null,
          });
        },
      };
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
