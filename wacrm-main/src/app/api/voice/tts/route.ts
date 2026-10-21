import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { synthesizeSpeech } from '@/lib/voice/voicebox-client';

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
    const { text, voiceId } = body;

    if (!text || typeof text !== 'string') {
      return NextResponse.json({ error: 'text is required' }, { status: 400 });
    }

    const result = await synthesizeSpeech(text, voiceId);

    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Speech synthesis failed';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
