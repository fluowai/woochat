import { getWaCallsBaseUrl } from "./wacalls-events";
import { createHash } from "node:crypto";
import { resolveSupabaseConnection } from "@/lib/tenancy/tenant-resolver";

export class WaCallsError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

export interface WaCallsSession {
  id: string;
  name: string;
  jid?: string;
  state: string;
  paired: boolean;
}

export async function accountSessionPrefix(accountId: string, host: string) {
  const { url } = await resolveSupabaseConnection(host);
  const source = new URL(url);
  const scope = createHash("sha256")
    .update(JSON.stringify([source.origin, source.pathname.replace(/\/+$/, ""), accountId]))
    .digest("hex").slice(0, 32);
  return `woodesk:${scope}:`;
}

export function isSessionId(value: unknown): value is string {
  return typeof value === "string" && /^[\w-]{1,128}$/.test(value);
}

export async function requestWaCalls(path: string, init?: RequestInit) {
  let response: Response;
  try {
    response = await fetch(`${getWaCallsBaseUrl()}/api/${path}`, {
      ...init,
      cache: "no-store",
      signal: AbortSignal.timeout(6000),
    });
  } catch (error) {
    if (error instanceof Error && error.name === "TimeoutError") {
      throw new WaCallsError(504, "O motor de chamadas demorou a responder.");
    }
    throw new WaCallsError(502, "Motor de chamadas indisponível.");
  }
  if (!response.ok) {
    throw new WaCallsError(response.status === 404 ? 404 : 502, "O motor de chamadas rejeitou a operação.");
  }
  return response;
}

export async function listAccountSessions(prefix: string): Promise<WaCallsSession[]> {
  const response = await requestWaCalls("sessions");
  const payload = await response.json().catch(() => null);
  if (!Array.isArray(payload?.sessions)) {
    throw new WaCallsError(502, "Resposta inválida do motor de chamadas.");
  }
  return payload.sessions.flatMap((session: Partial<WaCallsSession> | null) =>
    session && isSessionId(session.id) && typeof session.name === "string" && session.name.startsWith(prefix)
      ? [{ id: session.id, name: session.name.slice(prefix.length), state: session.state ?? "", paired: session.paired === true, jid: typeof session.jid === "string" ? session.jid : undefined }]
      : []
  );
}
