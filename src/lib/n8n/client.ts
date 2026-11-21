// ============================================================
// n8n public API v1 client — pure, no I/O beyond `fetch`.
//
// Every call talks to `<base>/api/v1/...` with the customer's API
// key in the `X-N8N-API-KEY` header (n8n does NOT accept
// `Authorization: Bearer` for API keys — the header name matters).
// See https://docs.n8n.io/connect/n8n-api/authentication.
//
// Two surfaces are used, and it matters which is which:
//
//   API surface  — `<base>/api/v1/*`, authenticated with the API key.
//                  Used to LIST and ACTIVATE workflows, and to read
//                  the workflow definition (which is where we learn
//                  the webhook path).
//
//   Webhook surface — `<base>/webhook/<path>`, NOT authenticated by
//                  the API key. This is how a workflow is actually
//                  started: n8n's public API has no "run this
//                  workflow" endpoint, so a workflow is started by
//                  hitting the trigger. Only workflows with a Webhook
//                  node can be started this way.
//
// The API key is a bearer credential for the customer's instance, so
// it never leaves the server: this module is only imported from
// server code (route handlers, the dispatcher).
// ============================================================

import type {
  N8nTrigger,
  N8nTriggerType,
  N8nWorkflow,
  N8nWorkflowList,
  N8nWorkflowNode,
} from './types';

/** The API version we speak. n8n keeps v1 stable. */
export const N8N_API_VERSION = 'v1';

/** Default per-request timeout. n8n can be slow to answer a cold page. */
export const N8N_REQUEST_TIMEOUT_MS = 15000;

/** n8n caps `limit` at 250. */
export const N8N_MAX_PAGE_SIZE = 250;

/** Hard stop for the cursor walk, so a misbehaving instance can't spin us. */
export const N8N_MAX_PAGES = 10;

/**
 * A failed n8n call. `code` is a stable machine-readable reason the
 * API routes map onto HTTP statuses; `message` is the text n8n
 * returned (or a short description of the transport failure).
 */
export class N8nError extends Error {
  readonly code:
    | 'invalid_url'
    | 'unauthorized'
    | 'forbidden'
    | 'not_found'
    | 'bad_request'
    | 'rate_limited'
    | 'network'
    | 'timeout'
    | 'response';
  readonly status: number;

  constructor(code: N8nError['code'], message: string, status = 0) {
    super(message);
    this.name = 'N8nError';
    this.code = code;
    this.status = status;
  }
}

/** The credentials a call needs. */
export interface N8nCredentials {
  /** Normalized instance root, e.g. `https://n8n.exemplo.com.br`. */
  baseUrl: string;
  /** The customer's n8n API key (plaintext, server-side only). */
  apiKey: string;
  /**
   * Optional override for the webhook surface. n8n lets an operator
   * run the editor on one host (`N8N_EDITOR_BASE_URL`) and the
   * webhooks on another (`WEBHOOK_URL`); when they differ, the
   * customer sets this. Falls back to `baseUrl`.
   */
  webhookBaseUrl?: string | null;
}

// ------------------------------------------------------------
// URL helpers
// ------------------------------------------------------------

/**
 * Normalize a customer-supplied instance URL.
 *
 * Accepts what people actually paste:
 *   - `n8n.exemplo.com.br`            → `https://n8n.exemplo.com.br`
 *   - `https://n8n.exemplo.com.br/`   → `https://n8n.exemplo.com.br`
 *   - `https://n8n.exemplo.com.br/api/v1` → `https://n8n.exemplo.com.br`
 *
 * A path prefix is preserved (`https://host/n8n` stays as-is) because
 * n8n is often mounted under one. Returns null for anything that is
 * not an absolute http(s) URL.
 */
