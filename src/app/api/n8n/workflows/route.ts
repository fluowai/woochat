// ============================================================
// /api/n8n/workflows
//
//   GET  â€” the customer's n8n workflows (live, read from their
//          instance) merged with the ones this account selected.
//   POST â€” select a workflow: subscribe it to CRM events.
//
// Selection is the point of the whole integration â€” "escolher os seus
// fluxos". The customer picks a workflow from their own instance and
// says which CRM events it should react to.
//
// The trigger is detected SERVER-SIDE, from the workflow definition we
// fetch from the customer's n8n. The browser only ever sends the
// workflow id and the event list, so it cannot point us at an
// arbitrary webhook path.
//
// Why "detect server-side" matters: n8n's public API has no run
// endpoint, so a workflow is started by hitting its Webhook node's
// path. If we trusted a client-supplied path we would be POSTing to
// an attacker-chosen URL under the customer's host.
// ============================================================

import { NextResponse } from 'next/server';

import { requireRole, toErrorResponse } from '@/lib/auth/account';
import { supabaseAdmin } from '@/lib/flows/admin-client';
import { getT } from '@/lib/i18n/translate';
import {
  N8nError,
  detectTrigger,
  getWorkflow,
  listAllWorkflows,
} from '@/lib/n8n/client';
import { checkN8nUrl } from '@/lib/n8n/host-guard';
import { normalizeEvents } from '@/lib/n8n/events';
import {
  isValidHeaderName,
  isValidHeaderValue,
  MAX_HEADER_NAME_LEN,
  MAX_HEADER_VALUE_LEN,
} from '@/lib/n8n/header';
import {
  listSelections,
  loadConnection,
  upsertSelection,
} from '@/lib/n8n/store';

const t = getT('Api');

