// ============================================================
// n8n event dispatch — CRM events → the customer's n8n workflows.
//
// This is the payload side of the integration. When something
// happens in the CRM (an inbound WhatsApp message, a new
// conversation, a delivery-status change) we POST the event to every
// n8n workflow the account selected for that event.
//
// How a workflow is started
// -------------------------
// n8n's public API has NO "run this workflow" endpoint — a workflow
// is started by its trigger. The only externally callable trigger is
// a Webhook node, so the selected workflow's webhook path (detected
// from its definition when it was selected) is what we call:
// `<base>/webhook/<path>`.
//
// The payload is byte-for-byte the same shape as the outbound
// webhook payload (`src/lib/webhooks/deliver.ts`), so a customer who
// already parses Woodesk webhooks can reuse that code in an n8n Code
// node.
//
// Failure semantics
// ------------------
// Best-effort, exactly like the webhook fan-out: this runs inside
// the inbound webhook's `after()` block, where a failed delivery must
// not affect the 200 OK returned to Meta. It never throws. Every
// attempt is written to `n8n_executions` so the customer (and
// support) can see what happened.
// ============================================================

import { randomUUID } from 'node:crypto';

import type { SupabaseClient } from '@supabase/supabase-js';

import { callWebhook, N8nError, type N8nCredentials } from './client';
import { checkN8nUrl } from './host-guard';
import {
  loadConnection,
  listDispatchTargets,
  logExecution,
  type N8nConnection,
} from './store';
import type { N8nEvent } from './events';

/** Per-workflow timeout. Kept short — this runs in `after()`. */
export const N8N_DISPATCH_TIMEOUT_MS = 10000;

/**
 * Re-check the operator's host policy for every host a dispatch will
 * touch: the API root AND the webhook root (n8n may serve webhooks
 * from a different host — `WEBHOOK_URL`).
 *
 * Both are validated when the connection is saved, but the policy may
 * change afterwards — the operator can turn `N8N_ALLOW_PRIVATE_HOSTS`
 * off at any time — so the guard runs again on every dispatch.
 */
async function hostsAllowed(connection: N8nConnection): Promise<boolean> {
  const urls = [connection.baseUrl];
  if (connection.webhookBaseUrl) urls.push(connection.webhookBaseUrl);

  for (const url of urls) {
    const verdict = await checkN8nUrl(url);
    if (!verdict.allowed) {
      console.warn(`[n8n] refusing to dispatch to ${url} (${verdict.reason})`);
      return false;
    }
  }
  return true;
}

/** The payload we push to the customer's n8n webhook. */
export interface N8nEventPayload {
  id: string;
  event: N8nEvent;
  occurred_at: string;
  account_id: string;
  data: unknown;
}

/** Build the payload for an event. */
export function buildEventPayload(
  accountId: string,
  event: N8nEvent,
  data: unknown
): N8nEventPayload {
  return {
    id: randomUUID(),
    event,
    occurred_at: new Date().toISOString(),
    account_id: accountId,
    data,
  };
}

/**
 * Deliver `event` (+ `data`) to every selected n8n workflow of
 * `accountId` that subscribes to it. Never throws.
 */
export async function dispatchN8nEvent(
  db: SupabaseClient,
  accountId: string,
  event: N8nEvent,
  data: unknown
): Promise<void> {
  try {
    const targets = await listDispatchTargets(db, accountId, event);
    if (targets.length === 0) return;

    const connection = await loadConnection(db, accountId);
    if (!connection || !connection.isActive) return;

    // The operator's host policy is re-checked on every dispatch: it
    // may have changed since the connection was saved.
    if (!(await hostsAllowed(connection))) return;

    const credentials: N8nCredentials = {
      baseUrl: connection.baseUrl,
      apiKey: connection.apiKey,
      webhookBaseUrl: connection.webhookBaseUrl,
    };

    const payload = buildEventPayload(accountId, event, data);

    await Promise.allSettled(
      targets.map((target) =>
        deliverToWorkflow(db, credentials, target, payload, event)
      )
    );
  } catch (err) {
    // Never let a dispatch problem bubble into the webhook response.
    console.error('[n8n] dispatch failed:', err);
  }
}

