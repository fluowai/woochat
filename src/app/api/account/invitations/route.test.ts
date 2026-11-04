import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';

const state = {
  subscription: null as Record<string, unknown> | null,
  memberCount: 2,
  inviteInserts: [] as Array<Record<string, unknown>>,
  auditRows: [] as Array<Record<string, unknown>>,
};

const mocks = vi.hoisted(() => ({
  requireRole: vi.fn(),
}));

vi.mock('@/lib/auth/account', () => ({
  requireRole: mocks.requireRole,
  toErrorResponse: vi.fn((err: unknown) =>
    Response.json(
      { error: err instanceof Error ? err.message : 'error' },
      { status: 500 },
    ),
  ),
}));

vi.mock('@/lib/flows/admin-client', () => ({
  supabaseAdmin: () => ({
    from: () => {
      const builder: Record<string, unknown> = {};
      const chain = () => builder;
      for (const method of ['select', 'eq']) builder[method] = vi.fn(chain);
      builder.insert = vi.fn((row: Record<string, unknown>) => {
        state.auditRows.push(row);
        return builder;
      });
      builder.then = (resolve: (value: unknown) => unknown) =>
        Promise.resolve({ data: null, error: null }).then(resolve);
      return builder;
    },
  }),
}));

import { POST } from './route';

function makeAccountClient(): SupabaseClient {
  const terminal = (table: string) => {
    if (table === 'subscriptions') return { data: state.subscription, error: null };
    if (table === 'profiles') return { count: state.memberCount, error: null };
    if (table === 'account_invitations') {
      return {
        data: {
          id: 'inv-1',
          role: 'agent',
          label: null,
          expires_at: '2026-10-20T00:00:00Z',
          created_at: '2026-10-16T00:00:00Z',
        },
        error: null,
      };
    }
    return { data: null, error: null };
  };

  const raw = {
    from: (table: string) => {
      const builder: Record<string, unknown> = {};
      const chain = () => builder;
      for (const method of ['select', 'eq', 'order', 'is', 'gt', 'limit']) {
        builder[method] = vi.fn(chain);
      }
      builder.insert = vi.fn((row: Record<string, unknown>) => {
        state.inviteInserts.push({ table, ...row });
        return builder;
      });
      builder.maybeSingle = vi.fn(async () => terminal(table));
      builder.single = vi.fn(async () => terminal(table));
      builder.then = (resolve: (value: unknown) => unknown) =>
        Promise.resolve(terminal(table)).then(resolve);
      return builder;
    },
  };

  return raw as unknown as SupabaseClient;
}

function subscriptionRow(status: string) {
  return {
    id: 'sub-1',
    account_id: 'acc-1',
    plan_id: 'plan-1',
    status,
    current_period_start: '2026-10-01T00:00:00Z',
    current_period_end: '2026-10-31T00:00:00Z',
    cancel_at_period_end: false,
    plans: {
      id: 'plan-1',
      code: 'starter',
      name: 'Starter',
      is_active: true,
      plan_limits: [
        {
          max_users: 3,
          max_channels: 1,
          max_automations: 5,
          max_contacts: 1000,
          max_ai_tokens_monthly: 50000,
        },
      ],
    },
  };
}

function inviteRequest() {
  return new Request('http://localhost/api/account/invitations', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ role: 'agent', label: 'Agente novo' }),
  });
}

beforeEach(() => {
  state.subscription = subscriptionRow('active');
  state.memberCount = 2;
  state.inviteInserts.length = 0;
  state.auditRows.length = 0;
  mocks.requireRole.mockReset();
  mocks.requireRole.mockResolvedValue({
    supabase: makeAccountClient(),
    userId: 'user-1',
    accountId: 'acc-1',
    role: 'admin',
    account: { id: 'acc-1', name: 'Acme' },
  });
});

describe('POST /api/account/invitations — plan enforcement', () => {
  it('creates the invitation while the account is under max_users', async () => {
    const response = await POST(inviteRequest());
    const json = (await response.json()) as Record<string, unknown>;

    expect(response.status).toBe(201);
    expect(json.token).toEqual(expect.any(String));
    expect(state.inviteInserts).toHaveLength(1);
    expect(state.auditRows).toHaveLength(0);
  });

  it('blocks with PLAN_LIMIT once max_users is reached', async () => {
    state.memberCount = 3;

    const response = await POST(inviteRequest());
    const json = (await response.json()) as { error: string; code: string };

    expect(response.status).toBe(402);
    expect(json.code).toBe('PLAN_LIMIT');
    expect(json.error).toContain('users');
    expect(state.inviteInserts).toHaveLength(0);
    expect(state.auditRows).toHaveLength(1);
    expect(state.auditRows[0]).toMatchObject({
      account_id: 'acc-1',
      actor_id: 'user-1',
      action: 'plan.limit_hit',
      details: { reason: 'quota', resource: 'users', current: 3, limit: 3 },
    });
  });

  it('blocks a suspended subscription regardless of usage', async () => {
    state.subscription = subscriptionRow('suspended');

    const response = await POST(inviteRequest());
    const json = (await response.json()) as { error: string; code: string };

    expect(response.status).toBe(403);
    expect(json.code).toBe('ACCOUNT_SUSPENDED');
    expect(state.inviteInserts).toHaveLength(0);
  });

  it('keeps working for accounts without a subscription', async () => {
    state.subscription = null;
    state.memberCount = 2;

    const response = await POST(inviteRequest());

    expect(response.status).toBe(201);
    expect(state.inviteInserts).toHaveLength(1);
  });
});
