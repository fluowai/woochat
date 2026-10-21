// ============================================================
// /api/n8n/executions
//
//   GET — the account's recent dispatches to n8n (newest first).
//
// This is the audit trail of the integration: every attempt to push
// a CRM event to a customer's n8n, with the HTTP status, the error
// text and how long it took. It is what the customer looks at when
// they ask "did my workflow fire?".
// ============================================================

import { NextResponse } from 'next/server';

import { getCurrentAccount, toErrorResponse } from '@/lib/auth/account';
import { listExecutions } from '@/lib/n8n/store';

export async function GET(request: Request) {
  try {
    const ctx = await getCurrentAccount();

    const limitParam = new URL(request.url).searchParams.get('limit');
    const parsed = limitParam ? Number.parseInt(limitParam, 10) : 20;
    const limit = Number.isFinite(parsed) ? parsed : 20;

    const executions = await listExecutions(ctx.supabase, ctx.accountId, limit);

    return NextResponse.json({ executions });
  } catch (err) {
    return toErrorResponse(err);
  }
}
