// ============================================================
// /api/n8n/connection
//
//   GET    — the account's n8n instance + credentials (masked).
//   POST   — register or update the instance (URL + API key).
//   DELETE — forget the instance (and, by cascade, its selections).
//
// This is the "cada cliente cadastra a sua url e senha" endpoint.
// The URL is the customer's n8n root; the API key is the password
// they create in n8n (Settings → n8n API → Create an API key). We
// store the key AES-256-GCM-encrypted and never return it — the UI
// only ever sees a masked tail.
//
// The key is a credential for the CUSTOMER's instance, so it is
// exactly the same trust model as `webhook_endpoints.secret`: we need
// the plaintext to call their instance, therefore we hold it (in
// encrypted form) rather than asking them to paste it on every call.
//
// Admin-only for writes (a connection is account-wide settings, and
// it hands our server the ability to call a third party). Any member
// may read the (masked) status.
// ============================================================

import { NextResponse } from 'next/server';

import {
  getCurrentAccount,
  requireRole,
  toErrorResponse,
} from '@/lib/auth/account';
import { supabaseAdmin } from '@/lib/flows/admin-client';
import { getT } from '@/lib/i18n/translate';
import {
  N8nError,
  normalizeBaseUrl,
  testConnection as probeN8n,
} from '@/lib/n8n/client';
import { checkN8nUrl } from '@/lib/n8n/host-guard';
import {
  deleteConnection,
  loadConnection,
  loadConnectionRow,
  markConnectionVerified,
  saveConnection,
  serializeConnection,
} from '@/lib/n8n/store';

const t = getT('Api');

/** Longest API key we accept (n8n keys are ~64 chars). */
const MAX_API_KEY_LEN = 512;

export async function GET() {
  try {
    const ctx = await getCurrentAccount();

    const row = await loadConnectionRow(ctx.supabase, ctx.accountId);
    if (!row) {
      return NextResponse.json({ connection: null });
    }

    return NextResponse.json({ connection: serializeConnection(row) });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireRole('admin');

    const body = (await request.json().catch(() => null)) as {
      baseUrl?: unknown;
      apiKey?: unknown;
      webhookBaseUrl?: unknown;
    } | null;

    const rawBaseUrl = typeof body?.baseUrl === 'string' ? body.baseUrl : '';
    const baseUrl = normalizeBaseUrl(rawBaseUrl);
    if (!baseUrl) {
      return NextResponse.json(
        { error: t('n8n.baseUrlInvalid') },
        { status: 400 }
      );
    }

    // The optional webhook override (n8n's WEBHOOK_URL may differ
    // from the editor URL).
    const rawWebhookBase = body?.webhookBaseUrl;
    let webhookBaseUrl: string | null = null;
    if (typeof rawWebhookBase === 'string' && rawWebhookBase.trim()) {
      webhookBaseUrl = normalizeBaseUrl(rawWebhookBase);
      if (!webhookBaseUrl) {
        return NextResponse.json(
          { error: t('n8n.webhookBaseUrlInvalid') },
          { status: 400 }
        );
      }
      const webhookVerdict = await checkN8nUrl(webhookBaseUrl);
      if (!webhookVerdict.allowed) {
        return NextResponse.json(
          { error: t('n8n.blockedHost') },
          { status: 400 }
        );
      }
    }

    // SSRF guard: the server is about to talk to this host on the
    // customer's behalf.
    const verdict = await checkN8nUrl(baseUrl);
    if (!verdict.allowed) {
      return NextResponse.json(
        { error: t('n8n.blockedHost') },
        { status: 400 }
      );
    }

    // The key is required for a brand-new connection. An update may
    // omit it to keep the stored one (the UI shows a masked value and
    // leaves the field blank).
    const existing = await loadConnectionRow(ctx.supabase, ctx.accountId);
    const rawApiKey =
      typeof body?.apiKey === 'string' ? body.apiKey.trim() : '';
    if (!rawApiKey && !existing) {
      return NextResponse.json(
        { error: t('n8n.apiKeyRequired') },
        { status: 400 }
      );
    }
    if (rawApiKey && rawApiKey.length > MAX_API_KEY_LEN) {
      return NextResponse.json(
        { error: t('n8n.apiKeyTooLong') },
        { status: 400 }
      );
    }

    let apiKey = rawApiKey;
    if (!apiKey) {
      // The stored key is read (and written) with the service-role
      // client: `api_key_enc` is a column-level secret that the
      // member-scoped client cannot read (migration 057).
      const stored = await loadConnection(supabaseAdmin(), ctx.accountId);
      if (!stored?.apiKey) {
        return NextResponse.json(
          { error: t('n8n.apiKeyRequired') },
          { status: 400 }
        );
      }
      apiKey = stored.apiKey;
    }

    // Probe the instance before saving. A wrong key, a key without
    // the right scope, or a URL that is not an n8n instance at all are
    // user-fixable errors, so we refuse them outright; a network or
    // timeout failure is not the customer's fault, so we save anyway
    // and record the problem on the connection.
    let probeError: string | null = null;
    try {
      await probeN8n({ baseUrl, apiKey });
    } catch (err) {
      if (err instanceof N8nError && err.code === 'unauthorized') {
        return NextResponse.json(
          { error: t('n8n.invalidApiKey') },
          { status: 400 }
        );
      }
      if (err instanceof N8nError && err.code === 'forbidden') {
        return NextResponse.json(
          { error: t('n8n.apiKeyForbidden') },
          { status: 400 }
        );
      }
      if (
        err instanceof N8nError &&
        (err.code === 'not_found' || err.code === 'bad_request')
      ) {
        // The URL answered, but not like an n8n API root.
        return NextResponse.json(
          { error: t('n8n.notAnN8nInstance') },
          { status: 400 }
        );
      }
      probeError = err instanceof Error ? err.message : t('n8n.testFailed');
    }

    await saveConnection(supabaseAdmin(), {
      accountId: ctx.accountId,
      userId: ctx.userId,
      baseUrl,
      webhookBaseUrl,
      apiKey,
    });

    await markConnectionVerified(ctx.supabase, ctx.accountId, probeError);

    const row = await loadConnectionRow(ctx.supabase, ctx.accountId);

    return NextResponse.json({
      connection: row ? serializeConnection(row) : null,
      warning: probeError,
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function DELETE() {
  try {
    const ctx = await requireRole('admin');
    await deleteConnection(ctx.supabase, ctx.accountId);
    return NextResponse.json({ success: true });
  } catch (err) {
    return toErrorResponse(err);
  }
}
