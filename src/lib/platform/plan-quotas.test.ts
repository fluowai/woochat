import { describe, it, expect } from 'vitest';
import { evaluateQuota } from './plan-quotas';

describe('Multi-tenant SaaS Plan Quotas', () => {
  it('allows action within plan limits', () => {
    const res = evaluateQuota('prospecting_leads', 450, 1000, 50);
    expect(res.allowed).toBe(true);
    expect(res.remaining).toBe(550);
  });

  it('blocks action when exceeding plan limit', () => {
    const res = evaluateQuota('cadences', 10, 10, 1);
    expect(res.allowed).toBe(false);
    expect(res.remaining).toBe(0);
  });
});
