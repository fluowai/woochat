// ============================================================
// n8n persistence — the database half of the integration.
//
// Owns the three tables introduced by migration 056:
//   n8n_connections  — the customer's instance URL + encrypted API key
//   n8n_workflows   — the workflows they selected, and to which CRM
//                      events they react
//   n8n_executions  — the dispatch log
//
// The API key is stored AES-256-GCM-encrypted at rest (the same
// `encrypt()`/`decrypt()` pair as `whatsapp_config.access_token` and
// `ai_configs.api_key`) because we have to present the plaintext to
// the customer's instance on every call — it is a bearer credential
// for THEM, not for us. The plaintext is never returned to a browser;
// the settings UI only ever sees a masked tail.
// ============================================================

import type { SupabaseClient } from '@supabase/supabase-js';

import { decrypt, encrypt } from '@/lib/whatsapp/encryption';
import type {
  N8nExecution,
  N8nTriggerType,
  N8nWorkflowSelection,
} from './types';

/** Connection row as stored. */
export interface N8nConnectionRow {
  id: string;
  account_id: string;
  base_url: string;
  webhook_base_url: string | null;
  /**
   * The encrypted API key. Only present when the row was read with
   * `CONNECTION_COLUMNS` (server-side, service role) — the
   * browser-facing read never selects it.
   */
  api_key_enc?: string;
  is_active: boolean;
  last_verified_at: string | null;
  last_error: string | null;
  created_at: string;
  updated_at: string;
}

/** A connection with the API key decrypted — server-side only. */
export interface N8nConnection {
  id: string;
  accountId: string;
  baseUrl: string;
  webhookBaseUrl: string | null;
  /** Plaintext API key. Never send this to a client. */
  apiKey: string;
  isActive: boolean;
  lastVerifiedAt: string | null;
  lastError: string | null;
  createdAt: string;
}

/** The connection as the settings UI is allowed to see it. */
export interface N8nConnectionPublic {
  id: string;
  baseUrl: string;
  webhookBaseUrl: string | null;
  /** Masked API key (e.g. `n8n_…4f2a`). */
  apiKeyMasked: string;
  /** True when an API key is stored. */
  hasApiKey: boolean;
  isActive: boolean;
  lastVerifiedAt: string | null;
  lastError: string | null;
  createdAt: string;
}

const CONNECTION_COLUMNS =
  'id, account_id, base_url, webhook_base_url, api_key_enc, is_active, last_verified_at, last_error, created_at, updated_at';

/**
 * The connection WITHOUT the encrypted API key.
 *
 * `api_key_enc` is a column-level secret: migration 057 revokes it
 * from `authenticated`, so a member-scoped client cannot read the
 * ciphertext at all. The browser-facing read path therefore never
 * selects it — it does not need it (`serializeConnection` returns a
 * fixed mask), and the decryption path runs server-side with the
 * service-role client.
 */
const CONNECTION_PUBLIC_COLUMNS =
  'id, account_id, base_url, webhook_base_url, is_active, last_verified_at, last_error, created_at, updated_at';

/**
 * What the browser sees instead of the API key.
 *
 * `maskSecret()` reveals the first and last four characters of the
 * plaintext; for an n8n API key that is four characters of a live
 * credential, so the browser only ever learns THAT a key is stored.
 */
export const MASKED_API_KEY = '••••••••••••••••';

const SELECTION_COLUMNS =
  'id, workflow_id, name, is_active, trigger_type, trigger_path, trigger_method, events, is_enabled, last_triggered_at, trigger_count, failure_count, created_at, webhook_header_name';

const EXECUTION_COLUMNS =
  'id, workflow_id, event, status, status_code, error, duration_ms, created_at';

/**
 * Read the account's n8n connection, with the API key decrypted.
 * Returns null when the account has not registered an instance yet.
 */
