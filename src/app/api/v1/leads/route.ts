// ============================================================
// POST /api/v1/leads — Ingest lead from Typebot / WhatsApp / webhooks
// GET  /api/v1/leads — List pipelines and stages for configuration
//
// Requires: 'deals:write' or 'contacts:write' (POST)
//           'deals:read'  or 'contacts:read'  (GET)
// ============================================================

import { requireApiKey } from '@/lib/auth/api-context';
import { hasScope } from '@/lib/api-keys/scopes';
import { ok, fail, forbidden, toApiErrorResponse } from '@/lib/api/v1/respond';
import { ingestFunnelLead, type FunnelLeadInput } from '@/lib/api/v1/leads';
import { ContactError } from '@/lib/api/v1/contacts';

export async function POST(request: Request) {
  try {
    const ctx = await requireApiKey(request);

    // Require either deals:write or contacts:write
    if (
      !hasScope(ctx.scopes, 'deals:write') &&
      !hasScope(ctx.scopes, 'contacts:write')
    ) {
      throw forbidden(
        "This API key requires either 'deals:write' or 'contacts:write' scope"
      );
    }

    const body = (await request.json().catch(() => null)) as FunnelLeadInput | null;
    if (!body || typeof body !== 'object') {
      return fail('bad_request', 'Request body must be a JSON object', 400);
    }

    if (!body.phone) {
      return fail('bad_request', "Field 'phone' is required", 400);
    }

    const result = await ingestFunnelLead(ctx.supabase, ctx.accountId, body);

    return ok(result, 201);
  } catch (err) {
    if (err instanceof ContactError) {
      return fail('bad_request', err.message, err.status);
    }
    return toApiErrorResponse(err);
  }
}

function resolveWebhookBaseUrl(request: Request): string {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (explicit) return explicit.replace(/\/+$/, '');

  const forwardedHost = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim();
  const forwardedProto = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim();
  if (forwardedHost) {
    return `${forwardedProto || 'https'}://${forwardedHost}`.replace(/\/+$/, '');
  }

  const host = request.headers.get('host')?.trim();
  if (host) {
    const proto = new URL(request.url).protocol.replace(':', '');
    return `${proto || 'https'}://${host}`.replace(/\/+$/, '');
  }

  return 'https://woocrm.wootech.com.br';
}

export async function GET(request: Request) {
  try {
    const ctx = await requireApiKey(request);

    if (
      !hasScope(ctx.scopes, 'deals:read') &&
      !hasScope(ctx.scopes, 'contacts:read')
    ) {
      throw forbidden(
        "This API key requires either 'deals:read' or 'contacts:read' scope"
      );
    }

    // List pipelines with their stages for this account
    const { data: pipelines, error: pipeErr } = await ctx.supabase
      .from('pipelines')
      .select('id, name, created_at, stages:pipeline_stages(id, name, position, color)')
      .eq('account_id', ctx.accountId)
      .order('created_at', { ascending: true });

    if (pipeErr) {
      console.error('[api/v1/leads] Failed to list pipelines:', pipeErr);
      return fail('internal', 'Failed to retrieve pipelines', 500);
    }

    return ok({
      pipelines: pipelines ?? [],
      webhook_url: `${resolveWebhookBaseUrl(request)}/api/v1/leads`,
    });
  } catch (err) {
    return toApiErrorResponse(err);
  }
}
