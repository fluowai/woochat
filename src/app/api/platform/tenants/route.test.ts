import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ForbiddenError } from '@/lib/auth/account';

const mocks = vi.hoisted(() => ({
  requirePlatformRole: vi.fn(),
  assignPlanToAccount: vi.fn(),
  applyNicheModules: vi.fn(),
  seedSegmentResources: vi.fn(),
  createUser: vi.fn(),
  deleteUser: vi.fn(),
  accountsData: [] as Array<Record<string, unknown>>,
  profilesData: [] as Array<Record<string, unknown>>,
  channelsData: [] as Array<Record<string, unknown>>,
  subscriptionsData: [] as Array<Record<string, unknown>>,
  accountModulesData: [] as Array<Record<string, unknown>>,
  planRow: { id: 'plan-pro', code: 'pro', name: 'Woodesk Pro' } as Record<string, unknown> | null,
  existingProfileRow: null as Record<string, unknown> | null,
  singleAccountRow: { id: 'acc-1', name: 'Cliente Direto' } as Record<string, unknown> | null,
  triggerProfileRow: { account_id: 'acc-new' } as Record<string, unknown> | null,
  accountUpdate: vi.fn(),
  profileUpdate: vi.fn(),
  auditInsert: vi.fn(),
}));

vi.mock('@/lib/saas/platform-access', () => ({
  requirePlatformRole: mocks.requirePlatformRole,
}));

vi.mock('@/lib/saas/subscriptions', () => ({
  assignPlanToAccount: mocks.assignPlanToAccount,
}));

vi.mock('@/lib/saas/modules', () => ({
  applyNicheModules: mocks.applyNicheModules,
}));

vi.mock('@/lib/segments/seeding', () => ({
  seedSegmentResources: mocks.seedSegmentResources,
}));