export async function loadConnection(
  db: SupabaseClient,
  accountId: string
): Promise<N8nConnection | null> {
  const { data, error } = await db
    .from('n8n_connections')
    .select(CONNECTION_COLUMNS)
    .eq('account_id', accountId)
    .maybeSingle();

  if (error) {
    console.error('[n8n] load connection error:', error);
    return null;
  }
  if (!data) return null;

  const row = data as N8nConnectionRow;
  if (!row.api_key_enc) {
    console.error('[n8n] the stored connection has no API key');
    return null;
  }
  let apiKey = '';
  try {
    apiKey = decrypt(row.api_key_enc);
  } catch (err) {
    // A key encrypted under a rotated ENCRYPTION_KEY can never be
    // recovered. Surface it as "no key" so the UI asks for it again
    // instead of failing every call with an opaque error.
    console.error('[n8n] could not decrypt the stored API key:', err);
    return null;
  }

  return {
    id: row.id,
    accountId: row.account_id,
    baseUrl: row.base_url,
    webhookBaseUrl: row.webhook_base_url,
    apiKey,
    isActive: row.is_active,
    lastVerifiedAt: row.last_verified_at,
    lastError: row.last_error,
    createdAt: row.created_at,
  };
}

/**
 * Project a connection row into the shape the UI may see.
 *
 * The API key is NOT included — not even masked. `maskSecret` reveals
 * the first and last four characters of the plaintext, which for an
 * n8n API key is four characters of a live credential; the browser
 * only ever needs to know THAT a key is stored, never any part of it.
 */
export function serializeConnection(
  row: N8nConnectionRow
): N8nConnectionPublic {
  return {
    id: row.id,
    baseUrl: row.base_url,
    webhookBaseUrl: row.webhook_base_url,
    apiKeyMasked: MASKED_API_KEY,
    hasApiKey: true,
    isActive: row.is_active,
    lastVerifiedAt: row.last_verified_at,
    lastError: row.last_error,
    createdAt: row.created_at,
  };
}

/** Read the raw connection row (still encrypted) for serialization. */
export async function loadConnectionRow(
  db: SupabaseClient,
  accountId: string
): Promise<N8nConnectionRow | null> {
  const { data, error } = await db
    .from('n8n_connections')
    .select(CONNECTION_PUBLIC_COLUMNS)
    .eq('account_id', accountId)
    .maybeSingle();

  if (error) {
    console.error('[n8n] load connection row error:', error);
    return null;
  }
  return (data as N8nConnectionRow) ?? null;
}

/**
 * Create or update the account's connection.
 *
 * One connection per account (the table enforces it with a UNIQUE
 * constraint). `created_by` records who REGISTERED the integration
 * and is deliberately NOT overwritten by later edits — an upsert
 * would replace it with whoever touched the form last.
 */
export async function saveConnection(
  db: SupabaseClient,
  input: {
    accountId: string;
    userId: string;
    baseUrl: string;
    webhookBaseUrl: string | null;
    apiKey: string;
  }
): Promise<void> {
  const values = {
    base_url: input.baseUrl,
    webhook_base_url: input.webhookBaseUrl,
    api_key_enc: encrypt(input.apiKey),
    is_active: true,
    last_error: null,
  };

  const { data: updated, error } = await db
    .from('n8n_connections')
    .update(values)
    .eq('account_id', input.accountId)
    .select('id');

  if (error) {
    throw new Error(`Could not save the n8n connection: ${error.message}`);
  }
  if (updated && updated.length > 0) return;

  const { error: insertError } = await db.from('n8n_connections').insert({
    account_id: input.accountId,
    created_by: input.userId,
    ...values,
  });

  if (insertError) {
    throw new Error(
      `Could not save the n8n connection: ${insertError.message}`
    );
  }
}

/**
 * Record the outcome of a connectivity check.
 *
 * `last_verified_at` means "the last time the instance answered", so
 * it is only stamped on success. A failure records `last_error` and
 * leaves the timestamp alone — otherwise the UI would show "last
 * checked: just now" next to an error banner.
 */
export async function markConnectionVerified(
  db: SupabaseClient,
  accountId: string,
  errorMessage: string | null
): Promise<void> {
  const patch: Record<string, unknown> = { last_error: errorMessage };
  if (!errorMessage) {
    patch.last_verified_at = new Date().toISOString();
  }

  const { error } = await db
    .from('n8n_connections')
    .update(patch)
    .eq('account_id', accountId);

  if (error) {
    console.error('[n8n] mark verified error:', error);
  }
}

