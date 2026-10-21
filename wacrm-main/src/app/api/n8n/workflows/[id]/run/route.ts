// ============================================================
// /api/n8n/workflows/[id]/run
//
//   POST — send a sample payload to a selected workflow ("test run").
//
// n8n's public API has no run endpoint, so a test run is the same
// thing a real dispatch does: POST the payload to the workflow's
// Webhook node. The difference is only the payload — this one is a
// clearly-marked sample so the customer can see it land in their
// execution log.
//
// The payload shape matches what a real dispatch sends, so the
// customer's n8n code works for both.
//
// The service-role client is used for the run itself: the dispatch
// log (`n8n_executions`) has no member-side insert policy and the
// counter function is granted to `service_role` only — the same
// reason the inbound webhook path uses it. Every read is still
// filtered by `account_id`, so a manual run cannot touch another
// account's selection.
// ============================================================

import { NextResponse } from 'next/server';

import { requireRole, toErrorResponse } from '@/lib/auth/account';
import { supabaseAdmin } from '@/lib/flows/admin-client';
import { getT } from '@/lib/i18n/translate';
import { triggerWorkflowOnce } from '@/lib/n8n/dispatch';
import { loadDispatchTarget } from '@/lib/n8n/store';

const t = getT('Api');

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireRole('admin');
    const { id } = await params;

    const db = supabaseAdmin();

    const target = await loadDispatchTarget(db, ctx.accountId, id);
    if (!target) {
      return NextResponse.json(
        { error: t('n8n.selectionNotFound') },
        { status: 404 }
      );
    }

    const payload = {
      id: crypto.randomUUID(),
      event: 'woodesk.test',
      occurred_at: new Date().toISOString(),
      account_id: ctx.accountId,
      data: {
        test: true,
        message:
          'This is a test event sent from Woodesk Comercial to verify the n8n connection.',
      },
    };

    const result = await triggerWorkflowOnce(
      db,
      ctx.accountId,
      target,
      payload
    );

    if (!result.ok) {
      return NextResponse.json(
        { error: result.error ?? t('n8n.runFailed') },
        { status: 502 }
      );
    }

    return NextResponse.json({ success: true, status: result.status });
  } catch (err) {
    return toErrorResponse(err);
  }
}
