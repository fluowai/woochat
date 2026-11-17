import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

function db() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);
}

function authorized(request: NextRequest) {
  const expected = process.env.WAHA_WEBHOOK_SECRET;
  if (!expected) return process.env.NODE_ENV !== 'production';
  return request.headers.get('x-waha-webhook-secret') === expected || request.nextUrl.searchParams.get('secret') === expected;
}

export async function POST(request: NextRequest) {
  if (!authorized(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const payload = await request.json().catch(() => null) as any;
  if (!payload || typeof payload !== 'object') return NextResponse.json({ error: 'Invalid payload' }, { status: 400 });
  const event = payload.event || payload;
  const session = payload.session || event.session || 'default';
  const client = db();
  const { data: channel } = await client.from('whatsapp_channels').select('id,account_id').eq('provider', 'waha').eq('phone_number_id', session).maybeSingle();
  if (!channel) return NextResponse.json({ accepted: true, ignored: 'unknown_session' });

  const status = String(event.status || payload.status || '').toUpperCase();
  if (status) {
    const connectionState = ['WORKING', 'CONNECTED'].includes(status) ? 'connected' : status === 'FAILED' ? 'error' : 'disconnected';
    await client.from('whatsapp_channels').update({ connection_state: connectionState, last_error: status === 'FAILED' ? JSON.stringify(payload).slice(0, 1000) : null, updated_at: new Date().toISOString() }).eq('id', channel.id);
  }

  const message = event.message || event;
  const chatId = message.from || message.chatId || message.fromMe && message.to;
  const text = message.body || message.text?.body || message.caption || null;
  if (chatId && text && !message.fromMe) {
    const phone = String(chatId).split('@')[0].replace(/\D/g, '');
    const { data: contact } = await client.from('contacts').upsert({ account_id: channel.account_id, phone, name: message.notifyName || message._data?.notifyName || phone }, { onConflict: 'account_id,phone' }).select('id').single();
    if (contact) {
      const { data: conversation } = await client.from('conversations').upsert({ account_id: channel.account_id, contact_id: contact.id, channel_id: channel.id, status: 'open', last_message_at: new Date().toISOString() }, { onConflict: 'account_id,contact_id' }).select('id').single();
      if (conversation) await client.from('messages').insert({ account_id: channel.account_id, conversation_id: conversation.id, contact_id: contact.id, direction: 'inbound', content_type: 'text', content_text: text, message_id: message.id || null, status: 'received', metadata: payload });
    }
  }
  return NextResponse.json({ accepted: true });
}