export function normalizeBaseUrl(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const trimmed = input.trim();
  if (!trimmed) return null;

  // A scheme we don't speak (`ftp://…`, `javascript:…`) is rejected
  // outright rather than being mangled into an https URL. `host:port`
  // is not a scheme — the port is numeric — so it still gets https://
  // prepended below.
  const scheme = trimmed.match(/^([a-z][a-z0-9+.-]*):(.*)$/i);
  if (scheme) {
    const [, name, rest] = scheme;
    const isHierarchical = rest.startsWith('//');
    const isPort = /^\d/.test(rest);
    if (!isPort) {
      if (!/^https?$/i.test(name) || !isHierarchical) return null;
    }
  }

  const withProtocol = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;

  let url: URL;
  try {
    url = new URL(withProtocol);
  } catch {
    return null;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
  if (!url.hostname) return null;

  // Query strings and fragments are meaningless on an instance root.
  url.search = '';
  url.hash = '';

  // Drop a pasted API root — we append the version ourselves.
  let path = url.pathname.replace(/\/+$/, '');
  path = path.replace(/\/api\/v\d+$/i, '');
  path = path.replace(/\/api$/i, '');

  const port = url.port ? `:${url.port}` : '';
  return `${url.protocol}//${url.hostname.toLowerCase()}${port}${path}`;
}

/** Build an API URL under the instance root. */
export function apiUrl(
  baseUrl: string,
  path: string,
  query?: Record<string, string | number | boolean | undefined | null>
): string {
  const root = baseUrl.replace(/\/+$/, '');
  const suffix = path.startsWith('/') ? path : `/${path}`;
  const url = new URL(`${root}/api/${N8N_API_VERSION}${suffix}`);
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value === undefined || value === null || value === '') continue;
      url.searchParams.set(key, String(value));
    }
  }
  return url.toString();
}

/**
 * Build the webhook URL that starts a workflow.
 *
 * The path comes from the customer's own n8n definition, so it is not
 * attacker-controlled in the usual sense — but it is still a path we
 * concatenate into a URL, and `..` segments would let a workflow
 * definition escape the `/webhook/` prefix onto another path of the
 * customer's host. Reject those rather than normalising them.
 */
export function webhookUrl(webhookBaseUrl: string, path: string): string {
  const clean = path.replace(/^\/+|\/+$/g, '');
  if (!clean) {
    throw new N8nError('bad_request', 'The workflow has no webhook path');
  }
  if (clean.split('/').some((segment) => segment === '..' || segment === '.')) {
    throw new N8nError(
      'bad_request',
      'The workflow webhook path is not a valid path'
    );
  }
  const root = webhookBaseUrl.replace(/\/+$/, '');
  return `${root}/webhook/${clean}`;
}

// ------------------------------------------------------------
// Trigger detection
// ------------------------------------------------------------

/** Node types that expose an inbound HTTP path. */
const WEBHOOK_NODE_TYPES = new Set([
  'n8n-nodes-base.webhook',
  'n8n-nodes-base.formtrigger',
]);

/** Node types that fire on their own schedule. */
const SCHEDULE_NODE_TYPES = new Set([
  'n8n-nodes-base.scheduletrigger',
  'n8n-nodes-base.cron',
  'n8n-nodes-base.interval',
  'n8n-nodes-base.schedule',
]);

/** Node types that only a human can start. */
const MANUAL_NODE_TYPES = new Set(['n8n-nodes-base.manualtrigger']);

/** Read a string parameter off a node, tolerating n8n's loose typing. */
function nodeParam(node: N8nWorkflowNode, key: string): string | null {
  const value = node.parameters?.[key];
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

/**
 * Work out how (or whether) a workflow can be started from outside.
 *
 * Only a Webhook node gives us a path we can POST to, so only that
 * kind is externally triggerable. Everything else is reported
 * faithfully so the UI can tell the customer why their workflow
 * won't react to CRM events.
 */
export function detectTrigger(
  nodes: N8nWorkflowNode[] | undefined | null
): N8nTrigger {
  const list = Array.isArray(nodes) ? nodes : [];

  for (const node of list) {
    const type = node?.type;
    if (!type) continue;
    if (WEBHOOK_NODE_TYPES.has(type)) {
      const rawMethod = nodeParam(node, 'httpMethod');
      const method: 'GET' | 'POST' =
        rawMethod?.toUpperCase() === 'GET' ? 'GET' : 'POST';
      return { type: 'webhook', path: nodeParam(node, 'path'), method };
    }
  }

  for (const node of list) {
    const type = node?.type;
    if (type && SCHEDULE_NODE_TYPES.has(type)) {
      return { type: 'schedule', path: null, method: 'POST' };
    }
  }

  for (const node of list) {
    const type = node?.type;
    if (type && MANUAL_NODE_TYPES.has(type)) {
      return { type: 'manual', path: null, method: 'POST' };
    }
  }

  return { type: 'other', path: null, method: 'POST' };
}

/** True when a trigger can actually be invoked by us. */
export function isDispatchableTrigger(trigger: N8nTrigger): boolean {
  return trigger.type === 'webhook' && !!trigger.path;
}

// ------------------------------------------------------------
// HTTP
// ------------------------------------------------------------

interface N8nRequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  path: string;
  query?: Record<string, string | number | boolean | undefined | null>;
  body?: unknown;
  timeoutMs?: number;
  /** Skip the API key header (used for the webhook surface). */
  anonymous?: boolean;
  /** Extra headers (e.g. a webhook's custom auth header). */
  headers?: Record<string, string>;
}