/** Remove the account's connection (and, by cascade, its selections). */
export async function deleteConnection(
  db: SupabaseClient,
  accountId: string
): Promise<void> {
  const { error } = await db
    .from('n8n_connections')
    .delete()
    .eq('account_id', accountId);

  if (error) {
    throw new Error(`Could not remove the n8n connection: ${error.message}`);
  }
}

/** The account's selected workflows. */
export async function listSelections(
  db: SupabaseClient,
  accountId: string
): Promise<N8nWorkflowSelection[]> {
  const { data, error } = await db
    .from('n8n_workflows')
    .select(SELECTION_COLUMNS)
    .eq('account_id', accountId)
    .order('created_at', { ascending: true });

  if (error) {
    console.error('[n8n] list selections error:', error);
    return [];
  }
  return ((data ?? []) as Record<string, unknown>[]).map(serializeSelection);
}

/** Project a selection row into the app shape. */
export function serializeSelection(
  row: Record<string, unknown>
): N8nWorkflowSelection {
  return {
    id: row.id as string,
    workflowId: row.workflow_id as string,
    name: row.name as string,
    isActive: Boolean(row.is_active),
    triggerType: (row.trigger_type as N8nTriggerType) ?? 'other',
    triggerPath: (row.trigger_path as string | null) ?? null,
    triggerMethod: (row.trigger_method as 'GET' | 'POST') ?? 'POST',
    events: (row.events as string[] | null) ?? [],
    isEnabled: Boolean(row.is_enabled),
    lastTriggeredAt: (row.last_triggered_at as string | null) ?? null,
    triggerCount: (row.trigger_count as number | null) ?? 0,
    failureCount: (row.failure_count as number | null) ?? 0,
    createdAt: row.created_at as string,
    /**
     * The NAME of the custom header the customer's webhook requires.
     * The value stays encrypted and is never returned.
     */
    webhookHeaderName: (row.webhook_header_name as string | null) ?? null,
  };
}

/**
 * Create or update a selection. The uniqueness key is
 * (account_id, workflow_id) — the customer's own workflow id — so
 * re-selecting the same workflow updates the existing row instead of
 * creating a duplicate.
 */
export async function upsertSelection(
  db: SupabaseClient,
  input: {
    accountId: string;
    connectionId: string;
    userId: string;
    workflowId: string;
    name: string;
    isActive: boolean;
    triggerType: N8nTriggerType;
    triggerPath: string | null;
    triggerMethod: 'GET' | 'POST';
    events: string[];
    isEnabled: boolean;
    /**
     * Custom header the customer's webhook requires.
     *   undefined — leave the stored header alone
     *   null      — clear the header
     *   string    — set the header name (empty string clears it)
     */
    webhookHeaderName?: string | null;
    /**
     * Plaintext value of that header — encrypted on write.
     *   undefined — keep the stored value (the UI never shows it, so
     *               the customer cannot retype it)
     *   null      — clear the value
     *   string    — set the value
     */
    webhookHeaderValue?: string | null;
  }
): Promise<void> {
  const values: Record<string, unknown> = {
    connection_id: input.connectionId,
    name: input.name,
    is_active: input.isActive,
    trigger_type: input.triggerType,
    trigger_path: input.triggerPath,
    trigger_method: input.triggerMethod,
    events: input.events,
    is_enabled: input.isEnabled,
  };

  // Only include the header columns when the caller said something
  // about them. A PostgREST upsert overwrites every column it
  // mentions, so always sending them would wipe a header the
  // customer configured the moment they edited the event list.
  if (input.webhookHeaderName !== undefined) {
    values.webhook_header_name = input.webhookHeaderName;
  }
  if (input.webhookHeaderValue !== undefined) {
    values.webhook_header_value_enc = input.webhookHeaderValue
      ? encrypt(input.webhookHeaderValue)
      : null;
  }

  const { data: updated, error } = await db
    .from('n8n_workflows')
    .update(values)
    .eq('account_id', input.accountId)
    .eq('workflow_id', input.workflowId)
    .select('id');

  if (error) {
    throw new Error(`Could not save the workflow selection: ${error.message}`);
  }
  if (updated && updated.length > 0) return;

  const { error: insertError } = await db.from('n8n_workflows').insert({
    account_id: input.accountId,
    created_by: input.userId,
    workflow_id: input.workflowId,
    ...values,
  });

  if (insertError) {
    throw new Error(
      `Could not save the workflow selection: ${insertError.message}`
    );
  }
}

