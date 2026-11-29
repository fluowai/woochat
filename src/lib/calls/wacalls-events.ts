/**
 * Server-side SSE event listener and QR cache for WaCalls.
 * WaCalls (Go + whatsmeow) emits pairing QR codes exclusively via Server-Sent Events
 * at GET /api/events, rather than embedding them in GET /api/sessions JSON.
 */

interface QrEntry {
  qr: string;
  timestamp: number;
}

interface BrokerEvent {
  type: string;
  sessionId?: string;
  qr?: string;
  paired?: boolean;
  state?: string;
  [key: string]: unknown;
}

// Global cache across server requests in the Node process
const globalQrCache = new Map<string, QrEntry>();
let isListening = false;
let abortController: AbortController | null = null;
let listenerReady: Promise<void> | null = null;
let markListenerReady: (() => void) | null = null;
const qrWaiters = new Map<string, Array<(qr: string) => void>>();

export function getWaCallsBaseUrl(): string {
  const url =
    process.env.WACALLS_BASE_URL ||
    process.env.WOOCALLS_BASE_URL ||
    process.env.WACALLS_HTTP_URL ||
    'http://woocrm-wacalls:8080';
  return url.replace(/\/+$/, '');
}

/**
 * Gets the most recently cached QR code for a session if still valid (< 60s old).
 */
export function getLatestCachedQr(sessionId: string): string | null {
  cleanExpired();
  return globalQrCache.get(sessionId)?.qr ?? null;
}

export function clearCachedQr(sessionId: string): void {
  globalQrCache.delete(sessionId);
}

/**
 * Clears expired QR codes (older than 75 seconds).
 */
function cleanExpired() {
  const now = Date.now();
  for (const [sid, entry] of globalQrCache.entries()) {
    if (now - entry.timestamp > 75000) {
      globalQrCache.delete(sid);
    }
  }
}

/**
 * Waits for a QR code to be emitted by WaCalls for up to `timeoutMs` (default 20000ms).
 */
export async function waitForWaCallsQr(
  sessionId: string,
  timeoutMs = 20000
): Promise<string | null> {
  ensureWaCallsListener();

  // If already cached within the last 40 seconds, return immediately
  const existing = getLatestCachedQr(sessionId);
  if (existing) {
    return existing;
  }

  return new Promise<string | null>((resolve) => {
    let timer: NodeJS.Timeout;

    const onQrReceived = (qr: string) => {
      clearTimeout(timer);
      resolve(qr);
    };

    const list = qrWaiters.get(sessionId) || [];
    list.push(onQrReceived);
    qrWaiters.set(sessionId, list);

    timer = setTimeout(() => {
      // Remove waiter on timeout
      const remaining = (qrWaiters.get(sessionId) || []).filter((cb) => cb !== onQrReceived);
      if (remaining.length) qrWaiters.set(sessionId, remaining);
      else qrWaiters.delete(sessionId);
      resolve(getLatestCachedQr(sessionId));
    }, timeoutMs);
  });
}

function notifyWaiters(sessionId: string, qr: string) {
  const specific = qrWaiters.get(sessionId) || [];
  qrWaiters.delete(sessionId);
  for (const cb of specific) {
    try {
      cb(qr);
    } catch {}
  }

}

/**
 * Ensures an active SSE connection to WaCalls /api/events.
 * Automatically reconnects if dropped.
 */
export async function ensureWaCallsListener() {
  if (isListening && listenerReady) {
    await Promise.race([
      listenerReady,
      new Promise<void>((resolve) => setTimeout(resolve, 3000)),
    ]);
    return;
  }
  isListening = true;
  listenerReady = new Promise<void>((resolve) => {
    markListenerReady = resolve;
  });

  startListenerLoop().catch(() => {
    isListening = false;
    markListenerReady?.();
    markListenerReady = null;
  });

  await Promise.race([
    listenerReady,
    new Promise<void>((resolve) => setTimeout(resolve, 3000)),
  ]);
}

async function startListenerLoop() {
  const baseUrl = getWaCallsBaseUrl();

  while (isListening) {
    try {
      abortController = new AbortController();
      const res = await fetch(`${baseUrl}/api/events?clientId=woocrm-internal`, {
        headers: { Accept: 'text/event-stream' },
        signal: abortController.signal,
      });

      if (!res.ok || !res.body) {
        throw new Error(`SSE connect failed: ${res.status}`);
      }

      markListenerReady?.();
      markListenerReady = null;

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (line.startsWith('data:')) {
            const jsonStr = line.slice(5).trim();
            if (!jsonStr) continue;

            try {
              const event: BrokerEvent = JSON.parse(jsonStr);

              if (event.type === 'session-qr' && event.sessionId && event.qr) {
                globalQrCache.set(event.sessionId, {
                  qr: event.qr,
                  timestamp: Date.now(),
                });
                notifyWaiters(event.sessionId, event.qr);
              } else if (event.type === 'auth-state' && event.sessionId) {
                if (event.qr) {
                  globalQrCache.set(event.sessionId, {
                    qr: event.qr,
                    timestamp: Date.now(),
                  });
                  notifyWaiters(event.sessionId, event.qr);
                }
                if (event.paired) {
                  globalQrCache.delete(event.sessionId);
                }
              }
            } catch {}
          }
        }
      }
    } catch {
      // Reconnect after delay
    }

    if (!isListening) break;
    await new Promise((r) => setTimeout(r, 2000));
  }
}

export function stopWaCallsListener() {
  isListening = false;
  if (abortController) {
    abortController.abort();
    abortController = null;
  }
  listenerReady = null;
  markListenerReady = null;
}

