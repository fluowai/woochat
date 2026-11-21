import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import {
  TENANT_HEADER_ANON_KEY,
  TENANT_HEADER_SUPABASE_URL,
} from "@/lib/tenancy/tenant-propagation";

vi.mock("@/lib/tenancy/tenant-resolver", () => ({
  resolveSupabaseConnection: async (host: string) => host === "reseller.example.com"
    ? { url: "https://tenant.supabase.co", anonKey: "tenant-anon" }
    : { url: process.env.NEXT_PUBLIC_SUPABASE_URL, anonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY },
}));

let signInResult: { error: { message?: string; code?: string; status?: number } | null } = {
  error: null,
};
let cookiesToSet: Array<{ name: string; value: string; options: Record<string, unknown> }> = [];
const ssrCalls: Array<{ url: string; key: string; existingCookies: Array<{ name: string; value: string }> }> = [];

vi.mock("@supabase/ssr", () => ({
  createServerClient: (
    url: string,
    key: string,
    opts: {
      cookies: {
        getAll: () => Array<{ name: string; value: string }>;
        setAll: (c: typeof cookiesToSet) => void;
      };
    },
  ) => {
    ssrCalls.push({ url, key, existingCookies: opts.cookies.getAll() });
    return {
      auth: {
        signInWithPassword: async () => {
          if (!signInResult.error && cookiesToSet.length > 0) {
            opts.cookies.setAll(cookiesToSet);
          }
          return signInResult;
        },
      },
    };
  },
}));

const { POST } = await import("./route");

beforeEach(() => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://main.supabase.co";
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "main-anon";
  signInResult = { error: null };
  cookiesToSet = [];
  ssrCalls.length = 0;
});

describe("POST /api/auth/login", () => {
  it("returns 400 when email or password is missing", async () => {
    const req = new NextRequest("https://app.test/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: "", password: "" }),
      headers: { "content-type": "application/json" },
    });

    const res = await POST(req);
    expect(res.status).toBe(400);
  });

  it("returns 403 with clear message when email is not confirmed", async () => {
    signInResult = { error: { code: "email_not_confirmed", message: "Email not confirmed", status: 400 } };

    const req = new NextRequest("https://app.test/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: "user@example.com", password: "secret" }),
      headers: { "content-type": "application/json" },
    });

    const res = await POST(req);
    expect(res.status).toBe(403);
    const json = (await res.json()) as { error: string };
    expect(json.error).toContain("confirmado");
  });

  it("returns 401 on invalid credentials", async () => {
    signInResult = { error: { code: "invalid_credentials", message: "Invalid login credentials", status: 400 } };

    const req = new NextRequest("https://app.test/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: "user@example.com", password: "wrong" }),
      headers: { "content-type": "application/json" },
    });

    const res = await POST(req);
    expect(res.status).toBe(401);
  });

  it("resolves the reseller by host, discards injected settings, and writes auth cookies", async () => {
    cookiesToSet = [
      {
        name: "sb-tenant-auth-token",
        value: "session-jwt",
        options: { path: "/", sameSite: "lax", httpOnly: false },
      },
    ];

    const req = new NextRequest("https://reseller.example.com/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: "User@Example.com ", password: "secret" }),
      headers: {
        "content-type": "application/json",
        cookie: "woodesk-mock-auth=admin",
        [TENANT_HEADER_SUPABASE_URL]: "https://untrusted.invalid",
        [TENANT_HEADER_ANON_KEY]: "untrusted",
      },
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    expect(ssrCalls[0]?.url).toBe("https://tenant.supabase.co");
    expect(ssrCalls[0]?.key).toBe("tenant-anon");
    expect(ssrCalls[0]?.existingCookies).toEqual([{ name: "woodesk-mock-auth", value: "admin" }]);
    expect(res.cookies.get("sb-tenant-auth-token")?.value).toBe("session-jwt");
    expect(res.cookies.get("woodesk-mock-auth")?.value).toBe("");
  });
});