/**
 * Update the mutable parts of a selection (events, enabled flag, the
 * custom webhook header).
 *
 * The patch is translated to the COLUMN names here — the app shape is
 * camelCase, the table is snake_case, and PostgREST turns an unknown
 * key into `SET "isEnabled" = $1`, which Postgres rejects.
 */
export async function updateSelection(
  db: SupabaseClient,
  accountId: string,
  id: string,
  patch: {
    events?: string[];
    isEnabled?: boolean;
    name?: string;
    /**
     * The header NAME. `undefined` leaves it alone; `null` clears it
     * (and the stored value with it).
     */
    webhookHeaderName?: string | null;
    /**
     * The header VALUE (plaintext — encrypted on write). `undefined`
     * keeps the stored value: the UI never shows it, so the customer
     * cannot retype it.
     */
    webhookHeaderValue?: string | null;
  }
): Promise<void> {
  const values: Record<string, unknown> = {};
  if (patch.events !== undefined) values.events = patch.events;
  if (patch.isEnabled !== undefined) values.is_enabled = patch.isEnabled;
  if (patch.name !== undefined) values.name = patch.name;
  if (patch.webhookHeaderName !== undefined) {
    values.webhook_header_name = patch.webhookHeaderName;
    // Clearing the name clears the secret with it — a value without a
    // name is unusable and would only linger in the database.
    if (patch.webhookHeaderName === null)
      values.webhook_header_value_enc = null;
  }
  if (patch.webhookHeaderValue !== undefined) {
    values.webhook_header_value_enc = patch.webhookHeaderValue
      ? encrypt(patch.webhookHeaderValue)
      : null;
  }

  const { error } = await db
    .from('n8n_workflows')
    .update(values)
    .eq('account_id', accountId)
    .eq('id', id);

  if (error) {
    throw new Error(
      `Could not update the workflow selection: ${error.message}`
    );
  }
}

/** Remove one selection. */
export async function deleteSelection(
  db: SupabaseClient,
  accountId: string,
  id: string
): Promise<void> {
  const { error } = await db
    .from('n8n_workflows')
    .delete()
    .eq('account_id', accountId)
    .eq('id', id);

  if (error) {
    throw new Error(
      `Could not remove the workflow selection: ${error.message}`
    );
  }
}

/** Read one selection. */
export async function loadSelection(
  db: SupabaseClient,
  accountId: string,
  id: string
): Promise<N8nWorkflowSelection | null> {
  const { data, error } = await db
    .from('n8n_workflows')
    .select(SELECTION_COLUMNS)
    .eq('account_id', accountId)
    .eq('id', id)
    .maybeSingle();

  if (error) {
    console.error('[n8n] load selection error:', error);
    return null;
  }
  if (!data) return null;
  return serializeSelection(data as Record<string, unknown>);
}

/**
 * A selection that is ready to receive an event.
 *
 * The webhook header (if any) is decrypted here because the
 * dispatcher needs the plaintext to authenticate the call; it never
 * leaves the server.
 */
export interface N8nDispatchTarget {
  id: string;
  workflowId: string;
  name: string;
  triggerPath: string;
  triggerMethod: 'GET' | 'POST';
  webhookHeaderName: string | null;
  webhookHeaderValue: string | null;
  events: string[];
}

/**
 * The selections of one account that subscribe to `event` and can
 * actually be called (a webhook trigger with a path).
 */
