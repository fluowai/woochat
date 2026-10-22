// ============================================================
// Hierarchical Routing & Navigation Resolver
//
// Defines landing routes and access control for the 4 platform tiers:
// 1. Mega Admin: Global platform owner (/platform)
// 2. Super Admin: Reseller partner (/reseller)
// 3. Admin da Empresa: Tenant administrator (/admin)
// 4. Operacional: Agents and viewers (/inbox)
// ============================================================

import type { AccountRole } from './roles';

export type UserLevel = 'mega_admin' | 'super_admin' | 'company_admin' | 'operator';

export type ActiveContext = 'platform' | 'reseller' | 'company';

export interface RouteResolutionInput {
  isMegaAdmin?: boolean;
  isSuperAdmin?: boolean;
  accountRole?: AccountRole | null;
  activeContext?: ActiveContext | null;
}

/**
 * Determine the user's primary architectural level in the 4-tier hierarchy.
 */
export function resolveUserLevel(input: RouteResolutionInput): UserLevel {
  if (input.isMegaAdmin && input.activeContext !== 'reseller' && input.activeContext !== 'company') {
    return 'mega_admin';
  }
  if (input.isSuperAdmin && input.activeContext !== 'company') {
    return 'super_admin';
  }
  if (input.accountRole === 'owner' || input.accountRole === 'admin') {
    return 'company_admin';
  }
  return 'operator';
}

/**
 * Resolve the designated post-login landing route for each level:
 * - Mega Admin -> /platform
 * - Super Admin -> /reseller
 * - Company Admin -> /admin
 * - Operational (Agent/Viewer) -> /inbox
 */
export function resolveUserLandingRoute(input: RouteResolutionInput): string {
  const isWhitelabel = process.env.NEXT_PUBLIC_APP_MODE === 'whitelabel';

  if (isWhitelabel) {
    if (input.isSuperAdmin && input.activeContext !== 'company') {
      return '/reseller';
    }
    if (input.accountRole === 'owner' || input.accountRole === 'admin') {
      return '/admin';
    }
    return '/inbox';
  }

  if (input.activeContext === 'company') {
    if (input.accountRole === 'owner' || input.accountRole === 'admin') {
      return '/admin';
    }
    return '/inbox';
  }
  if (input.activeContext === 'reseller' && input.isSuperAdmin) {
    return '/reseller';
  }
  if (input.activeContext === 'platform' && input.isMegaAdmin) {
    return '/platform';
  }

  if (input.isMegaAdmin) {
    return '/platform';
  }
  if (input.isSuperAdmin) {
    return '/reseller';
  }
  if (input.accountRole === 'owner' || input.accountRole === 'admin') {
    return '/admin';
  }
  if (input.accountRole === 'agent' || input.accountRole === 'viewer') {
    return '/inbox';
  }

  return '/dashboard';
}

/**
 * Verify if a given route is accessible for the user's current permissions.
 */
export function isRouteAccessibleForRole(
  pathname: string,
  input: RouteResolutionInput
): boolean {
  const isWhitelabel = process.env.NEXT_PUBLIC_APP_MODE === 'whitelabel';

  if (pathname.startsWith('/platform')) {
    if (isWhitelabel) return false;
    return !!input.isMegaAdmin;
  }
  if (pathname.startsWith('/reseller')) {
    return !!input.isSuperAdmin;
  }
  if (pathname.startsWith('/admin')) {
    return input.accountRole === 'owner' || input.accountRole === 'admin';
  }
  if (pathname.startsWith('/settings') && pathname !== '/settings/profile') {
    return input.accountRole === 'owner' || input.accountRole === 'admin';
  }
  return true;
}
