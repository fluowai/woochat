import { NextResponse } from 'next/server';

import { supabaseAdmin } from '@/lib/flows/admin-client';
import {
  loadLicenseDenyList,
  loadLicenseDenyListVersion,
} from '@/lib/licensing/deny-list';
import { verifyStackLicense } from '@/lib/licensing/stack-license';

export const runtime = 'nodejs';

const NEXT_HEARTBEAT_S = 300;

interface HeartbeatRequestBody {
  license_key?: unknown;
}

export async function POST(request: Request): Promise<Response> {
  const body = (await request.json().catch(() => null)) as HeartbeatRequestBody | null;
  const fromBody = typeof body?.license_key === 'string' ? body.license_key.trim() : '';
  // O cron interno da stack envia a chave por header — evita ter de
  // montar JSON dentro do crontab (e aspas que o shell comeria).
  const fromHeader = (request.headers.get('x-stack-license') ?? '').trim();
  const licenseKey = fromBody || fromHeader;
  if (!licenseKey) {
    return NextResponse.json({ ok: false, reason: 'malformed' }, { status: 400 });
  }

  const publicKeyB64 = process.env.LICENSE_PUBLIC_KEY;
  if (!publicKeyB64) {
    return NextResponse.json({ ok: false, reason: 'unconfigured' }, { status: 503 });
  }

  const denyList = await loadLicenseDenyList();
  if (denyList === null) {
    return NextResponse.json({ ok: false, reason: 'server_error' }, { status: 500 });
  }

  const result = await verifyStackLicense(licenseKey, { publicKeyB64, denyList });
  if (!result.ok) {
    return NextResponse.json({ ok: false, reason: result.reason }, { status: 401 });
  }

  const now = new Date().toISOString();
  const { error } = await supabaseAdmin().from('stacks').upsert(
    {
      installation_id: result.claims.installation_id,
      reseller_id: result.claims.reseller_id,
      mode: result.claims.mode,
      last_seen: now,
      status: 'active',
    },
    { onConflict: 'installation_id' },
  );
  if (error) {
    console.error('[stacks/heartbeat] upsert error:', error);
  }

  const denyListVersion = await loadLicenseDenyListVersion();

  return NextResponse.json({
    ok: true,
    next_heartbeat_s: NEXT_HEARTBEAT_S,
    ...(denyListVersion === null ? {} : { deny_list_version: denyListVersion }),
  });
}
