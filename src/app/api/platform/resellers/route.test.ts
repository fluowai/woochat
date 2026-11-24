import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  requirePlatformRole: vi.fn(),
  adminSelect: vi.fn(),
  adminInsert: vi.fn(),
  adminUpdate: vi.fn(),
}));

vi.mock('@/lib/saas/platform-access', () => ({
  requirePlatformRole: mocks.requirePlatformRole,
}));

vi.mock('@/lib/resellers/admin-client', () => ({
  resellerAdminClient: () => ({
    from: (table: string) => {
      if (table === 'resellers') {
        return {
          select: () => ({
            order: async () => ({
              data: [
                {
                  id: 'res-1',
                  name: 'Revenda Alpha',
                  slug: 'alpha',
                  contact_email: 'contato@alpha.com',
                  status: 'active',
                  created_at: new Date().toISOString(),
                  reseller_members: [{ id: 'm-1', user_id: 'u-1', role: 'super_admin' }],
                  accounts: [{ id: 'acc-1' }],
                },
              ],
              error: null,
            }),
          }),
          insert: (data: unknown) => {
            mocks.adminInsert(table, data);
            return {
              select: () => ({
                single: async () => ({
                  data: {
                    id: 'res-new',
                    name: 'Nova Revenda',
                    slug: 'nova-revenda',
                    contact_email: 'contato@novarevenda.com',
                    status: 'active',
                    created_at: new Date().toISOString(),
                  },
                  error: null,
                }),
              }),
            };
          },
          update: (data: unknown) => {
            mocks.adminUpdate(table, data);
            return {
              eq: () => ({
                select: () => ({
                  single: async () => ({
                    data: {
                      id: 'res-1',
                      name: 'Revenda Alpha',
                      slug: 'alpha',
                      contact_email: 'contato@alpha.com',
                      status: 'suspended',
                      created_at: new Date().toISOString(),
                    },
                    error: null,
                  }),
                }),
              }),
            };
          },
        };
      }
      if (table === 'profiles') {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: { user_id: 'user-super-1' },
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === 'reseller_members') {
        return {
          select: () => ({
            in: async () => ({ data: [{ reseller_id: 'res-1' }], error: null }),
          }),
          upsert: async () => ({ error: null }),
        };
      }
      if (table === 'accounts') {
        return {
          select: () => ({
            in: async () => ({ data: [{ id: 'acc-1', reseller_id: 'res-1' }], error: null }),
          }),
        };
      }
      if (table === 'plans') {
        return {
          select: () => ({
            in: async () => ({ data: [], error: null }),
          }),
        };
      }
      if (table === 'audit_log') {
        return {
          insert: async () => ({ error: null }),
        };
      }
      return {
        select: () => ({ order: async () => ({ data: [], error: null }) }),
      };
    },
  }),
}));

const { GET, POST, PATCH } = await import('./route');

describe('/api/platform/resellers', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('GET', () => {
    it('returns all resellers with counts for mega_admin', async () => {
      mocks.requirePlatformRole.mockResolvedValue({ userId: 'mega-1' });

      const res = await GET();
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.resellers).toHaveLength(1);
      expect(json.resellers[0].name).toBe('Revenda Alpha');
      expect(json.resellers[0].companiesCount).toBe(1);
      expect(json.resellers[0].membersCount).toBe(1);
    });
  });

  describe('POST', () => {
    it('rejects creation when required fields are missing', async () => {
      mocks.requirePlatformRole.mockResolvedValue({ userId: 'mega-1' });

      const req = new Request('http://localhost/api/platform/resellers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: '' }),
      });

      const res = await POST(req);
      expect(res.status).toBe(400);
      const json = await res.json();
      expect(json.error).toContain('obrigatórios');
    });

    it('creates a new reseller and links super admin', async () => {
      mocks.requirePlatformRole.mockResolvedValue({ userId: 'mega-1' });

      const req = new Request('http://localhost/api/platform/resellers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Nova Revenda',
          slug: 'nova-revenda',
          contactEmail: 'contato@novarevenda.com',
          superAdminEmail: 'super@novarevenda.com',
          status: 'active',
        }),
      });

      const res = await POST(req);
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.success).toBe(true);
      expect(json.reseller.id).toBe('res-new');
      expect(mocks.adminInsert).toHaveBeenCalledWith(
        'resellers',
        expect.objectContaining({
          name: 'Nova Revenda',
          slug: 'nova-revenda',
          contact_email: 'contato@novarevenda.com',
        })
      );
    });
  });

  describe('PATCH', () => {
    it('updates reseller status', async () => {
      mocks.requirePlatformRole.mockResolvedValue({ userId: 'mega-1' });

      const req = new Request('http://localhost/api/platform/resellers', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          resellerId: 'res-1',
          status: 'suspended',
        }),
      });

      const res = await PATCH(req);
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.success).toBe(true);
      expect(json.reseller.status).toBe('suspended');
    });
  });
});
