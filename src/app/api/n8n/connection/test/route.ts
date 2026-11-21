// ============================================================
// /api/n8n/connection/test
//
//   POST — check that the instance answers and the API key works.
//
// Accepts an optional body with a candidate `baseUrl` / `apiKey` so
// the settings form can validate a connection BEFORE saving it; with
// no body it re-checks the stored connection.
//
// Whatever the form does not send falls back to the stored
// connection: the settings screen always posts the URL (it is a
// visible field) but the API key field stays blank once a key is
// saved — so a missing key means "use the stored one", not "error".
//
// A successful check is a `GET /api/v1/workflows?limit=1`: it proves
// the host is reachable AND that the key was accepted (n8n answers
// 401 before returning any data).
// ============================================================

import { NextResponse } from 'next/server';

import { requireRole, toErrorResponse } from '@/lib/auth/account';
import { supabaseAdmin } from '@/lib/flows/admin-client';
import { getT } from '@/lib/i18n/translate';
import {
  N8nError,
  normalizeBaseUrl,
  testConnection as probeN8n,
} from '@/lib/n8n/client';
import { checkN8nUrl } from '@/lib/n8n/host-guard';
import {
  loadConnection,
  loadConnectionRow,
  markConnectionVerified,
} from '@/lib/n8n/store';

const t = getT('Api');

export async function POST(request: Request) {
  try {
    const ctx = await requireRole('admin');

    const body = (await request.json().catch(() => null)) as {
      baseUrl?: unknown;
      apiKey?: unknown;
    } | null;

    const rawBaseUrl =
      typeof body?.baseUrl === 'string' ? body.baseUrl.trim() : '';
    const rawApiKey =
      typeof body?.apiKey === 'string' ? body.apiKey.trim() : '';

    // The stored connection is read with the service-role client: the
    // encrypted API key is a column-level secret that a member-scoped
    // client cannot read (migration 057).
    const stored = await loadConnection(supabaseAdmin(), ctx.accountId);

    let baseUrl: string;
    if (rawBaseUrl) {
      const normalized = normalizeBaseUrl(rawBaseUrl);
      if (!normalized) {
        return NextResponse.json(
          { error: t('n8n.baseUrlInvalid') },
          { status: 400 }
        );
      }
      baseUrl = normalized;
    } else if (stored) {
      baseUrl = stored.baseUrl;
    } else {
      return NextResponse.json(
        { error: t('n8n.notConfigured') },
        { status: 400 }
      );
    }

    let apiKey: string;
    if (rawApiKey) {
      apiKey = rawApiKey;
    } else if (stored) {
      // No key in the form — try the stored one.
      apiKey = stored.apiKey;
    } else {
      return NextResponse.json(
        { error: t('n8n.apiKeyRequired') },
        { status: 400 }
      );
    }

    const verdict = await checkN8nUrl(baseUrl);
    if (!verdict.allowed) {
      return NextResponse.json(
        { error: t('n8n.blockedHost') },
        { status: 400 }
      );
    }

    try {
      await probeN8n({ baseUrl, apiKey });
      const row = await loadConnectionRow(ctx.supabase, ctx.accountId);
      if (row && row.base_url === baseUrl) {
        await markConnectionVerified(ctx.supabase, ctx.accountId, null);
      }
      return NextResponse.json({
        success: true,
        message: t('n8n.testSuccess'),
      });
    } catch (err) {
      let message: string;
      let status: number;

      if (err instanceof N8nError) {
        switch (err.code) {
          case 'unauthorized':
            message = t('n8n.invalidApiKey');
            status = 400;
            break;
          case 'forbidden':
            message = t('n8n.apiKeyForbidden');
            status = 400;
            break;
          case 'not_found':
          case 'bad_request':
            message = t('n8n.notAnN8nInstance');
            status = 400;
            break;
          case 'timeout':
            message = err.message || t('n8n.testFailed');
            status = 504;
            break;
          case 'network':
            message = err.message || t('n8n.testFailed');
            status = 502;
            break;
          default:
            message = err.message || t('n8n.testFailed');
            status = err.status >= 400 && err.status < 500 ? 400 : 502;
            break;
        }
      } else {
        message = err instanceof Error ? err.message : t('n8n.testFailed');
        status = 500;
      }

      const row = await loadConnectionRow(ctx.supabase, ctx.accountId);
      if (row && row.base_url === baseUrl) {
        await markConnectionVerified(ctx.supabase, ctx.accountId, message);
      }
      return NextResponse.json({ error: message }, { status });
    }
  } catch (err) {
    return toErrorResponse(err);
  }
}