/** Pull a human-readable message out of an n8n error body. */
function extractErrorMessage(body: unknown): string | null {
  if (!body || typeof body !== 'object') return null;
  const record = body as Record<string, unknown>;
  for (const key of ['message', 'error', 'hint', 'code']) {
    const value = record[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return null;
}

/** Clean up response text, extracting HTML title if a proxy or web server returned an error page. */
function cleanResponseText(text: string, status: number): string {
  const trimmed = text.trim();
  if (trimmed.startsWith('<')) {
    const titleMatch = trimmed.match(/<title>([^<]+)<\/title>/i);
    if (titleMatch && titleMatch[1].trim()) {
      return titleMatch[1].trim();
    }
    return `n8n server responded with status ${status}`;
  }
  return trimmed ? trimmed.slice(0, 300) : `n8n responded with status ${status}`;
}

/** Map an HTTP status onto a stable error code. */
function statusToCode(status: number): N8nError['code'] {
  if (status === 401) return 'unauthorized';
  if (status === 403) return 'forbidden';
  if (status === 404) return 'not_found';
  if (status === 429) return 'rate_limited';
  if (status >= 400 && status < 500) return 'bad_request';
  return 'response';
}

/**
 * Perform one call against the n8n API and return the parsed body.
 * Throws `N8nError` for every failure mode (transport included) so
 * callers have a single error type to handle.
 */
export async function n8nRequest<T = unknown>(
  credentials: N8nCredentials,
  options: N8nRequestOptions
): Promise<T> {
  const url = apiUrl(credentials.baseUrl, options.path, options.query);

  const headers: Record<string, string> = {
    Accept: 'application/json',
    'User-Agent': 'Woodesk-CRM/0.8.0 (n8n-client)',
  };
  if (!options.anonymous) {
    headers['X-N8N-API-KEY'] = credentials.apiKey;
  }
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options.headers) Object.assign(headers, options.headers);

  let res: Response;
  try {
    res = await fetch(url, {
      method: options.method ?? 'GET',
      headers,
      body:
        options.body === undefined ? undefined : JSON.stringify(options.body),
      // Do NOT follow redirects: a public URL could 3xx-bounce to an
      // internal address, bypassing the host guard on the base URL.
      redirect: 'manual',
      signal: AbortSignal.timeout(options.timeoutMs ?? N8N_REQUEST_TIMEOUT_MS),
    });
  } catch (err) {
    const isTimeout =
      err instanceof Error &&
      (err.name === 'TimeoutError' || err.name === 'AbortError');
    throw new N8nError(
      isTimeout ? 'timeout' : 'network',
      isTimeout
        ? 'The n8n instance did not answer in time'
        : `Could not reach the n8n instance: ${err instanceof Error ? err.message : String(err)}`
    );
  }

  const text = await res.text().catch(() => '');
  let parsed: unknown = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }
  }

  if (!res.ok) {
    const message =
      extractErrorMessage(parsed) ?? cleanResponseText(text, res.status);
    throw new N8nError(statusToCode(res.status), message, res.status);
  }

  return parsed as T;
}

// ------------------------------------------------------------
// Endpoints
// ------------------------------------------------------------

/** One page of the customer's workflows. */
export async function listWorkflows(
  credentials: N8nCredentials,
  options: { limit?: number; cursor?: string | null; active?: boolean } = {}
): Promise<N8nWorkflowList> {
  const body = await n8nRequest<N8nWorkflowList | N8nWorkflow[]>(credentials, {
    path: '/workflows',
    query: {
      limit: Math.min(
        Math.max(options.limit ?? N8N_MAX_PAGE_SIZE, 1),
        N8N_MAX_PAGE_SIZE
      ),
      cursor: options.cursor ?? undefined,
      active: options.active === undefined ? undefined : options.active,
    },
  });

  // The documented shape is `{ data, nextCursor }`, but some versions
  // and proxies hand back a bare array. Accept both.
  if (Array.isArray(body)) {
    return { data: body as N8nWorkflow[], nextCursor: null };
  }
  const list = body as Partial<N8nWorkflowList> | null;
  return {
    data: Array.isArray(list?.data) ? list.data : [],
    nextCursor: typeof list?.nextCursor === 'string' ? list.nextCursor : null,
  };
}

/**
 * Walk the cursor pagination and return every workflow the customer
 * has. Bounded by `N8N_MAX_PAGES` so a broken instance can't spin us.
 */
