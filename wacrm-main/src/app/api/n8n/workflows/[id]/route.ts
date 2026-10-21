// ============================================================
// /api/n8n/workflows/[id]
//
//   PATCH  — change what a selected workflow reacts to.
//   DELETE — stop selecting a workflow.
//
// `[id]` is Woodesk's selection id (a uuid), not the customer's n8n
// workflow id: the browser only ever holds the uuid, so it cannot
// address another account's selection.
// ============================================================

import { NextResponse } from 'next/server';

import { requireRole, toErrorResponse } from '@/lib/auth/account';
import { getT } from '@/lib/i18n/translate';
import { normalizeEvents } from '@/lib/n8n/events';
import {
  isValidHeaderName,
  isValidHeaderValue,
  MAX_HEADER_NAME_LEN,
  MAX_HEADER_VALUE_LEN,
} from '@/lib/n8n/header';
import {
  deleteSelection,
  loadSelection,
  updateSelection,
} from '@/lib/n8n/store';

const t = getT('Api');

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireRole('admin');
    const { id } = await params;

    const existing = await loadSelection(ctx.supabase, ctx.accountId, id);
    if (!existing) {
      return NextResponse.json(
        { error: t('n8n.selectionNotFound') },
        { status: 404 }
      );
    }

    const body = (await request.json().catch(() => null)) as {
      events?: unknown;
      isEnabled?: unknown;
      webhookHeaderName?: unknown;
      webhookHeaderValue?: unknown;
    } | null;

    const patch: {
      events?: string[];
      isEnabled?: boolean;
      webhookHeaderName?: string | null;
      webhookHeaderValue?: string | null;
    } = {};

    if (body?.events !== undefined) {
      const events = normalizeEvents(body.events);
      if (!events) {
        return NextResponse.json(
          { error: t('n8n.eventsInvalid') },
          { status: 400 }
        );
      }
      patch.events = events;
    }

    if (body?.isEnabled !== undefined) {
      if (typeof body.isEnabled !== 'boolean') {
        return NextResponse.json(
          { error: t('n8n.isEnabledInvalid') },
          { status: 400 }
        );
      }
      patch.isEnabled = body.isEnabled;
    }

    // The custom header, with the same semantics as the POST path:
    // absent = leave it alone, null = clear it, string = set it.
    const rawHeaderName = body?.webhookHeaderName;
    if (rawHeaderName !== undefined) {
      if (rawHeaderName === null || rawHeaderName === '') {
        patch.webhookHeaderName = null;
        patch.webhookHeaderValue = null;
      } else if (typeof rawHeaderName === 'string') {
        const trimmedName = rawHeaderName.trim();
        if (!trimmedName) {
          patch.webhookHeaderName = null;
          patch.webhookHeaderValue = null;
        } else {
          if (trimmedName.length > MAX_HEADER_NAME_LEN) {
            return NextResponse.json(
              { error: t('n8n.headerNameTooLong') },
              { status: 400 }
            );
          }
          if (!isValidHeaderName(trimmedName)) {
            return NextResponse.json(
              { error: t('n8n.headerNameInvalid') },
              { status: 400 }
            );
          }
          patch.webhookHeaderName = trimmedName;

          const rawHeaderValue = body?.webhookHeaderValue;
          if (typeof rawHeaderValue === 'string') {
            const trimmedValue = rawHeaderValue.trim();
            if (trimmedValue.length > MAX_HEADER_VALUE_LEN) {
              return NextResponse.json(
                { error: t('n8n.headerValueTooLong') },
                { status: 400 }
              );
            }
            if (!isValidHeaderValue(trimmedValue)) {
              return NextResponse.json(
                { error: t('n8n.headerValueInvalid') },
                { status: 400 }
              );
            }
            patch.webhookHeaderValue = trimmedValue;
          } else if (rawHeaderValue === null) {
            return NextResponse.json(
              { error: t('n8n.headerValueRequired') },
              { status: 400 }
            );
          }
        }
      } else {
        return NextResponse.json(
          { error: t('n8n.headerNameInvalid') },
          { status: 400 }
        );
      }
    } else if (body?.webhookHeaderValue !== undefined) {
      // A value without a name has nowhere to go.
      return NextResponse.json(
        { error: t('n8n.headerNameRequired') },
        { status: 400 }
      );
    }

    if (Object.keys(patch).length === 0) {
      return NextResponse.json(
        { error: t('common.invalidRequestBody') },
        { status: 400 }
      );
    }

    await updateSelection(ctx.supabase, ctx.accountId, id, patch);

    return NextResponse.json({ success: true, ...patch });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireRole('admin');
    const { id } = await params;

    const existing = await loadSelection(ctx.supabase, ctx.accountId, id);
    if (!existing) {
      return NextResponse.json(
        { error: t('n8n.selectionNotFound') },
        { status: 404 }
      );
    }

    await deleteSelection(ctx.supabase, ctx.accountId, id);
    return NextResponse.json({ success: true });
  } catch (err) {
    return toErrorResponse(err);
  }
}