export async function listDispatchTargets(
  db: SupabaseClient,
  accountId: string,
  event: string
): Promise<N8nDispatchTarget[]> {
  const { data, error } = await db
    .from('n8n_workflows')
    .select(
      'id, workflow_id, name, trigger_path, trigger_method, webhook_header_name, webhook_header_value_enc, events'
    )
    .eq('account_id', accountId)
    .eq('is_enabled', true)
    .eq('trigger_type', 'webhook')
    .not('trigger_path', 'is', null)
    .contains('events', [event]);

  if (error) {
    console.error('[n8n] list dispatch targets error:', error);
    return [];
  }

  return ((data ?? []) as Record<string, unknown>[]).map((row) => {
    let headerValue: string | null = null;
    const enc = row.webhook_header_value_enc as string | null | undefined;
    if (enc) {
      try {
        headerValue = decrypt(enc);
      } catch (err) {
        console.error('[n8n] could not decrypt the webhook header:', err);
        headerValue = null;
      }
    }
    return {
      id: row.id as string,
      workflowId: row.workflow_id as string,
      name: row.name as string,
      triggerPath: row.trigger_path as string,
      triggerMethod: (row.trigger_method as 'GET' | 'POST') ?? 'POST',
      webhookHeaderName: (row.webhook_header_name as string | null) ?? null,
      webhookHeaderValue: headerValue,
      events: (row.events as string[] | null) ?? [],
    };
  });
}

/**
 * Read one selection as a dispatch target (with the webhook header
 * decrypted). Returns null when the selection does not exist or has
 * no webhook path to call.
 */
export async function loadDispatchTarget(
  db: SupabaseClient,
  accountId: string,
  id: string
): Promise<N8nDispatchTarget | null> {
  const { data, error } = await db
    .from('n8n_workflows')
    .select(
      'id, workflow_id, name, trigger_path, trigger_method, webhook_header_name, webhook_header_value_enc, events'
    )
    .eq('account_id', accountId)
    .eq('id', id)
    .maybeSingle();

  if (error) {
    console.error('[n8n] load dispatch target error:', error);
    return null;
  }
  if (!data) return null;

  const row = data as Record<string, unknown>;
  const triggerPath = row.trigger_path as string | null;
  if (!triggerPath) return null;

  let headerValue: string | null = null;
  const enc = row.webhook_header_value_enc as string | null | undefined;
  if (enc) {
    try {
      headerValue = decrypt(enc);
    } catch (err) {
      console.error('[n8n] could not decrypt the webhook header:', err);
      headerValue = null;
    }
  }

  return {
    id: row.id as string,
    workflowId: row.workflow_id as string,
    name: row.name as string,
    triggerPath,
    triggerMethod: (row.trigger_method as 'GET' | 'POST') ?? 'POST',
    webhookHeaderName: (row.webhook_header_name as string | null) ?? null,
    webhookHeaderValue: headerValue,
    events: (row.events as string[] | null) ?? [],
  };
}

/** Write one line to the dispatch log. */ export async function logExecution(
  db: SupabaseClient,
  input: {
    accountId: string;
    workflowRef: string | null;
    workflowId: string;
    event: string | null;
    status: 'success' | 'failed';
    statusCode: number | null;
    error: string | null;
    durationMs: number;
  }
): Promise<void> {
  const { error } = await db.from('n8n_executions').insert({
    account_id: input.accountId,
    workflow_ref: input.workflowRef,
    workflow_id: input.workflowId,
    event: input.event,
    status: input.status,
    status_code: input.statusCode,
    error: input.error,
    duration_ms: input.durationMs,
  });

  if (error) {
    console.error('[n8n] log execution error:', error);
  }
}

/** The account's recent dispatches, newest first. */
export async function listExecutions(
  db: SupabaseClient,
  accountId: string,
  limit = 20
): Promise<N8nExecution[]> {
  const { data, error } = await db
    .from('n8n_executions')
    .select(EXECUTION_COLUMNS)
    .eq('account_id', accountId)
    .order('created_at', { ascending: false })
    .limit(Math.min(Math.max(limit, 1), 100));

  if (error) {
    console.error('[n8n] list executions error:', error);
    return [];
  }

  return ((data ?? []) as Record<string, unknown>[]).map((row) => ({
    id: row.id as string,
    workflowId: row.workflow_id as string,
    event: (row.event as string | null) ?? null,
    status: row.status as 'success' | 'failed',
    statusCode: (row.status_code as number | null) ?? null,
    error: (row.error as string | null) ?? null,
    durationMs: (row.duration_ms as number | null) ?? null,
    createdAt: row.created_at as string,
  }));
}