/** Push the payload to one workflow and record the outcome. */
async function deliverToWorkflow(
  db: SupabaseClient,
  credentials: N8nCredentials,
  target: {
    id: string;
    workflowId: string;
    triggerPath: string;
    triggerMethod: 'GET' | 'POST';
    webhookHeaderName: string | null;
    webhookHeaderValue: string | null;
  },
  payload: N8nEventPayload,
  event: N8nEvent
): Promise<void> {
  const startedAt = Date.now();

  const headers: Record<string, string> = {};
  if (target.webhookHeaderName && target.webhookHeaderValue) {
    headers[target.webhookHeaderName] = target.webhookHeaderValue;
  }

  try {
    const result = await callWebhook(credentials, {
      path: target.triggerPath,
      method: target.triggerMethod,
      payload,
      headers,
      timeoutMs: N8N_DISPATCH_TIMEOUT_MS,
    });

    await logExecution(db, {
      accountId: payload.account_id,
      workflowRef: target.id,
      workflowId: target.workflowId,
      event,
      status: 'success',
      statusCode: result.status,
      error: null,
      durationMs: Date.now() - startedAt,
    });
    await recordTrigger(db, target.id, true);
  } catch (err) {
    const message =
      err instanceof N8nError
        ? err.message
        : err instanceof Error
          ? err.message
          : String(err);
    console.warn(`[n8n] delivery to ${target.workflowId} failed:`, message);

    await logExecution(db, {
      accountId: payload.account_id,
      workflowRef: target.id,
      workflowId: target.workflowId,
      event,
      status: 'failed',
      statusCode: err instanceof N8nError ? err.status || null : null,
      error: message.slice(0, 500),
      durationMs: Date.now() - startedAt,
    });
    await recordTrigger(db, target.id, false);
  }
}

/**
 * Bump the workflow's counters atomically. A read-modify-write here
 * would lose increments when two dispatches to the same workflow run
 * concurrently (e.g. conversation.created + message.received for one
 * inbound message).
 */
async function recordTrigger(
  db: SupabaseClient,
  workflowRef: string,
  success: boolean
): Promise<void> {
  const { error } = await db.rpc('record_n8n_trigger', {
    workflow_ref: workflowRef,
    success,
  });
  if (error) {
    console.error('[n8n] record_n8n_trigger failed:', error);
  }
}

/**
 * Send a one-off payload to a single workflow — the "test run"
 * button in the settings UI. Returns the outcome so the route can
 * report it verbatim; it never throws.
 */
export async function triggerWorkflowOnce(
  db: SupabaseClient,
  accountId: string,
  target: {
    id: string;
    workflowId: string;
    triggerPath: string;
    triggerMethod: 'GET' | 'POST';
    webhookHeaderName: string | null;
    webhookHeaderValue: string | null;
  },
  payload: unknown
): Promise<{ ok: boolean; status: number | null; error: string | null }> {
  const startedAt = Date.now();

  try {
    const connection = await loadConnection(db, accountId);
    if (!connection) {
      throw new N8nError('not_found', 'No n8n connection is configured');
    }

    if (!(await hostsAllowed(connection))) {
      throw new N8nError(
        'invalid_url',
        `The n8n instance ${connection.baseUrl} is not reachable from this server`
      );
    }

    const headers: Record<string, string> = {};
    if (target.webhookHeaderName && target.webhookHeaderValue) {
      headers[target.webhookHeaderName] = target.webhookHeaderValue;
    }

    const result = await callWebhook(
      {
        baseUrl: connection.baseUrl,
        apiKey: connection.apiKey,
        webhookBaseUrl: connection.webhookBaseUrl,
      },
      {
        path: target.triggerPath,
        method: target.triggerMethod,
        payload,
        headers,
        timeoutMs: N8N_DISPATCH_TIMEOUT_MS,
      }
    );

    await logExecution(db, {
      accountId,
      workflowRef: target.id,
      workflowId: target.workflowId,
      event: null,
      status: 'success',
      statusCode: result.status,
      error: null,
      durationMs: Date.now() - startedAt,
    });
    await recordTrigger(db, target.id, true);

    return { ok: true, status: result.status, error: null };
  } catch (err) {
    const message =
      err instanceof N8nError
        ? err.message
        : err instanceof Error
          ? err.message
          : String(err);

    await logExecution(db, {
      accountId,
      workflowRef: target.id,
      workflowId: target.workflowId,
      event: null,
      status: 'failed',
      statusCode: err instanceof N8nError ? err.status || null : null,
      error: message.slice(0, 500),
      durationMs: Date.now() - startedAt,
    });
    await recordTrigger(db, target.id, false);

    return { ok: false, status: null, error: message };
  }
}
