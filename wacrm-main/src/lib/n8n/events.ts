// ============================================================
// n8n event vocabulary — pure, no I/O.
//
// The set of CRM events a customer's n8n workflow can react to.
//
// It is deliberately the SAME vocabulary as the outbound webhooks
// (`src/lib/webhooks/events.ts`): both are fed from the same three
// dispatch points in the inbound WhatsApp webhook, so one event
// name means the same thing on both transports. Adding an event is
// one entry in `WEBHOOK_EVENTS` plus a dispatch call at the source
// of the event (the DB stores subscriptions as a free `text[]`, so
// no migration is needed — same model as API scopes).
// ============================================================

import {
  WEBHOOK_EVENTS,
  WEBHOOK_EVENT_DESCRIPTIONS,
  isWebhookEvent,
  type WebhookEvent,
} from '@/lib/webhooks/events';

/** Every CRM event an n8n workflow can subscribe to. */
export const N8N_EVENTS = WEBHOOK_EVENTS;

/** The event type used across the n8n integration. */
export type N8nEvent = WebhookEvent;

/** Human-readable descriptions (surfaced in the settings UI). */
export const N8N_EVENT_DESCRIPTIONS: Record<N8nEvent, string> =
  WEBHOOK_EVENT_DESCRIPTIONS;

/** Type-narrow an unknown value into a valid `N8nEvent`. */
export function isN8nEvent(value: unknown): value is N8nEvent {
  return isWebhookEvent(value);
}

/**
 * Validate + de-duplicate a caller-supplied event list. Returns the
 * cleaned list, or `null` if any entry is unknown (callers turn that
 * into a 400). An empty list is rejected as `null` too — a workflow
 * subscribed to nothing is almost certainly a mistake.
 */
export function normalizeEvents(input: unknown): N8nEvent[] | null {
  if (!Array.isArray(input) || input.length === 0) return null;
  const out: N8nEvent[] = [];
  for (const entry of input) {
    if (!isN8nEvent(entry)) return null;
    if (!out.includes(entry)) out.push(entry);
  }
  return out;
}
