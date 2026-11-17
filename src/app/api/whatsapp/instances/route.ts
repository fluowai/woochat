import { NextRequest, NextResponse } from 'next/server';
import { createClient as createServerClient } from '@/lib/supabase/server';
import { createClient as createAdminClient } from '@supabase/supabase-js';
import { wahaSessions } from '@/lib/whatsapp/providers/waha-provider';

function admin() {
  return createAdminClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);
}

async function identity() {
  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await admin().from('profiles').select('account_id').or(`id.eq.${user.id},user_id.eq.${user.id}`).maybeSingle();
  return data?.account_id ? { user, accountId: data.account_id } : null;
}

const sessionName = (accountId: string) => `account_${accountId.replace(/[^a-zA-Z0-9_-]/g, '_')}`;

export async function GET() {
  const current = await identity();
  if (!current) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const name = sessionName(current.accountId);
  try {
    const status = await wahaSessions.status(name);
    let qrCode: string | null = null;
    if (String(status.status).toUpperCase().includes('SCAN')) {
      const screenshot = await wahaSessions.screenshot(name).catch(() => null);
      if (screenshot?.data) qrCode = screenshot.data.startsWith('data:') ? screenshot.data : `data:${screenshot.mimetype || 'image/png'};base64,${screenshot.data}`;
    }
    return NextResponse.json({ success: true, sessionId: name, status: status.status, qrCode });
  } catch (error) {
    if (error && typeof error === 'object' && 'status' in error && error.status === 404) {
      return NextResponse.json({ success: true, sessionId: name, status: 'disconnected', qrCode: null });
    }
    return NextResponse.json({ success: false, sessionId: name, status: 'offline', error: error instanceof Error ? error.message : 'WAHA unavailable' }, { status: 503 });
  }
}

function safeWahaBody(body: string) {
  return body
    .replace(/("?(?:api[_-]?key|token|secret|password|authorization|access[_-]?token)"?\s*[:=]\s*)[^,}\s]+/gi, '$1[REDACTED]')
    .replace(/([?&](?:api[_-]?key|token|secret|password|authorization|access[_-]?token)=)[^&\s]+/gi, '$1[REDACTED]');
}

function logWahaError(operation: string, error: unknown) {
  if (error && typeof error === 'object' && 'status' in error) {
    const e = error as { status?: unknown; body?: unknown; message?: unknown };
    console.error('[WAHA] operation failed', {
      operation,
      status: e.status,
      body: safeWahaBody(String(e.body ?? e.message ?? '')),
    });
    return;
  }
  console.error('[WAHA] operation failed', { operation, error: error instanceof Error ? error.message : String(error) });
}

export async function POST() {
  const current = await identity();
  if (!current) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const name = sessionName(current.accountId);
  try {
    await wahaSessions.create(name);
    await wahaSessions.start(name);
    await admin().from('whatsapp_channels').upsert({ account_id: current.accountId, user_id: current.user.id, provider: 'waha', name: 'WhatsApp WAHA', phone_number_id: name, connection_state: 'disconnected', updated_at: new Date().toISOString() }, { onConflict: 'phone_number_id' });
    return NextResponse.json({ success: true, sessionId: name, status: 'scan_qr' });
  } catch (error) {
    logWahaError('create-or-start-session', error);
    return NextResponse.json({ success: false, error: error instanceof Error ? error.message : 'Unable to start WAHA session' }, { status: 502 });
  }
}

export async function DELETE(_request: NextRequest) {
  const current = await identity();
  if (!current) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const name = sessionName(current.accountId);
  await wahaSessions.logout(name).catch(() => null);
  await admin().from('whatsapp_channels').delete().eq('account_id', current.accountId).eq('provider', 'waha');
  return NextResponse.json({ success: true, sessionId: name });
}