vi.mock('@/lib/resellers/admin-client', () => ({
  resellerAdminClient: () => ({
    auth: {
      admin: {
        createUser: mocks.createUser,
        deleteUser: mocks.deleteUser,
      },
    },
    from: (table: string) => {
      if (table === 'accounts') {
        return {
          select: () => ({
            order: async () => ({
              data: mocks.accountsData,
              error: null,
            }),
            eq: () => ({
              maybeSingle: async () => ({
                data: mocks.singleAccountRow,
                error: null,
              }),
            }),
          }),
          update: (values: Record<string, unknown>) => {
            mocks.accountUpdate(values);
            return {
              eq: () => ({
                select: () => ({
                  single: async () => ({
                    data: { id: 'acc-new', created_at: '2026-11-11T10:00:00Z' },
                    error: null,
                  }),
                }),
              }),
            };
          },
          insert: () => ({
            select: () => ({
              single: async () => ({
                data: { id: 'acc-fallback', created_at: '2026-11-11T10:00:00Z' },
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === 'profiles') {
        return {
          select: () => ({
            // When called directly (GET)
            then: (resolve: (val: unknown) => void) =>
              resolve({ data: mocks.profilesData, error: null }),
            eq: (col: string) => ({
              maybeSingle: async () => ({
                data: col === 'email' ? mocks.existingProfileRow : mocks.triggerProfileRow,
                error: null,
              }),
            }),
          }),
          update: (values: Record<string, unknown>) => {
            mocks.profileUpdate(values);
            return {
              eq: async () => ({ error: null }),
            };
          },
          insert: async () => ({ error: null }),
        };
      }
      if (table === 'whatsapp_channels') {
        return {
          select: async () => ({
            data: mocks.channelsData,
            error: null,
          }),
        };
      }
      if (table === 'subscriptions') {
        return {
          select: async () => ({
            data: mocks.subscriptionsData,
            error: null,
          }),
        };
      }
      if (table === 'account_modules') {
        return {
          select: () => ({
            eq: async () => ({
              data: mocks.accountModulesData,
              error: null,
            }),
          }),
        };
      }
      if (table === 'plans') {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: mocks.planRow,
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === 'audit_log') {
        return {
          insert: async (payload: unknown) => {
            mocks.auditInsert(payload);
            return { error: null };
          },
        };
      }
      return {
        select: async () => ({ data: [], error: null }),
      };
    },
  }),
}));

const { GET, POST, PATCH } = await import('./route');

describe('/api/platform/tenants', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requirePlatformRole.mockResolvedValue({ userId: 'mega-1' });
    mocks.assignPlanToAccount.mockResolvedValue(true);
    mocks.seedSegmentResources.mockResolvedValue({ legacy: false });
    mocks.planRow = { id: 'plan-pro', code: 'pro', name: 'Woodesk Pro' };
    mocks.existingProfileRow = null;
    mocks.singleAccountRow = { id: 'acc-1', name: 'Cliente Direto' };
    mocks.triggerProfileRow = { account_id: 'acc-new' };
    mocks.createUser.mockResolvedValue({
      data: { user: { id: 'user-new-1' } },
      error: null,
    });
    mocks.accountsData = [
      {
        id: 'acc-direct',
        name: 'Imobiliária Direta',
        owner_user_id: 'u-1',
        segment: 'imobiliarias',
        created_at: '2026-11-01T12:00:00Z',
        reseller_id: null,
        resellers: null,
      },
      {
        id: 'acc-reseller',
        name: 'Cliente da Revenda',
        owner_user_id: 'u-2',
        segment: 'generico',
        created_at: '2026-11-02T12:00:00Z',
        reseller_id: 'res-1',
        resellers: { name: 'Parceiro Alpha' },
      },
    ];
    mocks.profilesData = [
      {
        account_id: 'acc-direct',
        user_id: 'u-1',
        full_name: 'Ana Direta',
        email: 'ana@direta.com',
        account_role: 'owner',
      },
      {
        account_id: 'acc-reseller',
        user_id: 'u-2',
        full_name: 'Carlos Revenda',
        email: 'carlos@revenda.com',
        account_role: 'owner',
      },
    ];
    mocks.channelsData = [{ account_id: 'acc-direct' }];
    mocks.subscriptionsData = [
      {
        account_id: 'acc-direct',
        plan_id: 'plan-pro',
        status: 'active',
        current_period_start: '2026-11-01T00:00:00Z',
        current_period_end: '2026-12-01T00:00:00Z',
        plans: { id: 'plan-pro', code: 'pro', name: 'Woodesk Pro' },
      },
    ];
  });

  describe('GET', () => {
    it('returns 403 when caller is not mega_admin', async () => {
      mocks.requirePlatformRole.mockRejectedValue(new ForbiddenError('Acesso restrito'));
      const res = await GET();
      expect(res.status).toBe(403);
    });

    it('returns direct and reseller accounts with owner details and subscription', async () => {
      const res = await GET();
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.tenants).toHaveLength(2);

      const direct = json.tenants[0];
      expect(direct.isDirect).toBe(true);
      expect(direct.ownerName).toBe('Ana Direta');
      expect(direct.ownerEmail).toBe('ana@direta.com');
      expect(direct.channelsCount).toBe(1);
      expect(direct.usersCount).toBe(1);
      expect(direct.subscription.planCode).toBe('pro');
      expect(direct.subscription.planName).toBe('Woodesk Pro');

      const reseller = json.tenants[1];
      expect(reseller.isDirect).toBe(false);
      expect(reseller.resellerName).toBe('Parceiro Alpha');
      expect(reseller.subscription).toBeNull();
    });
  });

  describe('POST', () => {
    it('rejects missing required fields', async () => {
      const req = new Request('http://localhost/api/platform/tenants', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fullName: '', email: '' }),
      });

      const res = await POST(req);
      expect(res.status).toBe(400);
    });

    it('rejects duplicate email with 409', async () => {
      mocks.existingProfileRow = { user_id: 'existing-1' };

      const req = new Request('http://localhost/api/platform/tenants', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: 'Maria Silva',
          email: 'maria@empresa.com',
          password: 'password123',
          planCode: 'pro',
        }),
      });

      const res = await POST(req);
      expect(res.status).toBe(409);
      expect(mocks.createUser).not.toHaveBeenCalled();
    });

    it('creates direct normal user without reseller and assigns sold plan', async () => {
      const req = new Request('http://localhost/api/platform/tenants', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: 'Maria Silva',
          email: 'maria@empresa.com',
          password: 'password123',
          companyName: 'Silva Consultoria',
          segment: 'servicos',
          planCode: 'pro',
          subscriptionStatus: 'active',
          periodDays: 90,
        }),
      });

      const res = await POST(req);
      expect(res.status).toBe(201);
      const json = await res.json();

      expect(json.success).toBe(true);
      expect(json.tenant.isDirect).toBe(true);
      expect(json.tenant.resellerId).toBeNull();
      expect(json.tenant.ownerEmail).toBe('maria@empresa.com');
      expect(json.tenant.subscription.planCode).toBe('pro');

      expect(mocks.createUser).toHaveBeenCalledWith({
        email: 'maria@empresa.com',
        password: 'password123',
        email_confirm: true,
        user_metadata: { full_name: 'Maria Silva' },
      });
      expect(mocks.accountUpdate).toHaveBeenCalledWith({
        name: 'Silva Consultoria',
        segment: 'servicos',
        reseller_id: null,
        onboarding_completed_at: expect.any(String),
      });
      expect(mocks.seedSegmentResources).toHaveBeenCalled();
      expect(mocks.applyNicheModules).toHaveBeenCalledWith(
        expect.anything(),
        'acc-new',
        'servicos',
        { source: 'preset' }
      );
      expect(mocks.assignPlanToAccount).toHaveBeenCalledWith(
        expect.anything(),
        'acc-new',
        'pro',
        'active',
        90
      );
      expect(mocks.auditInsert).toHaveBeenCalledWith(
        expect.objectContaining({
          actor_id: 'mega-1',
          actor_role: 'mega_admin',
          action: 'platform.direct_user_created',
        })
      );
    });
  });

  describe('PATCH', () => {
    it('updates plan and status for an existing account', async () => {
      const req = new Request('http://localhost/api/platform/tenants', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          accountId: 'acc-1',
          planCode: 'pro',
          status: 'active',
          periodDays: 365,
        }),
      });

      const res = await PATCH(req);
      expect(res.status).toBe(200);
      expect(mocks.assignPlanToAccount).toHaveBeenCalledWith(
        expect.anything(),
        'acc-1',
        'pro',
        'active',
        365
      );
      expect(mocks.auditInsert).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'platform.subscription_updated',
          target_id: 'acc-1',
        })
      );
    });

    it('returns 404 if target account does not exist', async () => {
      mocks.singleAccountRow = null;
      const req = new Request('http://localhost/api/platform/tenants', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          accountId: 'missing-acc',
          planCode: 'pro',
          status: 'active',
        }),
      });

      const res = await PATCH(req);
      expect(res.status).toBe(404);
    });
  });
});

