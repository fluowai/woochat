import { NextResponse } from 'next/server';
import { requireRole, toErrorResponse } from '@/lib/auth/account';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

export async function GET() {
  try { const { supabase, accountId } = await requireRole('agent'); const { data, error } = await supabase.from('voicebox_profiles').select('id,name,provider_profile_id,status,consent_confirmed,created_at').eq('account_id', accountId).neq('status','revoked').order('created_at',{ ascending:false }); if (error) throw error; return NextResponse.json({ profiles: data ?? [] }); } catch (error) { return toErrorResponse(error); }
}

export async function POST(request: Request) {
  try {
    const { supabase, accountId, userId } = await requireRole('admin');
    const form = await request.formData(); const file = form.get('audio'); const name = String(form.get('name') || 'Minha voz').slice(0,80); const consent = form.get('consent') === 'true';
    if (!consent) return NextResponse.json({ error: 'Confirme que você tem direitos e autorização para clonar esta voz.' }, { status: 400 });
    if (!(file instanceof File) || !file.type.startsWith('audio/') || file.size > 25 * 1024 * 1024) return NextResponse.json({ error: 'Envie um arquivo de áudio de até 25 MB.' }, { status: 400 });
    const id = crypto.randomUUID(); const path = `${accountId}/${id}-${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`; const admin = getSupabaseAdmin();
    const upload = await admin.storage.from('voice-profiles').upload(path, Buffer.from(await file.arrayBuffer()), { contentType: file.type, upsert: false }); if (upload.error) throw upload.error;
    const { data: profile, error } = await supabase.from('voicebox_profiles').insert({ id, account_id: accountId, name, source_path: path, consent_confirmed: true, consent_actor: userId, consent_at: new Date().toISOString(), status: 'ready' }).select('id,name,status,consent_confirmed').single();
    if (error) throw error;
    return NextResponse.json({ profile }, { status: 201 });
  } catch (error) { return toErrorResponse(error); }
}