export async function listAllWorkflows(
  credentials: N8nCredentials
): Promise<N8nWorkflow[]> {
  const all: N8nWorkflow[] = [];
  let cursor: string | null = null;

  for (let page = 0; page < N8N_MAX_PAGES; page++) {
    const result = await listWorkflows(credentials, { cursor });
    all.push(...result.data);
    if (!result.nextCursor) break;
    cursor = result.nextCursor;
  }

  return all;
}

/**
 * Read one workflow's full definition. The list endpoint already
 * includes the nodes, but the detail endpoint is the authoritative
 * source for the trigger we are about to wire up.
 */
export async function getWorkflow(
  credentials: N8nCredentials,
  workflowId: string
): Promise<N8nWorkflow> {
  const body = await n8nRequest<N8nWorkflow | { data: N8nWorkflow }>(
    credentials,
    { path: `/workflows/${encodeURIComponent(workflowId)}` }
  );
  if (body && typeof body === 'object' && 'data' in body && body.data) {
    return body.data;
  }
  return body as N8nWorkflow;
}

/** Turn a workflow on in n8n (its production webhook starts serving). */
export async function activateWorkflow(
  credentials: N8nCredentials,
  workflowId: string
): Promise<void> {
  await n8nRequest(credentials, {
    method: 'POST',
    path: `/workflows/${encodeURIComponent(workflowId)}/activate`,
    body: {},
  });
}

/** Turn a workflow off in n8n. */
export async function deactivateWorkflow(
  credentials: N8nCredentials,
  workflowId: string
): Promise<void> {
  await n8nRequest(credentials, {
    method: 'POST',
    path: `/workflows/${encodeURIComponent(workflowId)}/deactivate`,
    body: {},
  });
}

/**
 * Connectivity probe. Listing one workflow is enough to prove both
 * that the host is reachable and that the API key is accepted (a bad
 * key answers 401 before any data is returned).
 */
export async function testConnection(
  credentials: N8nCredentials
): Promise<{ workflowCount: number }> {
  const result = await listWorkflows(credentials, { limit: 1 });
  return { workflowCount: result.data.length };
}

/**
 * POST an event payload to a workflow's webhook.
 *
 * This is the ONLY way to start an n8n workflow from outside: the
 * public API has no run endpoint. The webhook is unauthenticated by
 * default, so a customer whose Webhook node asks for a header has to
 * give us that header (see `webhook_header_*` on the selection).
 */
export async function callWebhook(
  credentials: N8nCredentials,
  options: {
    path: string;
    method?: 'GET' | 'POST';
    payload: unknown;
    headers?: Record<string, string>;
    timeoutMs?: number;
  }
): Promise<{ status: number; body: string }> {
  const root = credentials.webhookBaseUrl || credentials.baseUrl;
  const url = webhookUrl(root, options.path);
  const method = options.method ?? 'POST';

  const headers: Record<string, string> = {
    Accept: 'application/json',
    'User-Agent': 'Woodesk-CRM/0.8.0 (n8n-client)',
  };
  if (options.headers) Object.assign(headers, options.headers);

  let target = url;
  if (method === 'GET') {
    const parsed = new URL(url);
    parsed.searchParams.set('event', 'woodesk');
    parsed.searchParams.set('payload', JSON.stringify(options.payload));
    target = parsed.toString();
  } else {
    headers['Content-Type'] = 'application/json';
  }

  let res: Response;
  try {
    res = await fetch(target, {
      method,
      headers,
      body: method === 'GET' ? undefined : JSON.stringify(options.payload),
      redirect: 'manual',
      signal: AbortSignal.timeout(options.timeoutMs ?? N8N_REQUEST_TIMEOUT_MS),
    });
  } catch (err) {
    const isTimeout =
      err instanceof Error &&
      (err.name === 'TimeoutError' || err.name === 'AbortError');
    throw new N8nError(
      isTimeout ? 'timeout' : 'network',
      isTimeout
        ? 'The n8n webhook did not answer in time'
        : `Could not reach the n8n webhook: ${err instanceof Error ? err.message : String(err)}`
    );
  }

  const body = await res.text().catch(() => '');
  if (!res.ok) {
    const message =
      extractErrorMessage(safeJson(body)) ?? cleanResponseText(body, res.status);
    throw new N8nError(statusToCode(res.status), message, res.status);
  }
  return { status: res.status, body };
}

/** Parse JSON without throwing. */
function safeJson(text: string): unknown {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** Map a trigger type onto the value stored in the DB. */
export function triggerTypeOf(trigger: N8nTrigger): N8nTriggerType {
  return trigger.type;
}
