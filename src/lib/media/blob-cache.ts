/**
 * Shared loader for chat-media bytes.
 *
 * A `messages.media_url` is one of two very different things:
 *
 *   1. INBOUND — `/api/whatsapp/media/<mediaId>` or `/api/whatsapp/media/waha/...`,
 *      our own auth-gated proxy.
 *
 *   2. OUTBOUND — a public `chat-media` bucket URL (migration 023). Plain
 *      https that the browser fetches and caches like any other image.
 */

/** Prefix of the auth-gated proxy — these need a credentialed fetch. */
const PROXY_PREFIX = "/api/whatsapp/media/";

const MAX_CACHED = 30;

/** Insertion-ordered, so Map iteration order gives us LRU for free. */
const cache = new Map<string, Blob>();

/** In-flight loads, so N consumers of one URL share a single request. */
const inFlight = new Map<string, Promise<Blob>>();

/** Minimal `fetch` shape — injectable so the cache is testable. */
export type MediaFetch = (url: string) => Promise<Response>;

const defaultFetch: MediaFetch = (url) => fetch(url);

export class MediaResponseError extends Error {
  readonly status: number;

  constructor(status: number) {
    super(`Media request failed (${status})`);
    this.name = "MediaResponseError";
    this.status = status;
  }
}

/**
 * Rewrite internal/localhost WAHA media URLs (`http://localhost:3000/api/files/...`
 * or `http://woocrm-waha:3000/api/files/...`) to the CRM's authenticated proxy
 * route `/api/whatsapp/media/waha/...` so the browser never attempts to connect
 * directly to `localhost:3000`.
 */
export function normalizeMediaUrl(url: string | undefined | null): string | undefined {
  if (!url) return undefined;
  const match = url.match(/^https?:\/\/[^/]+\/api\/files\/(.+)$/);
  if (match) {
    return `/api/whatsapp/media/waha/${match[1]}`;
  }
  if (url.startsWith("/api/files/")) {
    return `/api/whatsapp/media/waha/${url.slice("/api/files/".length)}`;
  }
  return url;
}

/** True for inbound media that has to be pulled through our proxy. */
export function isProxiedMediaUrl(url: string): boolean {
  const normalized = normalizeMediaUrl(url) ?? url;
  return normalized.startsWith(PROXY_PREFIX);
}

function remember(url: string, blob: Blob): void {
  cache.set(url, blob);
  while (cache.size > MAX_CACHED) {
    const oldest = cache.keys().next().value;
    if (oldest === undefined) break;
    cache.delete(oldest);
  }
}

export async function loadMediaBlob(
  url: string,
  fetchImpl: MediaFetch = defaultFetch,
): Promise<Blob> {
  const fetchUrl = normalizeMediaUrl(url) ?? url;

  if (!isProxiedMediaUrl(fetchUrl)) {
    const res = await fetchImpl(fetchUrl);
    if (!res.ok) throw new MediaResponseError(res.status);
    return res.blob();
  }

  const cached = cache.get(fetchUrl);
  if (cached) {
    cache.delete(fetchUrl);
    cache.set(fetchUrl, cached);
    return cached;
  }

  const pending = inFlight.get(fetchUrl);
  if (pending) return pending;

  const load = (async () => {
    const res = await fetchImpl(fetchUrl);
    if (!res.ok) throw new MediaResponseError(res.status);
    const blob = await res.blob();
    remember(fetchUrl, blob);
    return blob;
  })();

  inFlight.set(fetchUrl, load);
  try {
    return await load;
  } finally {
    inFlight.delete(fetchUrl);
  }
}

/** Test seam — drops everything the cache is holding. */
export function __resetMediaBlobCache(): void {
  cache.clear();
  inFlight.clear();
}
