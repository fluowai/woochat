import { describe, expect, it } from 'vitest';
import {
  resolveUserLevel,
  resolveUserLandingRoute,
  isRouteAccessibleForRole,
} from './routing';

describe('resolveUserLevel', () => {
  it('identifies Mega Admin', () => {
    expect(resolveUserLevel({ isMegaAdmin: true })).toBe('mega_admin');
  });

  it('identifies Super Admin', () => {
    expect(resolveUserLevel({ isSuperAdmin: true })).toBe('super_admin');
  });

  it('identifies Company Admin when role is owner or admin', () => {
    expect(resolveUserLevel({ accountRole: 'owner' })).toBe('company_admin');
    expect(resolveUserLevel({ accountRole: 'admin' })).toBe('company_admin');
  });

  it('identifies Operator when role is agent or viewer', () => {
    expect(resolveUserLevel({ accountRole: 'agent' })).toBe('operator');
    expect(resolveUserLevel({ accountRole: 'viewer' })).toBe('operator');
  });

  it('allows Super Admin to switch context to company', () => {
    expect(
      resolveUserLevel({
        isSuperAdmin: true,
        accountRole: 'owner',
        activeContext: 'company',
      })
    ).toBe('company_admin');
  });
});

describe('resolveUserLandingRoute', () => {
  it('routes Mega Admin to /platform', () => {
    expect(resolveUserLandingRoute({ isMegaAdmin: true })).toBe('/platform');
  });

  it('routes Super Admin to /reseller', () => {
    expect(resolveUserLandingRoute({ isSuperAdmin: true })).toBe('/reseller');
  });

  it('routes Company Admin (owner/admin) to /admin', () => {
    expect(resolveUserLandingRoute({ accountRole: 'owner' })).toBe('/admin');
    expect(resolveUserLandingRoute({ accountRole: 'admin' })).toBe('/admin');
  });

  it('routes Operators (agent/viewer) to /inbox', () => {
    expect(resolveUserLandingRoute({ accountRole: 'agent' })).toBe('/inbox');
    expect(resolveUserLandingRoute({ accountRole: 'viewer' })).toBe('/inbox');
  });

  it('routes Super Admin operating company to /admin', () => {
    expect(
      resolveUserLandingRoute({
        isSuperAdmin: true,
        accountRole: 'owner',
        activeContext: 'company',
      })
    ).toBe('/admin');
  });
});

describe('isRouteAccessibleForRole', () => {
  it('protects /platform for non-mega admins', () => {
    expect(isRouteAccessibleForRole('/platform', { isMegaAdmin: false })).toBe(false);
    expect(isRouteAccessibleForRole('/platform', { isMegaAdmin: true })).toBe(true);
  });

  it('protects /reseller for non-super admins', () => {
    expect(isRouteAccessibleForRole('/reseller', { isSuperAdmin: false })).toBe(false);
    expect(isRouteAccessibleForRole('/reseller', { isSuperAdmin: true })).toBe(true);
  });

  it('protects /admin for non-admins', () => {
    expect(isRouteAccessibleForRole('/admin', { accountRole: 'agent' })).toBe(false);
    expect(isRouteAccessibleForRole('/admin', { accountRole: 'viewer' })).toBe(false);
    expect(isRouteAccessibleForRole('/admin', { accountRole: 'admin' })).toBe(true);
    expect(isRouteAccessibleForRole('/admin', { accountRole: 'owner' })).toBe(true);
  });

  it('allows operational routes for agents', () => {
    expect(isRouteAccessibleForRole('/inbox', { accountRole: 'agent' })).toBe(true);
    expect(isRouteAccessibleForRole('/contacts', { accountRole: 'agent' })).toBe(true);
    expect(isRouteAccessibleForRole('/pipelines', { accountRole: 'agent' })).toBe(true);
  });
});
