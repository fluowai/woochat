import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';

const auditRows: Array<Record<string, unknown>> = [];
const stackLicenseRows: Array<Record<string, unknown>> = [];

const scenario = {
  subscription: null as Record<string, unknown> | null,
  profileCount: 2,
  contactCount: 0,
};

function adminTable(table: string) {
  const builder: Record<string, unknown> = {};
  const chain = () => builder;
  for (const method of ['select', 'eq', 'order', 'insert']) {
    builder[method] = vi.fn((row?: Record<string, unknown>) => {
      if (method === 'insert' && table === 'audit_log' && row) auditRows.push(row);
      return builder;
    });
  }
  builder.maybeSingle = vi.fn(async () => ({ data: null, error: null }));
  builder.then = (resolve: (value: unknown) => unknown) =>
    resolve(
      table === 'stack_licenses'
        ? { data: stackLicenseRows, error: null }
        : { data: null, error: null },
    );
  return builder;
}

vi.mock('@/lib/flows/admin-client', () => ({
  supabaseAdmin: () => ({
    from: (table: string) => adminTable(table),
  }),
}));

import {
  EnforcementError,
  enforceAccountOperational,
  enforcementErrorResponse,
  enforcePlanLimit,
  enforceProvisioning,
  isEnforcementError,
} from './enforce';
import { ProvisioningError } from './provisioning';

function userClient(): SupabaseClient {
  const terminal = (table: string) => {
    if (table === 'subscriptions') return { data: scenario.subscription, error: null };
    if (table === 'profiles') return { count: scenario.profileCount, error: null };
    if (table === 'contacts') return { count: scenario.contactCount, error: null };
    return { data: null, error: null };
  };

  const raw = {
    from: (table: string) => {
      const builder: Record<string, unknown> = {};
      const chain = () => builder;
      for (const method of ['select', 'eq', 'order', 'limit', 'in', 'or']) {
        builder[method] = vi.fn(chain);
      }
      builder.maybeSingle = vi.fn(async () => terminal(table));
      builder.single = vi.fn(async () => terminal(table));
      builder.then = (resolve: (value: unknown) => unknown) =>
        Promise.resolve(terminal(table)).then(resolve);
      return builder;
    },
  };

  return raw as unknown as SupabaseClient;
}

function subscriptionRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 'sub-1',
    account_id: 'acc-1',
    plan_id: 'plan-1',
    status: 'active',
    current_period_start: '2026-10-01T00:00:00Z',
    current_period_end: '2026-10-31T00:00:00Z',
    cancel_at_period_end: false,
    plans: {
      id: 'plan-1',
      code: 'pro',
      name: 'Pro',
      is_active: true,
      plan_limits: [
        {
          max_users: 3,
          max_channels: 1,
          max_automations: 5,
          max_contacts: 100,
          max_ai_tokens_monthly: 1000,
        },
      ],
    },
    ...overrides,
  };
}

function licenseRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 'lic-1',
    status: 'active',
    valid_until: new Date(Date.now() + 86_400_000).toISOString(),
    grace_period_days: 0,
    ...overrides,
  };
}

async function catchError(fn: () => Promise<unknown>): Promise<unknown> {
  try {
    await fn();
    return null;
  } catch (err) {
    return err;
  }
}

beforeEach(() => {
  auditRows.length = 0;
  stackLicenseRows.length = 0;
  scenario.subscription = null;
  scenario.profileCount = 2;
  scenario.contactCount = 0;
});

describe('enforcePlanLimit — quota', () => {
  it('throws PLAN_LIMIT (402) with resource, current and limit', async () => {
    scenario.subscription = subscriptionRow();
    scenario.contactCount = 100;

    const err = await catchError(() =>
      enforcePlanLimit('acc-1', {
        supabase: userClient(),
        metric: 'contacts',
        actorId: 'user-1',
      }),
    );

    expect(err).toBeInstanceOf(EnforcementError);
    const enforcement = err as EnforcementError;
    expect(enforcement.code).toBe('PLAN_LIMIT');
    expect(enforcement.status).toBe(402);
    expect(enforcement.message).toContain('contacts');
    expect(enforcement.message).toContain('100');
    expect(enforcement.details).toMatchObject({
      resource: 'contacts',
      current: 100,
      limit: 100,
    });

    expect(auditRows).toHaveLength(1);
    expect(auditRows[0]).toMatchObject({
      account_id: 'acc-1',
      actor_id: 'user-1',
      action: 'plan.limit_hit',
      target_type: 'subscription',
      details: { reason: 'quota', resource: 'contacts', current: 100, limit: 100 },
    });
  });

  it('accepts the checkResourceLimit tuple form', async () => {
    scenario.subscription = subscriptionRow();

    await expect(
      enforcePlanLimit('acc-1', [userClient(), 'acc-1', 'contacts', 99]),
    ).resolves.toBeUndefined();
    expect(auditRows).toHaveLength(0);
  });

  it('keeps accounts on an active or trial plan working', async () => {
    scenario.subscription = subscriptionRow({ status: 'trial' });

    await expect(
      enforcePlanLimit('acc-1', {
        supabase: userClient(),
        metric: 'contacts',
        customCount: 1,
      }),
    ).resolves.toBeUndefined();
    expect(auditRows).toHaveLength(0);
  });
});

