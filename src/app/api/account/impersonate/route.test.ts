import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getUser: vi.fn(),
  platRole: null as string | null,
  resMember: null as { role: string; reseller_id: string } | null,
  profileRow: { id: 'prof-1', account_id: 'orig-acc', account_role: 'owner' } as Record<string, unknown> | null,
  accountRow: { id: 'target-acc', name: 'Empresa Cliente', reseller_id: 'res-1' } as Record<string, unknown> | null,
  resellerRow: { id: 'res-1', name: 'Wootech Parceiro Alpha', slug: 'wootech-parceiro', status: 'active' } as Record<string, unknown> | null,
  profileUpdate: vi.fn(),
  auditInsert: vi.fn(),
}));

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: {
      getUser: mocks.getUser,
    },
  }),
}));

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: (table: string) => {
      if (table === 'platform_members') {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: mocks.platRole ? { role: mocks.platRole } : null,
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === 'reseller_members') {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: mocks.resMember,
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === 'profiles') {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: mocks.profileRow,
                error: null,
              }),
            }),
          }),
          update: (values: Record<string, unknown>) => ({
            eq: async (_col: string, userId: string) => {
              mocks.profileUpdate(userId, values);
              return { error: null };
            },
          }),
        };
      }
      if (table === 'accounts') {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: mocks.accountRow,
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === 'resellers') {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: mocks.resellerRow,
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
        select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }),
      };
    },
  }),
}));

const { POST } = await import('./route');

function makeReq(body: unknown) {
  return new Request('http://localhost/api/account/impersonate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('POST /api/account/impersonate', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null });
    mocks.platRole = 'mega_admin';
    mocks.resMember = null;
    mocks.profileRow = { id: 'prof-1', account_id: 'orig-acc', account_role: 'owner' };
    mocks.accountRow = { id: 'target-acc', name: 'Empresa Cliente', reseller_id: 'res-1' };
    mocks.resellerRow = { id: 'res-1', name: 'Wootech Parceiro Alpha', slug: 'wootech-parceiro', status: 'active' };
  });

  it('rejects enter_reseller for non-mega-admin users', async () => {
    mocks.platRole = null;
    mocks.resMember = { role: 'super_admin', reseller_id: 'res-1' };

    const res = await POST(makeReq({ action: 'enter_reseller', targetResellerId: 'res-1' }));
    expect(res.status).toBe(403);
  });

  it('sets impersonation cookie on enter_reseller for mega_admin', async () => {
    const res = await POST(makeReq({ action: 'enter_reseller', targetResellerId: 'res-1' }));
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.success).toBe(true);
    expect(data.targetReseller).toEqual({ id: 'res-1', name: 'Wootech Parceiro Alpha' });
    expect(res.headers.get('set-cookie')).toContain('woodesk_impersonate_reseller=res-1');
  });

  it('clears impersonation cookie on exit_reseller', async () => {
    const res = await POST(makeReq({ action: 'exit_reseller' }));
    expect(res.status).toBe(200);
    expect(res.headers.get('set-cookie')).toContain('woodesk_impersonate_reseller=;');
  });

  it('switches profile account_id to targetAccountId on enter', async () => {
    const res = await POST(makeReq({ action: 'enter', targetAccountId: 'target-acc' }));
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.originalAccountId).toBe('orig-acc');
    expect(data.targetAccount).toEqual({ id: 'target-acc', name: 'Empresa Cliente' });
    expect(mocks.profileUpdate).toHaveBeenCalledWith('user-1', {
      account_id: 'target-acc',
      account_role: 'owner',
    });
  });

  it('rejects exit for reseller super_admin trying to switch to an account outside their reseller', async () => {
    mocks.platRole = null;
    mocks.resMember = { role: 'super_admin', reseller_id: 'res-1' };
    mocks.accountRow = { id: 'foreign-acc', name: 'Outra Empresa', reseller_id: 'res-OTHER' };

    const res = await POST(makeReq({ action: 'exit', originalAccountId: 'foreign-acc' }));
    expect(res.status).toBe(403);
    const data = await res.json();
    expect(data.error).toContain('vinculadas à sua revenda');
    expect(mocks.profileUpdate).not.toHaveBeenCalled();
  });

  it('allows exit for reseller super_admin returning to an account within their reseller', async () => {
    mocks.platRole = null;
    mocks.resMember = { role: 'super_admin', reseller_id: 'res-1' };
    mocks.accountRow = { id: 'orig-acc', name: 'Empresa Cliente', reseller_id: 'res-1' };

    const res = await POST(makeReq({ action: 'exit', originalAccountId: 'orig-acc' }));
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.success).toBe(true);
    expect(mocks.profileUpdate).toHaveBeenCalledWith('user-1', {
      account_id: 'orig-acc',
      account_role: 'owner',
    });
  });
});

