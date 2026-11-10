// ============================================================
// Account role helpers — pure, unit-testable, no I/O.
//
// Extended for Wootech CRM:
//   - Mega Admin (SaaS platform operator)
//   - Reseller Admin (White Label partner)
//   - Company Admin / Owner (Tenant administrator)
//   - Supervisor (Operational team leader)
//   - Agent (Customer support / Sales attendant)
//   - Viewer (Read-only guest)
// ============================================================

export type AccountRole =
  | "mega_admin"
  | "reseller_admin"
  | "company_admin"
  | "owner"
  | "admin"
  | "supervisor"
  | "agent"
  | "viewer";

/** Ordered list of every valid role, lowest privilege first. */
export const ACCOUNT_ROLES: readonly AccountRole[] = [
  "viewer",
  "agent",
  "supervisor",
  "admin",
  "company_admin",
  "owner",
  "reseller_admin",
  "mega_admin",
] as const;

/**
 * Numeric rank of a role. Higher = more privileged.
 */
export function roleRank(role: AccountRole): number {
  switch (role) {
    case "mega_admin":
      return 7;
    case "reseller_admin":
      return 6;
    case "owner":
    case "company_admin":
      return 5;
    case "admin":
      return 4;
    case "supervisor":
      return 3;
    case "agent":
      return 2;
    case "viewer":
      return 1;
    default:
      return 1;
  }
}

/**
 * True iff `role` is at least as privileged as `min`. Use this
 * for any "user has at least admin" / "at least agent" checks.
 */
export function hasMinRole(role: AccountRole, min: AccountRole): boolean {
  return roleRank(role) >= roleRank(min);
}

/** Type-narrow an unknown string into a valid `AccountRole`. */
export function isAccountRole(value: unknown): value is AccountRole {
  return (
    typeof value === "string" &&
    (ACCOUNT_ROLES as readonly string[]).includes(value)
  );
}

// ============================================================
// Capability predicates (RBAC & ABAC)
// ============================================================

/** Mega Admin only: platform-wide access to all tenants and infrastructure. */
export function isMegaAdmin(role: AccountRole): boolean {
  return role === "mega_admin";
}

/** Reseller Admin: manages child companies, branding, quotas. */
export function isResellerAdmin(role: AccountRole): boolean {
  return role === "reseller_admin" || role === "mega_admin";
}

/** Supervisor: queues, live calls, agent performance, dialer monitor. */
export function canSupervise(role: AccountRole): boolean {
  return hasMinRole(role, "supervisor");
}

/** Owner / admin: invite, remove, change roles. */
export function canManageMembers(role: AccountRole): boolean {
  return hasMinRole(role, "admin");
}

/**
 * Owner / admin: edit account-wide settings (WhatsApp config,
 * message templates, pipelines, tags, custom fields, account
 * name). Excludes per-user settings like avatar or own password.
 */
export function canEditSettings(role: AccountRole): boolean {
  return hasMinRole(role, "admin");
}

/**
 * Supervisor / admin: create and manage dialer campaigns and lists.
 */
export function canManageDialer(role: AccountRole): boolean {
  return hasMinRole(role, "supervisor");
}

/**
 * Supervisor / admin / agent: write operational data — send messages,
 * create contacts, move deals, run broadcasts, edit automations.
 * Viewers are read-only.
 */
export function canSendMessages(role: AccountRole): boolean {
  return hasMinRole(role, "agent");
}

/**
 * Agent+: operate softphone, make and receive calls.
 */
export function canUseSoftphone(role: AccountRole): boolean {
  return hasMinRole(role, "agent");
}

/**
 * Viewer: read-only across everything.
 */
export function canViewOnly(role: AccountRole): boolean {
  return role === "viewer";
}

/** Owner or Mega Admin: irreversible destructive operations. */
export function canDeleteAccount(role: AccountRole): boolean {
  return role === "owner" || role === "mega_admin";
}

/** Owner or Mega Admin: hand the account to another member. */
export function canTransferOwnership(role: AccountRole): boolean {
  return role === "owner" || role === "mega_admin";
}
