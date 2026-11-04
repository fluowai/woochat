import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { initiateWhatsAppCall, sendCallAction } from '@/lib/whatsapp/calls/wacalls-client';

export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const { action, phone, contactName, callId, muted, fromPhone } = body;

    if (action === 'initiate') {
      if (!phone) {
        return NextResponse.json({ error: 'Phone number is required' }, { status: 400 });
      }

      const call = await initiateWhatsAppCall(phone, contactName || phone, fromPhone);
      return NextResponse.json({ success: true, call });
    }

    if (action === 'hangup' || action === 'answer' || action === 'mute') {
      await sendCallAction({ action, callId, muted });
      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Call signaling failed';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
