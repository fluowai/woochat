import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  requireResellerRole: vi.fn(),
  listResellerCompanies: vi.fn(),
  enforceProvisioning: vi.fn(),
  applyNicheModules: vi.fn(),
  seedSegmentResources: vi.fn(),
  adminInsert: vi.fn(),
  adminSelect: vi.fn(),
  adminSingle: vi.fn(),
  adminMaybeSingle: vi.fn(),
  generateInviteToken: vi.fn(() => ({ token: 'tok-1', hash: 'hash-1' })),
}));

vi.mock('@/lib/resellers/server', () => ({
  requireResellerRole: mocks.requireResellerRole,
}));

vi.mock('@/lib/resellers/resellers', () => ({
  listResellerCompanies: mocks.listResellerCompanies,
}));

vi.mock('@/lib/saas/enforce', () => ({
  enforceProvisioning: mocks.enforceProvisioning,
}));

vi.mock('@/lib/saas/modules', () => ({
  applyNicheModules: mocks.applyNicheModules,
}));

vi.mock('@/lib/segments/seeding', () => ({
  seedSegmentResources: mocks.seedSegmentResources,
}));

vi.mock('@/lib/resellers/admin-client', () => ({
  resellerAdminClient: () => ({
    from: (table: string) => {
      if (table === 'accounts') {
        return {
          insert: (data: unknown) => {
            mocks.adminInsert(table, data);
            return {
              select: () => ({
                single: async () => ({
                  data: {
                    id: 'new-account-id',
                    name: 'Empresa Teste',
                    segment: 'imobiliarias',
                    created_at: new Date().toISOString(),
                  },
                  error: null,
                }),
              }),
            };
          },
        };
      }
      if (table === 'account_invitations') {
        return {
          insert: (data: unknown) => {
            mocks.adminInsert(table, data);
            return {
              select: () => ({
                maybeSingle: async () => ({
                  data: { id: 'inv-1', token: 'tok-1', email: 'admin@teste.com' },
                  error: null,
                }),
              }),
            };
          },
        };
      }
      if (table === 'audit_log') {
        return {
          insert: (data: unknown) => {
            mocks.adminInsert(table, data);
            return Promise.resolve({ error: null });
          },
        };
      }
      return {
        insert: () => ({ select: () => ({ single: async () => ({ data: null, error: null }) }) }),
      };
    },
  }),
}));

vi.mock('@/lib/auth/invitations', () => ({
  generateInviteToken: mocks.generateInviteToken,
  inviteExpiresAt: () => new Date('2026-12-01T00:00:00.000Z'),
}));

const { GET, POST } = await import('./route');

describe('/api/reseller/companies', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('GET', () => {
    it('returns companies list for reseller member', async () => {
      mocks.requireResellerRole.mockResolvedValue({
        ctx: { supabase: {}, userId: 'user-1' },
        reseller: { id: 'res-1', name: 'Revenda Alpha' },
        membership: { role: 'support' },
      });
      mocks.listResellerCompanies.mockResolvedValue([
        { id: 'acc-1', name: 'Cliente 1', segment: 'generico' },
      ]);

      const res = await GET();
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.companies).toHaveLength(1);
      expect(json.companies[0].name).toBe('Cliente 1');
    });
  });

  describe('POST', () => {
    it('rejects creation without company name', async () => {
      mocks.requireResellerRole.mockResolvedValue({
        ctx: { userId: 'user-super' },
        reseller: { id: 'res-1', name: 'Revenda Alpha' },
        membership: { role: 'super_admin' },
      });

      const req = new Request('http://localhost/api/reseller/companies', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: '' }),
      });

      const res = await POST(req);
      expect(res.status).toBe(400);
      const json = await res.json();
      expect(json.error).toContain('obrigatório');
    });

    it('provisions company bound to reseller_id and invites admin', async () => {
      mocks.requireResellerRole.mockResolvedValue({
        ctx: { userId: 'user-super' },
        reseller: { id: 'res-123', name: 'Revenda Alpha' },
        membership: { role: 'super_admin' },
      });

      const req = new Request('http://localhost/api/reseller/companies', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Empresa Teste',
          segment: 'imobiliarias',
          adminEmail: 'admin@teste.com',
          adminName: 'Carlos Admin',
        }),
      });

      const res = await POST(req);
      expect(res.status).toBe(200);
      const json = await res.json();

      expect(json.success).toBe(true);
      expect(json.company.id).toBe('new-account-id');
      expect(mocks.enforceProvisioning).toHaveBeenCalledWith('res-123');
      expect(mocks.adminInsert).toHaveBeenCalledWith(
        'accounts',
        expect.objectContaining({
          name: 'Empresa Teste',
          segment: 'imobiliarias',
          reseller_id: 'res-123',
        })
      );
      expect(mocks.seedSegmentResources).toHaveBeenCalled();
      expect(mocks.adminInsert).toHaveBeenCalledWith(
        'account_invitations',
        expect.objectContaining({
          account_id: 'new-account-id',
          token_hash: 'hash-1',
          created_by_user_id: 'user-super',
          role: 'admin',
        })
      );
    });

    it('returns the provisioning error instead of an internal server error', async () => {
      mocks.requireResellerRole.mockResolvedValue({
        ctx: { userId: 'user-super' },
        reseller: { id: 'res-123', name: 'Revenda Alpha' },
        membership: { role: 'super_admin' },
      });
      mocks.enforceProvisioning.mockRejectedValue(
        Object.assign(new Error('Este reseller não possui licença de stack ativa.'), {
          code: 'LICENSE_REQUIRED',
          status: 403,
          name: 'ProvisioningError',
        })
      );

      const req = new Request('http://localhost/api/reseller/companies', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Empresa sem licença' }),
      });

      const res = await POST(req);
      expect(res.status).toBe(403);
      expect(await res.json()).toMatchObject({ code: 'LICENSE_REQUIRED' });
    });
  });
});
