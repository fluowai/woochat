import { NextResponse } from 'next/server';
import { requireRole, toErrorResponse } from '@/lib/auth/account';

const DEFAULTS = {
  enabled: false,
  default_voice_id: 'woochat-consultant-pt',
  language: 'pt-BR',
  default_speed: 1,
  fallback_to_text: true,
  max_chars: 1200,
};

export async function GET() {
  try {
    const { supabase, accountId } = await requireRole('agent');
    const { data, error } = await supabase.from('voicebox_configs').select('*').eq('account_id', accountId).maybeSingle();
    if (error) throw error;
    return NextResponse.json({ config: data ?? { ...DEFAULTS, account_id: accountId } });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PUT(request: Request) {
  try {
    const { supabase, accountId } = await requireRole('admin');
    const body = await request.json().catch(() => ({}));
    const payload = {
      account_id: accountId,
      enabled: Boolean(body.enabled),
      default_voice_id: String(body.default_voice_id || DEFAULTS.default_voice_id).slice(0, 120),
      language: 'pt-BR',
      default_speed: Math.min(2, Math.max(0.5, Number(body.default_speed) || 1)),
      fallback_to_text: body.fallback_to_text !== false,
      max_chars: Math.min(5000, Math.max(100, Number(body.max_chars) || 1200)),
    };
    const { data, error } = await supabase.from('voicebox_configs').upsert(payload, { onConflict: 'account_id' }).select('*').single();
    if (error) throw error;
    return NextResponse.json({ config: data });
  } catch (error) {
    return toErrorResponse(error);
  }
}
