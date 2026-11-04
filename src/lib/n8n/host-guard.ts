// ============================================================
// Host guard for customer-supplied n8n instance URLs.
//
// The n8n base URL is chosen by an account admin, and the server
// makes the request — so an unguarded fetch is a Server-Side Request
// Forgery primitive: a URL pointing at `127.0.0.1`, a cloud metadata
// IP (`169.254.169.254`), or an RFC1918 host would let a tenant probe
// / POST to internal services from the app's network.
//
// The complication is that n8n is very often SELF-HOSTED on a private
// network (`http://n8n.local:5678`, `http://10.0.0.12:5678`). A
// blanket public-only rule would make the integration useless for the
// majority of its users, so — exactly like the OpenAI-compatible
// provider (`src/lib/ai/providers/openai-compatible.ts`) — the
// operator controls it with env vars, never the tenant:
//
//   N8N_ALLOWED_PRIVATE_HOSTS  exact hostnames/IPs allowed to be
//                              private (comma-separated).
//   N8N_ALLOW_PRIVATE_HOSTS    "true" allows ANY private/LAN address
//                              (opt-in for on-premise deployments).
//
// The cloud metadata address stays blocked in blanket mode: it is the
// single most valuable SSRF target and no legitimate n8n deployment
// lives there. An operator who really needs it can name it explicitly
// in N8N_ALLOWED_PRIVATE_HOSTS.
//
// Redirects are not followed at the call site (`redirect: 'manual'`),
// so a public URL can't 3xx-bounce into an internal one. DNS
// rebinding remains a residual risk — pinning the resolved IP into
// the socket isn't exposed by `fetch`.
// ============================================================

import { isDeliverableUrl, isPrivateOrReservedIp } from '@/lib/webhooks/ssrf';

/** Exact hosts the operator allows to be private. */
const PRIVATE_HOST_ALLOWLIST_ENV = 'N8N_ALLOWED_PRIVATE_HOSTS';

/** Blanket opt-in for on-premise (private/LAN) n8n instances. */
const ALLOW_ALL_PRIVATE_ENV = 'N8N_ALLOW_PRIVATE_HOSTS';

/** The cloud metadata address — never reachable, not even in blanket mode. */
const METADATA_ADDRESSES = new Set(['169.254.169.254', 'fd00:ec2::254']);

function normalizeHost(host: string): string {
  return host
    .trim()
    .toLowerCase()
    .replace(/^\[|\]$/g, '')
    .replace(/\.$/, '');
}

/** The operator's explicit private-host allow-list. */
export function allowedPrivateHosts(): Set<string> {
  return new Set(
    (process.env[PRIVATE_HOST_ALLOWLIST_ENV] ?? '')
      .split(',')
      .map(normalizeHost)
      .filter(Boolean)
  );
}

/** True when the operator opted into blanket private/LAN access. */
export function allowsAllPrivateHosts(): boolean {
  const raw = (process.env[ALLOW_ALL_PRIVATE_ENV] ?? '').trim().toLowerCase();
  return raw === 'true' || raw === '1' || raw === 'yes';
}

/** True for the cloud metadata address (in either spelling). */
export function isMetadataAddress(host: string): boolean {
  const bare = normalizeHost(host);
  if (METADATA_ADDRESSES.has(bare)) return true;
  // The whole 169.254.0.0/16 link-local block is metadata space in
  // practice; block it wholesale rather than one address.
  return /^169\.254\.\d{1,3}\.\d{1,3}$/.test(bare);
}

export type N8nHostVerdict =
  | { allowed: true }
  | { allowed: false; reason: 'invalid_url' | 'blocked_host' };

/**
 * Decide whether the server may talk to this URL.
 *
 * Resolves DNS, so it is async; call it before persisting a base URL
 * and again before each outbound request.
 */
export async function checkN8nUrl(rawUrl: string): Promise<N8nHostVerdict> {
  let host: string;
  let protocol: string;
  try {
    const url = new URL(rawUrl);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      return { allowed: false, reason: 'invalid_url' };
    }
    protocol = url.protocol;
    host = normalizeHost(url.hostname);
    if (!host) return { allowed: false, reason: 'invalid_url' };
  } catch {
    return { allowed: false, reason: 'invalid_url' };
  }

  // An explicitly named host is trusted as-is (the operator wrote it
  // down, including the metadata address if they really meant it).
  if (allowedPrivateHosts().has(host)) return { allowed: true };

  // The metadata address is never implicitly reachable.
  if (isMetadataAddress(host))
    return { allowed: false, reason: 'blocked_host' };

  if (allowsAllPrivateHosts()) {
    // Blanket mode still refuses a literal private IP that the
    // operator has not vouched for? No — the operator HAS vouched for
    // all of them with the flag. The metadata check above is the one
    // exception.
    return { allowed: true };
  }

  // Plain HTTP sends the customer's API key in cleartext, so it is
  // only accepted for the on-premise instances the operator has
  // explicitly opened up. This mirrors the OpenAI-compatible
  // provider's rule (`src/lib/ai/providers/openai-compatible.ts`).
  if (protocol === 'http:') {
    return { allowed: false, reason: 'blocked_host' };
  }

  try {
    const deliverable = await isDeliverableUrl(rawUrl, {
      allowPrivateHosts: allowedPrivateHosts(),
    });
    return deliverable
      ? { allowed: true }
      : { allowed: false, reason: 'blocked_host' };
  } catch {
    return { allowed: false, reason: 'blocked_host' };
  }
}

/**
 * True when a host is a private/reserved address. Used by the
 * dispatcher to decide whether a stored connection still points
 * somewhere reachable under the current operator policy.
 */
export function isPrivateHost(host: string): boolean {
  return isPrivateOrReservedIp(normalizeHost(host));
}