export async function GET() {
  try {
    const ctx = await requireRole('admin');

    const connection = await loadConnection(supabaseAdmin(), ctx.accountId);
    if (!connection) {
      return NextResponse.json(
        { error: t('n8n.notConfigured') },
        { status: 400 }
      );
    }

    const verdict = await checkN8nUrl(connection.baseUrl);
    if (!verdict.allowed) {
      return NextResponse.json(
        { error: t('n8n.blockedHost') },
        { status: 400 }
      );
    }

    let remote: Awaited<ReturnType<typeof listAllWorkflows>>;
    try {
      remote = await listAllWorkflows({
        baseUrl: connection.baseUrl,
        apiKey: connection.apiKey,
        webhookBaseUrl: connection.webhookBaseUrl,
      });
    } catch (err) {
      console.error('[GET /api/n8n/workflows] list error:', err);
      return NextResponse.json(
        {
          error: err instanceof N8nError ? err.message : t('n8n.listFailed'),
        },
        { status: 502 }
      );
    }

    const selections = await listSelections(ctx.supabase, ctx.accountId);
    const byWorkflowId = new Map(
      selections.map((s) => [s.workflowId, s] as const)
    );

    const workflows = remote.map((wf) => {
      const trigger = detectTrigger(wf.nodes);
      const selection = byWorkflowId.get(wf.id);
      return {
        id: wf.id,
        name: wf.name,
        active: wf.active,
        tags: (wf.tags ?? []).map((tag) => tag.name).filter(Boolean),
        triggerType: trigger.type,
        triggerPath: trigger.path,
        triggerMethod: trigger.method,
        /** True when Woodesk can actually start this workflow. */
        dispatchable: trigger.type === 'webhook' && !!trigger.path,
        selected: !!selection,
        selectionId: selection?.id ?? null,
        events: selection?.events ?? [],
        isEnabled: selection?.isEnabled ?? false,
        lastTriggeredAt: selection?.lastTriggeredAt ?? null,
        triggerCount: selection?.triggerCount ?? 0,
        failureCount: selection?.failureCount ?? 0,
        /**
         * The NAME of the custom header this workflow's webhook asks
         * for. The value is encrypted and never leaves the server.
         */
        webhookHeaderName: selection?.webhookHeaderName ?? null,
        /** The workflow no longer exists on the customer's instance. */
        missing: false,
      };
    });

    // A selection whose workflow was deleted (or renamed into another
    // workflow) still has to be listed, otherwise the customer can
    // never clean it up from the UI.
    const remoteIds = new Set(remote.map((wf) => wf.id));
    for (const selection of selections) {
      if (remoteIds.has(selection.workflowId)) continue;
      workflows.push({
        id: selection.workflowId,
        name: selection.name,
        active: false,
        tags: [],
        triggerType: selection.triggerType,
        triggerPath: selection.triggerPath,
        triggerMethod: selection.triggerMethod,
        dispatchable: false,
        selected: true,
        selectionId: selection.id,
        events: selection.events,
        isEnabled: selection.isEnabled,
        lastTriggeredAt: selection.lastTriggeredAt,
        triggerCount: selection.triggerCount,
        failureCount: selection.failureCount,
        webhookHeaderName: selection.webhookHeaderName,
        missing: true,
      });
    }

    return NextResponse.json({ workflows, selections });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireRole('admin');

    const body = (await request.json().catch(() => null)) as {
      workflowId?: unknown;
      events?: unknown;
      isEnabled?: unknown;
      webhookHeaderName?: unknown;
      webhookHeaderValue?: unknown;
    } | null;

    const workflowId =
      typeof body?.workflowId === 'string' ? body.workflowId.trim() : '';
    if (!workflowId) {
      return NextResponse.json(
        { error: t('n8n.workflowIdRequired') },
        { status: 400 }
      );
    }

    const events = normalizeEvents(body?.events ?? []);
    if (!events) {
      return NextResponse.json(
        { error: t('n8n.eventsInvalid') },
        { status: 400 }
      );
    }

    const connection = await loadConnection(supabaseAdmin(), ctx.accountId);
    if (!connection) {
      return NextResponse.json(
        { error: t('n8n.notConfigured') },
        { status: 400 }
      );
    }

    // Read the workflow from the customer's own instance to learn
    // what its trigger is. We never trust a client-supplied path.
    let trigger;
    let name = workflowId;
    let active = false;
    try {
      const wf = await getWorkflow(
        {
          baseUrl: connection.baseUrl,
          apiKey: connection.apiKey,
          webhookBaseUrl: connection.webhookBaseUrl,
        },
        workflowId
      );
      trigger = detectTrigger(wf.nodes);
      name = wf.name || workflowId;
      active = Boolean(wf.active);
    } catch (err) {
      console.error('[POST /api/n8n/workflows] fetch error:', err);
      return NextResponse.json(
        {
          error:
            err instanceof N8nError ? err.message : t('n8n.workflowNotFound'),
        },
        { status: 404 }
      );
    }

    if (trigger.type !== 'webhook' || !trigger.path) {
      return NextResponse.json(
        { error: t('n8n.noWebhookTrigger') },
        { status: 400 }
      );
    }

    // Optional custom header for a webhook that asks for one.
    //
    //   absent  â€” leave the stored header alone. Editing the event
    //             list must not wipe a header the customer set up.
    //   null    â€” clear it (name and value together).
    //   string  â€” set the name; the value follows the rules below.
    const rawHeaderName = body?.webhookHeaderName;
    let headerName: string | null | undefined;
    let headerValue: string | null | undefined;

    if (rawHeaderName === null || rawHeaderName === '') {
      headerName = null;
      headerValue = null;
    } else if (typeof rawHeaderName === 'string') {
      const trimmedName = rawHeaderName.trim();
      if (!trimmedName) {
        headerName = null;
        headerValue = null;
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
        headerName = trimmedName;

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
          headerValue = trimmedValue;
        } else if (rawHeaderValue === null) {
          // A named header with no value cannot authenticate anything.
          return NextResponse.json(
            { error: t('n8n.headerValueRequired') },
            { status: 400 }
          );
        }
        // `undefined` â€” the customer only renamed the header; the
        // stored secret stays.
      }
    } else if (body?.webhookHeaderValue !== undefined) {
      // A value without a name has nowhere to go.
      return NextResponse.json(
        { error: t('n8n.headerNameRequired') },
        { status: 400 }
      );
    }

    // `isEnabled` is a boolean, not a truthy value: "false" and 0 are
    // not "true", and a string is not a boolean at all.
    if (body?.isEnabled !== undefined && typeof body.isEnabled !== 'boolean') {
      return NextResponse.json(
        { error: t('n8n.isEnabledInvalid') },
        { status: 400 }
      );
    }

    await upsertSelection(ctx.supabase, {
      accountId: ctx.accountId,
      connectionId: connection.id,
      userId: ctx.userId,
      workflowId,
      name,
      isActive: active,
      triggerType: trigger.type,
      triggerPath: trigger.path,
      triggerMethod: trigger.method,
      events,
      isEnabled: body?.isEnabled !== false,
      webhookHeaderName: headerName,
      webhookHeaderValue: headerValue,
    });

    return NextResponse.json(
      {
        success: true,
        workflow: {
          id: workflowId,
          name,
          active,
          triggerType: trigger.type,
          triggerPath: trigger.path,
          triggerMethod: trigger.method,
          events,
          webhookHeaderName: headerName === undefined ? undefined : headerName,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return toErrorResponse(err);
  }
}
