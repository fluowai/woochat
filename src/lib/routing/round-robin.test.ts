import { describe, it, expect, vi } from 'vitest';
import {
  computeSlaStatus,
  resolveNextRoundRobinAgent,
  DEFAULT_ROUTING_SETTINGS,
} from './round-robin';

describe('SLA Calculations (computeSlaStatus)', () => {
  it('returns ok and empty elapsed string when not waiting', () => {
    const res = computeSlaStatus(null);
    expect(res.status).toBe('ok');
    expect(res.elapsedMinutes).toBe(0);
    expect(res.formattedElapsed).toBe('');
  });

  it('handles invalid date strings gracefully', () => {
    const res = computeSlaStatus('invalid-date');
    expect(res.status).toBe('ok');
    expect(res.elapsedMinutes).toBe(0);
  });

  it('returns ok when elapsed time is well within SLA window', () => {
    const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000);
    const res = computeSlaStatus(fiveMinutesAgo, 15, 70);
    expect(res.status).toBe('ok');
    expect(res.elapsedMinutes).toBe(5);
    expect(res.remainingMinutes).toBe(10);
    expect(res.formattedElapsed).toBe('5m');
  });

  it('returns warning when elapsed time crosses warning threshold (70%)', () => {
    // 70% of 15m = 10.5m. 11 minutes ago should trigger warning
    const elevenMinutesAgo = new Date(Date.now() - 11 * 60 * 1000);
    const res = computeSlaStatus(elevenMinutesAgo, 15, 70);
    expect(res.status).toBe('warning');
    expect(res.elapsedMinutes).toBe(11);
    expect(res.remainingMinutes).toBe(4);
    expect(res.formattedElapsed).toBe('11m');
  });

  it('returns breached when elapsed time exceeds SLA ceiling', () => {
    const twentyMinutesAgo = new Date(Date.now() - 20 * 60 * 1000);
    const res = computeSlaStatus(twentyMinutesAgo, 15, 70);
    expect(res.status).toBe('breached');
    expect(res.elapsedMinutes).toBe(20);
    expect(res.remainingMinutes).toBe(0);
    expect(res.formattedElapsed).toBe('20m');
  });

  it('formats hours and minutes accurately for longer waits', () => {
    const twoHoursAgo = new Date(Date.now() - 135 * 60 * 1000); // 2h 15m
    const res = computeSlaStatus(twoHoursAgo, 60, 80);
    expect(res.status).toBe('breached');
    expect(res.formattedElapsed).toBe('2h 15m');
  });
});

describe('Lead Round-Robin Rotation (resolveNextRoundRobinAgent)', () => {
  it('returns null if round robin is disabled in account settings', async () => {
    const mockDb: any = {
      from: vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            maybeSingle: vi.fn().mockResolvedValue({
              data: {
                routing_settings: { round_robin_enabled: false },
                last_round_robin_agent_id: null,
              },
              error: null,
            }),
          }),
        }),
      }),
    };

    const nextAgent = await resolveNextRoundRobinAgent(mockDb, 'acc-1');
    expect(nextAgent).toBeNull();
  });

  it('rotates cyclically across active agents', async () => {
    const accountState = {
      routing_settings: { round_robin_enabled: true, round_robin_only_online: false },
      last_round_robin_agent_id: 'user-b',
    };

    const mockDb: any = {
      from: (table: string) => {
        if (table === 'accounts') {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: async () => ({ data: accountState, error: null }),
              }),
            }),
            update: (payload: any) => ({
              eq: async () => {
                accountState.last_round_robin_agent_id = payload.last_round_robin_agent_id;
                return { error: null };
              },
            }),
          };
        }
        if (table === 'account_members') {
          return {
            select: () => ({
              eq: () => ({
                in: async () => ({
                  data: [
                    { user_id: 'user-a', role: 'agent' },
                    { user_id: 'user-b', role: 'agent' },
                    { user_id: 'user-c', role: 'admin' },
                  ],
                  error: null,
                }),
              }),
            }),
          };
        }
        return {};
      },
    };

    // user-b was last, next should be user-c
    const next1 = await resolveNextRoundRobinAgent(mockDb, 'acc-1');
    expect(next1).toBe('user-c');

    // user-c was last, next should wrap around to user-a
    const next2 = await resolveNextRoundRobinAgent(mockDb, 'acc-1');
    expect(next2).toBe('user-a');
  });

  it('filters to online agents when online-only is enabled', async () => {
    const accountState = {
      routing_settings: { round_robin_enabled: true, round_robin_only_online: true },
      last_round_robin_agent_id: null,
    };

    const mockDb: any = {
      from: (table: string) => {
        if (table === 'accounts') {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: async () => ({ data: accountState, error: null }),
              }),
            }),
            update: () => ({
              eq: async () => ({ error: null }),
            }),
          };
        }
        if (table === 'account_members') {
          return {
            select: () => ({
              eq: () => ({
                in: async () => ({
                  data: [
                    { user_id: 'user-offline', role: 'agent' },
                    { user_id: 'user-online', role: 'agent' },
                  ],
                  error: null,
                }),
              }),
            }),
          };
        }
        if (table === 'member_presence') {
          return {
            select: () => ({
              in: () => ({
                or: async () => ({
                  data: [{ user_id: 'user-online', status: 'online' }],
                  error: null,
                }),
              }),
            }),
          };
        }
        return {};
      },
    };

    const next = await resolveNextRoundRobinAgent(mockDb, 'acc-1');
    expect(next).toBe('user-online');
  });
});
