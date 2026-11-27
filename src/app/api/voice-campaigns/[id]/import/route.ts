import { NextResponse } from 'next/server';
import { requireRole, toErrorResponse } from '@/lib/auth/account';
import { prepareMailing, type MailingRow } from '@/lib/voice/campaign-queue';

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await requireRole('agent'); const { id } = await params; const body = await request.json().catch(() => ({})); const rows = Array.isArray(body.rows) ? body.rows as MailingRow[] : [];
    if (!rows.length) return NextResponse.json({ error: 'Informe ao menos um registro de mailing.' }, { status: 400 });
    const { data: blocked } = await ctx.supabase.from('voice_do_not_call').select('phone_e164').eq('account_id', ctx.accountId); const prepared = prepareMailing(rows, new Set((blocked || []).map((item) => item.phone_e164)));
    const records = prepared.map((row) => ({ account_id: ctx.accountId, campaign_id: id, name_snapshot: row.name || null, phone_original: row.phone, phone_e164: row.phoneE164, phone_type: row.phoneType, validation_status: row.validationStatus, consent_status: body.consentStatus || 'unknown', metadata: row.metadata || {} }));
    const { data, error } = await ctx.supabase.from('voice_campaign_contacts').insert(records).select('id, phone_original, phone_e164, phone_type, validation_status');
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ imported: data?.length || 0, ready: prepared.filter((row) => row.validationStatus === 'ready').length, rejected: prepared.filter((row) => row.validationStatus === 'invalid').length, contacts: data || [] }, { status: 201 });
  } catch (error) { return toErrorResponse(error); }
}
