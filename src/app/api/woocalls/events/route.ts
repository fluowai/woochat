import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { requireRole, toErrorResponse } from "@/lib/auth/account";
import { getWaCallsBaseUrl } from "@/lib/calls/wacalls-events";
import { accountSessionPrefix, listAccountSessions, WaCallsError } from "@/lib/calls/wacalls-sessions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function isResponseAborted(error: unknown, request: NextRequest) {
  if (request.signal.aborted) return true;
  if (!(error instanceof Error)) return false;
  return error.name === "AbortError" || error.name === "ResponseAborted" || error.message.includes("ResponseAborted");
}

export async function GET(request: NextRequest) {
  try {
    const { accountId } = await requireRole("admin");
    const prefix = await accountSessionPrefix(accountId, request.headers.get("host") ?? request.nextUrl.host);
    const allowed = new Set((await listAccountSessions(prefix)).map((session) => session.id));
    const sessionWasCreatedAfterConnect = allowed.size === 0;
    const upstream = await fetch(`${getWaCallsBaseUrl()}/api/events?clientId=woodesk-${randomUUID()}`, {
      headers: { Accept: "text/event-stream" },
      cache: "no-store",
      signal: request.signal,
    });
    if (!upstream.ok || !upstream.body) throw new WaCallsError(502, "Eventos de chamadas indisponíveis.");

    let buffer = "";
    const encoder = new TextEncoder();
    const filtered = upstream.body.pipeThrough(new TextDecoderStream()).pipeThrough(
      new TransformStream<string, Uint8Array>({
        async transform(chunk, controller) {
          buffer += chunk;
          const lines = buffer.split(/\r?\n/);
          buffer = lines.pop() ?? "";
          for (const line of lines) {
            if (!line.startsWith("data:")) continue;
            try {
              const event = JSON.parse(line.slice(5));
              if (!event || typeof event.sessionId !== "string") continue;
              if (!allowed.has(event.sessionId)) {
                // The browser opens this stream before the user creates a line.
                // Refresh the scoped list so the first QR event is not discarded.
                if (!sessionWasCreatedAfterConnect) continue;
                const current = await listAccountSessions(prefix);
                for (const session of current) allowed.add(session.id);
                if (!allowed.has(event.sessionId)) continue;
              }
              if (event.type === "session-qr" || event.type === "auth-state") {
                const notice = { type: event.type, sessionId: event.sessionId, qr: Boolean(event.qr), paired: event.paired === true };
                controller.enqueue(encoder.encode(`data: ${JSON.stringify(notice)}\n\n`));
              }
            } catch {
              // Ignore malformed events from the upstream stream.
            }
          }
        },
      }),
    );
    return new Response(filtered, {
      headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache, no-transform" },
    });
  } catch (error) {
    // EventSource reconnects and client navigation routinely abort a streaming
    // response. This is not an application error and must not be logged as one.
    if (isResponseAborted(error, request)) return new Response(null, { status: 204 });
    if (error instanceof WaCallsError) return NextResponse.json({ error: error.message }, { status: error.status });
    if (error instanceof TypeError) return NextResponse.json({ error: "Eventos de chamadas indisponíveis." }, { status: 502 });
    return toErrorResponse(error);
  }
}