describe('enforcePlanLimit — subscription semantics', () => {
  it('throws ACCOUNT_SUSPENDED (403) for a non-operational status', async () => {
    scenario.subscription = subscriptionRow({ status: 'suspended' });

    const err = await catchError(() =>
      enforcePlanLimit('acc-1', { supabase: userClient(), metric: 'contacts' }),
    );

    expect(err).toBeInstanceOf(EnforcementError);
    const enforcement = err as EnforcementError;
    expect(enforcement.code).toBe('ACCOUNT_SUSPENDED');
    expect(enforcement.status).toBe(403);
    expect(enforcement.message).toContain('suspended');

    expect(auditRows).toHaveLength(1);
    expect(auditRows[0]).toMatchObject({
      action: 'plan.limit_hit',
      details: { reason: 'subscription_status', status: 'suspended' },
    });
  });

  it('throws NO_SUBSCRIPTION (403) only when the caller opts in', async () => {
    scenario.subscription = null;

    const err = await catchError(() =>
      enforcePlanLimit('acc-1', {
        supabase: userClient(),
        metric: 'contacts',
        requireSubscription: true,
      }),
    );

    expect(err).toBeInstanceOf(EnforcementError);
    expect((err as EnforcementError).code).toBe('NO_SUBSCRIPTION');
    expect((err as EnforcementError).status).toBe(403);
    expect(auditRows[0]).toMatchObject({
      action: 'plan.limit_hit',
      details: { reason: 'missing_subscription' },
    });
  });

  it('permits accounts without a subscription (isAccountOperational default)', async () => {
    scenario.subscription = null;

    await expect(
      enforcePlanLimit('acc-1', {
        supabase: userClient(),
        metric: 'contacts',
        customCount: 10,
      }),
    ).resolves.toBeUndefined();
    expect(auditRows).toHaveLength(0);
  });

  it('still applies the fallback limits to accounts without a subscription', async () => {
    scenario.subscription = null;

    const err = await catchError(() =>
      enforcePlanLimit('acc-1', {
        supabase: userClient(),
        metric: 'contacts',
        customCount: 1000,
      }),
    );

    expect(err).toBeInstanceOf(EnforcementError);
    expect((err as EnforcementError).code).toBe('PLAN_LIMIT');
    expect((err as EnforcementError).details).toMatchObject({
      current: 1000,
      limit: 1000,
    });
  });
});

describe('enforceAccountOperational', () => {
  it('resolves with the subscription for an active account', async () => {
    scenario.subscription = subscriptionRow();

    const sub = await enforceAccountOperational(userClient(), 'acc-1');
    expect(sub?.status).toBe('active');
    expect(auditRows).toHaveLength(0);
  });

  it('resolves to null without a subscription instead of throwing', async () => {
    scenario.subscription = null;

    await expect(enforceAccountOperational(userClient(), 'acc-1')).resolves.toBeNull();
    expect(auditRows).toHaveLength(0);
  });

  it('throws ACCOUNT_SUSPENDED for a canceled account', async () => {
    scenario.subscription = subscriptionRow({ status: 'canceled' });

    const err = await catchError(() => enforceAccountOperational(userClient(), 'acc-1'));
    expect((err as EnforcementError).code).toBe('ACCOUNT_SUSPENDED');
    expect(auditRows).toHaveLength(1);
  });
});

describe('enforceProvisioning', () => {
  it('resolves and audits nothing while the reseller holds an active license', async () => {
    stackLicenseRows.push(licenseRow());

    await expect(enforceProvisioning('res-1', 'user-1')).resolves.toBeUndefined();
    expect(auditRows).toHaveLength(0);
  });

  it('throws LICENSE_REQUIRED and records the blocked provisioning', async () => {
    const err = await catchError(() => enforceProvisioning('res-1', 'user-1'));

    expect(err).toBeInstanceOf(ProvisioningError);
    const provisioning = err as ProvisioningError;
    expect(provisioning.code).toBe('LICENSE_REQUIRED');
    expect(provisioning.status).toBe(403);

    expect(auditRows).toHaveLength(1);
    expect(auditRows[0]).toMatchObject({
      action: 'provisioning.blocked',
      target_type: 'reseller',
      target_id: 'res-1',
      actor_id: 'user-1',
      details: { code: 'LICENSE_REQUIRED' },
    });
  });

  it('throws LICENSE_REVOKED when every license was revoked', async () => {
    stackLicenseRows.push(licenseRow({ status: 'revoked' }));

    const err = await catchError(() => enforceProvisioning('res-1'));

    expect(err).toBeInstanceOf(ProvisioningError);
    expect((err as ProvisioningError).code).toBe('LICENSE_REVOKED');
    expect(auditRows[0]).toMatchObject({
      action: 'provisioning.blocked',
      details: { code: 'LICENSE_REVOKED' },
    });
  });
});

describe('enforcement error mapping', () => {
  it('recognizes both enforcement error classes', async () => {
    scenario.subscription = subscriptionRow({ status: 'suspended' });

    const planErr = await catchError(() =>
      enforcePlanLimit('acc-1', { supabase: userClient(), metric: 'contacts' }),
    );
    const provisionErr = await catchError(() => enforceProvisioning(''));

    expect(isEnforcementError(planErr)).toBe(true);
    expect(isEnforcementError(provisionErr)).toBe(true);
    expect(isEnforcementError(new Error('boom'))).toBe(false);
  });

  it('maps an enforcement error to the dashboard envelope', async () => {
    scenario.subscription = subscriptionRow();
    scenario.contactCount = 100;

    const planErr = (await catchError(() =>
      enforcePlanLimit('acc-1', { supabase: userClient(), metric: 'contacts' }),
    )) as EnforcementError;

    const response = enforcementErrorResponse(planErr);
    expect(response.status).toBe(402);
    const body = (await response.json()) as { error: string; code: string };
    expect(body.code).toBe('PLAN_LIMIT');
    expect(body.error).toContain('contacts');
  });
});
