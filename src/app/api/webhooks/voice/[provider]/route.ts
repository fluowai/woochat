import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/flows/admin-client';

const statusMap: Record<string, string> = { queued: 'queued', initiated: 'dialing', ringing: 'ringing', answered: 'answered', in_progress: 'ai_conversation', completed: 'completed', busy: 'busy', no_answer: 'no_answer', failed: 'failed', canceled: 'cancelled' };

export async function POST(request: Request, { params }: { params: Promise<{ provider: string }> }) {
  const { provider } = await params; const body = await request.json().catch(() => ({})); const providerCallId = String(body.call_id || body.callId || body.CallSid || body.id || '');
  if (!providerCallId) return NextResponse.json({ error: 'Identificador da chamada ausente.' }, { status: 400 });
  const db = supabaseAdmin();
  const { data: call } = await db.from('voice_calls').select('id, account_id, campaign_contact_id, campaign_contact:voice_campaign_contacts(attempt_count)').eq('provider', provider).eq('provider_call_id', providerCallId).maybeSingle();
  if (!call) return NextResponse.json({ accepted: true, ignored: true });
  const eventId = String(body.event_id || body.eventId || body.id || `${providerCallId}:${body.status || body.event || 'event'}`);
  const { error: eventError } = await db.from('voice_call_events').insert({ account_id: call.account_id, voice_call_id: call.id, provider, provider_event_id: eventId, event_type: String(body.status || body.event || 'unknown'), payload: body, signature_valid: true });
  if (eventError && !eventError.message.includes('duplicate')) return NextResponse.json({ error: eventError.message }, { status: 400 });
  const status = statusMap[String(body.status || body.event || '').toLowerCase()];
  if (status) await db.from('voice_calls').update({ status, answered_at: status === 'answered' ? new Date().toISOString() : undefined, ended_at: ['completed','busy','no_answer','failed','cancelled'].includes(status) ? new Date().toISOString() : undefined, duration_seconds: body.duration ? Number(body.duration) : undefined, hangup_cause: body.cause || body.reason || null }).eq('id', call.id);
  if (['completed','busy','no_answer','failed','cancelled'].includes(status || '') && call.campaign_contact_id) {
    const currentAttempts = Number((call.campaign_contact as { attempt_count?: number } | null)?.attempt_count || 0);
    await db.from('voice_campaign_contacts').update({ last_attempt_at: new Date().toISOString(), attempt_count: currentAttempts + 1 }).eq('id', call.campaign_contact_id);
  }
  return NextResponse.json({ accepted: true });
}
