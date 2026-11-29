import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { requireRole, UnauthorizedError, ForbiddenError } from "@/lib/auth/account";
import { getLatestCachedQr, waitForWaCallsQr } from "@/lib/calls/wacalls-events";
import { GET, POST, DELETE } from "./route";
import { GET as events } from "../events/route";
import { accountSessionPrefix } from "@/lib/calls/wacalls-sessions";

vi.mock("@/lib/auth/account", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/auth/account")>()),
  requireRole: vi.fn(),
}));
vi.mock("@/lib/calls/wacalls-events", () => ({
  getWaCallsBaseUrl: () => "http://127.0.0.1:8080",
  ensureWaCallsListener: vi.fn(),
  clearCachedQr: vi.fn(),
  getLatestCachedQr: vi.fn(),
  waitForWaCallsQr: vi.fn(),
}));

vi.mock("@/lib/tenancy/tenant-resolver", () => ({
  resolveSupabaseConnection: async (host: string) => ({
    url: host === "other-db.test" ? "https://other-db.test" : "https://example.test",
  }),
}));

const ownPrefix = await accountSessionPrefix("account-a", "localhost");
const foreignPrefix = await accountSessionPrefix("account-a", "other-db.test");
const own = { id: "own-line", name: ownPrefix + "Principal", paired: false, state: "pairing" };
const foreign = { id: "foreign-line", name: foreignPrefix + "Outra", paired: true };
const legacy = { id: "legacy-line", name: "Linha antiga", paired: true };
const mockFetch = vi.fn<typeof fetch>();

function request(method = "GET", body?: object, query = "") {
  return new NextRequest(`http://localhost/api/woocalls/session${query}`, {
    method,
    headers: { Cookie: "woodesk-mock-auth=true" },
    ...(body && { body: JSON.stringify(body) }),
  });
}

function engineList() {
  mockFetch.mockResolvedValueOnce(Response.json({ sessions: [foreign, legacy, own] }));
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal("fetch", mockFetch);
  vi.mocked(requireRole).mockResolvedValue({ accountId: "account-a", role: "admin" } as Awaited<ReturnType<typeof requireRole>>);
});

afterEach(() => vi.unstubAllGlobals());

describe("WooCalls access and engine responses", () => {
  it("uses the real account guard on sessions and events", async () => {
    vi.mocked(requireRole).mockRejectedValue(new UnauthorizedError());
    expect((await GET(request())).status).toBe(401);
    expect((await POST(request("POST", { action: "start_session" }))).status).toBe(401);
    expect((await DELETE(request("DELETE", undefined, "?sessionId=own-line"))).status).toBe(401);
    expect((await events(request())).status).toBe(401);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("requires an administrator to manage sessions", async () => {
    vi.mocked(requireRole).mockRejectedValue(new ForbiddenError());
    expect((await POST(request("POST", { action: "start_session" }))).status).toBe(403);
    expect(requireRole).toHaveBeenCalledWith("admin");
  });

  it("lists only account lines and looks up the QR by exact ID", async () => {
    engineList();
    vi.mocked(getLatestCachedQr).mockReturnValue("iVBORw0KGgo");
    const response = await GET(request());
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      sessions: [{ id: own.id, name: "Principal" }], sessionId: own.id, status: "scan_qr",
    });
    expect(getLatestCachedQr).toHaveBeenCalledWith(own.id);
  });

  it("does not return pairing credentials to agents", async () => {
    engineList();
    vi.mocked(requireRole).mockResolvedValue({ accountId: "account-a", role: "agent" } as Awaited<ReturnType<typeof requireRole>>);
    const response = await GET(request());
    expect(await response.json()).toMatchObject({ qrCode: null });
    expect(getLatestCachedQr).not.toHaveBeenCalled();
  });

  it.each(["pair", "logout"])("rejects %s for a line from another account", async (action) => {
    engineList();
    expect((await POST(request("POST", { action, sessionId: foreign.id }))).status).toBe(404);
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it("rejects deletion of a line from another account", async () => {
    engineList();
    expect((await DELETE(request("DELETE", undefined, "?sessionId=foreign-line"))).status).toBe(404);
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it("rejects malformed actions and missing IDs before contacting the engine", async () => {
    expect((await DELETE(request("DELETE"))).status).toBe(400);
    expect((await POST(request("POST", { action: "unknown" }))).status).toBe(400);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("reports upstream failures in deletion and logout", async () => {
    engineList();
    mockFetch.mockResolvedValueOnce(new Response(null, { status: 500 }));
    expect((await DELETE(request("DELETE", undefined, "?sessionId=own-line"))).status).toBe(502);
    engineList();
    mockFetch.mockRejectedValueOnce(new TypeError("offline"));
    expect((await POST(request("POST", { action: "logout", sessionId: own.id }))).status).toBe(502);
  });

  it("creates a scoped line and waits for that line's QR", async () => {
    mockFetch.mockResolvedValueOnce(Response.json({ id: own.id }));
    engineList();
    vi.mocked(waitForWaCallsQr).mockResolvedValue("iVBORw0KGgo");
    const response = await POST(request("POST", { action: "start_session", name: "Principal" }));
    expect(await response.json()).toMatchObject({ status: "scan_qr", sessionId: own.id });
    expect(mockFetch.mock.calls[0]?.[1]?.body).toBe(JSON.stringify({ name: own.name }));
    expect(waitForWaCallsQr).toHaveBeenCalledWith(own.id);
  });

  it("filters the event stream by account and emits only a pairing notification", async () => {
    engineList();
    mockFetch.mockResolvedValueOnce(new Response([
      `data: ${JSON.stringify({ type: "session-qr", sessionId: foreign.id, qr: "other-qr" })}\n\n`,
      `data: ${JSON.stringify({ type: "session-qr", sessionId: own.id, qr: "private-qr" })}\n\n`,
    ].join("")));
    const response = await events(request());
    expect(response.status).toBe(200);
    const body = await response.text();
    expect(body).toContain(own.id);
    expect(body).not.toMatch(/foreign-line|private-qr|other-qr/);
    expect(body).toContain('"qr":true');
  });

  it("accepts the first QR for a line created after the SSE stream opens", async () => {
    mockFetch.mockResolvedValueOnce(Response.json({ sessions: [] }));
    mockFetch.mockResolvedValueOnce(new Response([
      `data: ${JSON.stringify({ type: "session-qr", sessionId: own.id, qr: "private-qr" })}\n\n`,
    ].join("")));
    mockFetch.mockResolvedValueOnce(Response.json({ sessions: [own] }));

    const response = await events(request());
    const body = await response.text();

    expect(body).toContain(own.id);
    expect(body).toContain('"qr":true');
  });
});
