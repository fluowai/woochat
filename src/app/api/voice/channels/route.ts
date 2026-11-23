import { NextResponse } from 'next/server';
import { requireRole, toErrorResponse } from '@/lib/auth/account';

export async function GET() {
  try {
    const { supabase, accountId } = await requireRole('agent');
    const [{ data: channels, error: channelsError }, { data: bindings, error: bindingsError }] = await Promise.all([
      supabase.from('whatsapp_channels').select('id,name,provider,phone_number_id,connection_state').eq('account_id', accountId).order('name'),
      supabase.from('voicebox_channel_bindings').select('channel_id,profile_id,enabled,reply_mode').eq('account_id', accountId),
    ]);
    if (channelsError) throw channelsError;
    if (bindingsError) throw bindingsError;
    return NextResponse.json({ channels: (channels ?? []).map((channel) => ({ ...channel, voice: (bindings ?? []).find((b) => b.channel_id === channel.id) ?? null })) });
  } catch (error) { return toErrorResponse(error); }
}

export async function PUT(request: Request) {
  try {
    const { supabase, accountId } = await requireRole('admin');
    const body = await request.json();
    const channelId = String(body.channel_id || '');
    const { data: channel } = await supabase.from('whatsapp_channels').select('id').eq('id', channelId).eq('account_id', accountId).maybeSingle();
    if (!channel) return NextResponse.json({ error: 'Canal inválido.' }, { status: 400 });
    const payload = { account_id: accountId, channel_id: channelId, profile_id: body.profile_id || null, enabled: body.enabled !== false, reply_mode: ['text','voice','text_and_voice'].includes(body.reply_mode) ? body.reply_mode : 'voice' };
    const { data, error } = await supabase.from('voicebox_channel_bindings').upsert(payload, { onConflict: 'account_id,channel_id' }).select('*').single();
    if (error) throw error;
    return NextResponse.json({ binding: data });
  } catch (error) { return toErrorResponse(error); }
}
