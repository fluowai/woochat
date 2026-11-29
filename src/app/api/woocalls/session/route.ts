import { NextRequest, NextResponse } from "next/server";
import QRCode from "qrcode";
import { requireRole, toErrorResponse } from "@/lib/auth/account";
import { hasMinRole } from "@/lib/auth/roles";
import { clearCachedQr, ensureWaCallsListener, getLatestCachedQr, waitForWaCallsQr } from "@/lib/calls/wacalls-events";
import {
  accountSessionPrefix,
  isSessionId,
  listAccountSessions,
  requestWaCalls,
  WaCallsError,
  type WaCallsSession,
} from "@/lib/calls/wacalls-sessions";

export const runtime = "nodejs";

function replyToError(error: unknown) {
  if (error instanceof WaCallsError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  return toErrorResponse(error);
}

async function formatQr(raw: string) {
  if (/^data:image\/(png|jpeg|webp);base64,/.test(raw)) return raw;
  if (raw.startsWith("iVBORw0KGgo")) return `data:image/png;base64,${raw}`;
  return QRCode.toDataURL(raw, { margin: 2, scale: 8 });
}

function sessionPhone(jid?: string) {
  const digits = jid?.split(/[@:]/)[0]?.replace(/\D/g, "");
  return digits ? `+${digits}` : null;
}

function connected(session: WaCallsSession) {
  return { status: "connected", sessionId: session.id, phone: sessionPhone(session.jid), name: session.name };
}

function parseSessionId(request: NextRequest) {
  return request.nextUrl.searchParams.get("sessionId") ?? request.nextUrl.searchParams.get("id");
}

function selectSession(sessions: WaCallsSession[], id: unknown) {
  if (!isSessionId(id)) throw new WaCallsError(400, "Identificador da sessão inválido.");
  const session = sessions.find((candidate) => candidate.id === id);
  if (!session) throw new WaCallsError(404, "Sessão de voz não encontrada.");
  return session;
}

export async function GET(request: NextRequest) {
  try {
    const account = await requireRole("agent");
    const prefix = await accountSessionPrefix(account.accountId, request.headers.get("host") ?? request.nextUrl.host);
    const sessions = await listAccountSessions(prefix);
    const id = parseSessionId(request);
    const session = id === null ? (sessions.find((item) => item.paired) ?? sessions[0]) : selectSession(sessions, id);
    const base = {
      engineOnline: true,
      sessions: sessions.map(({ id, name, paired, state, jid }) => ({
        id, name, paired, state, phone: paired ? sessionPhone(jid) : null,
      })),
      sessionsCount: sessions.length,
    };
    if (session?.paired) return NextResponse.json({ ...base, ...connected(session) });

    if (session && hasMinRole(account.role, "admin")) {
      await ensureWaCallsListener();
      const qr = getLatestCachedQr(session.id);
      if (qr) return NextResponse.json({ ...base, status: "scan_qr", sessionId: session.id, qrCode: await formatQr(qr), phone: null });
    }

    return NextResponse.json({ ...base, status: session ? "pairing" : "disconnected", sessionId: session?.id ?? null, qrCode: null, phone: null });
  } catch (error) {
    return replyToError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const account = await requireRole("admin");
    const body = await request.json().catch(() => null);
    if (!body || !["start_session", "pair", "logout"].includes(body.action)) {
      throw new WaCallsError(400, "Ação de sessão inválida.");
    }
    if (body.action !== "start_session" && !isSessionId(body.sessionId)) {
      throw new WaCallsError(400, "Identificador da sessão inválido.");
    }

    const prefix = await accountSessionPrefix(account.accountId, request.headers.get("host") ?? request.nextUrl.host);
    let id: string;
    if (body.action === "start_session") {
      if (body.name !== undefined && (typeof body.name !== "string" || body.name.trim().length > 80)) {
        throw new WaCallsError(400, "Nome da sessão inválido.");
      }
      const name = body.name?.trim() || "Linha de Voz CRM";
      await ensureWaCallsListener();
      const response = await requestWaCalls("sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: prefix + name }),
      });
      const payload = await response.json().catch(() => null);
      if (!isSessionId(payload?.id)) throw new WaCallsError(502, "O motor não retornou o identificador da sessão.");
      id = selectSession(await listAccountSessions(prefix), payload.id).id;
    } else {
      const session = selectSession(await listAccountSessions(prefix), body.sessionId);
      id = session.id;
      if (body.action === "logout") {
        await requestWaCalls(`sessions/${id}/logout`, { method: "POST" });
        clearCachedQr(id);
        return NextResponse.json({ success: true, message: "Sessão desconectada." });
      }
      if (session.paired) return NextResponse.json({ success: true, ...connected(session) });
      await ensureWaCallsListener();
      clearCachedQr(id);
      await requestWaCalls(`sessions/${id}/pair`, { method: "POST" });
    }

    const qr = await waitForWaCallsQr(id);
    if (qr) return NextResponse.json({ success: true, status: "scan_qr", sessionId: id, qrCode: await formatQr(qr) });

    const session = selectSession(await listAccountSessions(prefix), id);
    return NextResponse.json({ success: true, ...(session.paired ? connected(session) : { status: "loading", sessionId: id }) });
  } catch (error) {
    return replyToError(error);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const account = await requireRole("admin");
    const id = parseSessionId(request);
    if (!isSessionId(id)) throw new WaCallsError(400, "Identificador da sessão inválido.");
    const prefix = await accountSessionPrefix(account.accountId, request.headers.get("host") ?? request.nextUrl.host);
    const session = selectSession(await listAccountSessions(prefix), id);
    await requestWaCalls(`sessions/${session.id}`, { method: "DELETE" });
    clearCachedQr(session.id);
    return NextResponse.json({ success: true, message: "Sessão de voz desvinculada com sucesso." });
  } catch (error) {
    return replyToError(error);
  }
}
