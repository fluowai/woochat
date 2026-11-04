import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getCurrentAccount: vi.fn(),
  requireRole: vi.fn(),
}));

vi.mock('@/lib/auth/account', () => ({
  getCurrentAccount: mocks.getCurrentAccount,
  requireRole: mocks.requireRole,
  toErrorResponse: vi.fn((err: unknown) =>
    Response.json({ error: (err as Error).message || 'auth error' }, { status: 403 })
  ),
}));

vi.mock('@/lib/rate-limit', () => ({
  checkRateLimit: vi.fn(() => ({ success: true })),
  rateLimitResponse: vi.fn(),
  RATE_LIMITS: { adminAction: {} },
}));

import { GET, PATCH } from './route';

describe('/api/account/routing', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('GET', () => {
    it('returns existing routing settings from accounts table', async () => {
      const mockSingle = vi.fn().mockResolvedValue({
        data: {
          routing_settings: {
            round_robin_enabled: true,
            round_robin_only_online: false,
            sla_first_response_minutes: 20,
            sla_warning_pct: 80,
          },
        },
        error: null,
      });

      const mockSupabase = {
        from: vi.fn().mockReturnValue({
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              single: mockSingle,
            }),
          }),
        }),
      };

      mocks.getCurrentAccount.mockResolvedValue({
        accountId: 'acc-123',
        supabase: mockSupabase,
      });

      const res = await GET();
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.routing_settings).toEqual({
        round_robin_enabled: true,
        round_robin_only_online: false,
        sla_first_response_minutes: 20,
        sla_warning_pct: 80,
      });
    });

    it('returns defaults when routing_settings is null in DB', async () => {
      const mockSingle = vi.fn().mockResolvedValue({
        data: { routing_settings: null },
        error: null,
      });

      const mockSupabase = {
        from: vi.fn().mockReturnValue({
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              single: mockSingle,
            }),
          }),
        }),
      };

      mocks.getCurrentAccount.mockResolvedValue({
        accountId: 'acc-123',
        supabase: mockSupabase,
      });

      const res = await GET();
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.routing_settings.round_robin_enabled).toBe(true);
      expect(json.routing_settings.sla_first_response_minutes).toBe(15);
      expect(json.routing_settings.sla_warning_pct).toBe(70);
    });
  });

  describe('PATCH', () => {
    it('updates routing settings with validation and bounds checks', async () => {
      const updatedMock = {
        round_robin_enabled: false,
        round_robin_only_online: true,
        sla_first_response_minutes: 30,
        sla_warning_pct: 60,
      };

      const mockSingle = vi.fn().mockResolvedValue({
        data: { routing_settings: updatedMock },
        error: null,
      });

      const mockSupabase = {
        from: vi.fn().mockReturnValue({
          update: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              select: vi.fn().mockReturnValue({
                single: mockSingle,
              }),
            }),
          }),
        }),
      };

      mocks.requireRole.mockResolvedValue({
        accountId: 'acc-123',
        userId: 'usr-123',
        supabase: mockSupabase,
      });

      const req = new Request('http://localhost/api/account/routing', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updatedMock),
      });

      const res = await PATCH(req);
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.routing_settings).toEqual(updatedMock);
      expect(mocks.requireRole).toHaveBeenCalledWith('admin');
    });

    it('clamps out-of-bounds SLA parameters to safe values', async () => {
      let passedUpdate: Record<string, unknown> = {};

      const mockSingle = vi.fn().mockImplementation(() => {
        return Promise.resolve({
          data: { routing_settings: passedUpdate },
          error: null,
        });
      });

      const mockSupabase = {
        from: vi.fn().mockReturnValue({
          update: vi.fn().mockImplementation((val) => {
            passedUpdate = val.routing_settings;
            return {
              eq: vi.fn().mockReturnValue({
                select: vi.fn().mockReturnValue({
                  single: mockSingle,
                }),
              }),
            };
          }),
        }),
      };

      mocks.requireRole.mockResolvedValue({
        accountId: 'acc-123',
        userId: 'usr-123',
        supabase: mockSupabase,
      });

      const req = new Request('http://localhost/api/account/routing', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          round_robin_enabled: true,
          sla_first_response_minutes: 999999, // out of bounds (> 1440) -> defaults
          sla_warning_pct: -10, // out of bounds (< 10) -> defaults
        }),
      });

      const res = await PATCH(req);
      expect(res.status).toBe(200);
      expect(passedUpdate.sla_first_response_minutes).toBe(15);
      expect(passedUpdate.sla_warning_pct).toBe(70);
    });
  });
});
