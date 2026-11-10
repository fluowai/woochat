import { describe, expect, it } from "vitest";
import {
  ACCOUNT_ROLES,
  type AccountRole,
  canDeleteAccount,
  canEditSettings,
  canManageDialer,
  canManageMembers,
  canSendMessages,
  canSupervise,
  canTransferOwnership,
  canUseSoftphone,
  canViewOnly,
  hasMinRole,
  isAccountRole,
  isMegaAdmin,
  isResellerAdmin,
  roleRank,
} from "./roles";

describe("roleRank", () => {
  it("orders mega_admin > reseller_admin > owner >= admin > supervisor > agent > viewer", () => {
    expect(roleRank("mega_admin")).toBeGreaterThan(roleRank("reseller_admin"));
    expect(roleRank("reseller_admin")).toBeGreaterThan(roleRank("owner"));
    expect(roleRank("owner")).toBeGreaterThan(roleRank("admin"));
    expect(roleRank("admin")).toBeGreaterThan(roleRank("supervisor"));
    expect(roleRank("supervisor")).toBeGreaterThan(roleRank("agent"));
    expect(roleRank("agent")).toBeGreaterThan(roleRank("viewer"));
  });

  it("assigns distinct ranks across hierarchy", () => {
    expect(roleRank("mega_admin")).toBe(7);
    expect(roleRank("reseller_admin")).toBe(6);
    expect(roleRank("owner")).toBe(5);
    expect(roleRank("company_admin")).toBe(5);
    expect(roleRank("admin")).toBe(4);
    expect(roleRank("supervisor")).toBe(3);
    expect(roleRank("agent")).toBe(2);
    expect(roleRank("viewer")).toBe(1);
  });
});

describe("hasMinRole", () => {
  it("returns true when role meets the threshold", () => {
    expect(hasMinRole("mega_admin", "admin")).toBe(true);
    expect(hasMinRole("owner", "viewer")).toBe(true);
    expect(hasMinRole("admin", "agent")).toBe(true);
    expect(hasMinRole("supervisor", "agent")).toBe(true);
    expect(hasMinRole("agent", "agent")).toBe(true);
  });

  it("returns false when role is below the threshold", () => {
    expect(hasMinRole("viewer", "agent")).toBe(false);
    expect(hasMinRole("agent", "supervisor")).toBe(false);
    expect(hasMinRole("agent", "admin")).toBe(false);
    expect(hasMinRole("admin", "owner")).toBe(false);
    expect(hasMinRole("owner", "mega_admin")).toBe(false);
  });
});

describe("isAccountRole", () => {
  it("accepts every value in ACCOUNT_ROLES", () => {
    for (const role of ACCOUNT_ROLES) {
      expect(isAccountRole(role)).toBe(true);
    }
  });

  it("rejects invalid role strings", () => {
    expect(isAccountRole("Owner")).toBe(false);
    expect(isAccountRole("")).toBe(false);
    expect(isAccountRole(null)).toBe(false);
    expect(isAccountRole(undefined)).toBe(false);
    expect(isAccountRole(123)).toBe(false);
    expect(isAccountRole("superuser")).toBe(false);
  });
});

describe("Wootech CRM capability predicates", () => {
  it("isMegaAdmin only for mega_admin", () => {
    expect(isMegaAdmin("mega_admin")).toBe(true);
    expect(isMegaAdmin("reseller_admin")).toBe(false);
    expect(isMegaAdmin("owner")).toBe(false);
    expect(isMegaAdmin("admin")).toBe(false);
  });

  it("isResellerAdmin for reseller_admin and mega_admin", () => {
    expect(isResellerAdmin("reseller_admin")).toBe(true);
    expect(isResellerAdmin("mega_admin")).toBe(true);
    expect(isResellerAdmin("owner")).toBe(false);
    expect(isResellerAdmin("agent")).toBe(false);
  });

  it("canSupervise: supervisor+", () => {
    expect(canSupervise("mega_admin")).toBe(true);
    expect(canSupervise("owner")).toBe(true);
    expect(canSupervise("admin")).toBe(true);
    expect(canSupervise("supervisor")).toBe(true);
    expect(canSupervise("agent")).toBe(false);
    expect(canSupervise("viewer")).toBe(false);
  });

  it("canManageDialer: supervisor+", () => {
    expect(canManageDialer("supervisor")).toBe(true);
    expect(canManageDialer("admin")).toBe(true);
    expect(canManageDialer("agent")).toBe(false);
  });

  it("canUseSoftphone: agent+", () => {
    expect(canUseSoftphone("agent")).toBe(true);
    expect(canUseSoftphone("supervisor")).toBe(true);
    expect(canUseSoftphone("viewer")).toBe(false);
  });

  it("canManageMembers: admin+ only", () => {
    expect(canManageMembers("owner")).toBe(true);
    expect(canManageMembers("admin")).toBe(true);
    expect(canManageMembers("supervisor")).toBe(false);
    expect(canManageMembers("agent")).toBe(false);
    expect(canManageMembers("viewer")).toBe(false);
  });

  it("canEditSettings: admin+ only", () => {
    expect(canEditSettings("owner")).toBe(true);
    expect(canEditSettings("admin")).toBe(true);
    expect(canEditSettings("supervisor")).toBe(false);
    expect(canEditSettings("agent")).toBe(false);
  });

  it("canSendMessages: agent+ only", () => {
    expect(canSendMessages("owner")).toBe(true);
    expect(canSendMessages("admin")).toBe(true);
    expect(canSendMessages("supervisor")).toBe(true);
    expect(canSendMessages("agent")).toBe(true);
    expect(canSendMessages("viewer")).toBe(false);
  });

  it("canViewOnly: viewer only", () => {
    expect(canViewOnly("viewer")).toBe(true);
    expect(canViewOnly("agent")).toBe(false);
    expect(canViewOnly("admin")).toBe(false);
  });

  it("canDeleteAccount & canTransferOwnership", () => {
    expect(canDeleteAccount("owner")).toBe(true);
    expect(canDeleteAccount("mega_admin")).toBe(true);
    expect(canDeleteAccount("admin")).toBe(false);
    expect(canTransferOwnership("owner")).toBe(true);
    expect(canTransferOwnership("mega_admin")).toBe(true);
    expect(canTransferOwnership("supervisor")).toBe(false);
  });
});
