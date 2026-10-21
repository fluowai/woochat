// ============================================================
// Custom webhook header — validation rules.
//
// A customer's n8n Webhook node may ask for an authentication
// header (`X-Webhook-Token: <secret>`). We keep the NAME in clear
// (the UI shows it) and the VALUE encrypted at rest.
//
// Both end up in an outgoing HTTP request header, so they are
// validated against the HTTP rules before they are ever sent:
//
//   - the name must be a valid RFC 7230 `token` — no spaces, no
//     colon, no control characters. A name with a colon could
//     forge a second header line (`X: y\r\nHost: evil`).
//   - the value must not contain CR, LF or NUL (header injection).
//
// Pure module: no I/O, so the routes stay thin and the rules are
// unit-testable.
// ============================================================

/** RFC 7230 `token` — the characters allowed in a header field name. */
const HEADER_NAME_PATTERN = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/;

/** Longest header name we accept. */
export const MAX_HEADER_NAME_LEN = 120;

/** Longest header value we accept. */
export const MAX_HEADER_VALUE_LEN = 1024;

/** True when `name` is a legal HTTP header field name. */
export function isValidHeaderName(name: string): boolean {
  if (!name) return false;
  if (name.length > MAX_HEADER_NAME_LEN) return false;
  return HEADER_NAME_PATTERN.test(name);
}

/**
 * True when `value` is a legal HTTP header field value.
 *
 * Everything printable is allowed — the secret is opaque — but the
 * line breaks that would end the header early are not.
 */
export function isValidHeaderValue(value: string): boolean {
  if (value.length > MAX_HEADER_VALUE_LEN) return false;
  return !/[\r\n\0]/.test(value);
}
