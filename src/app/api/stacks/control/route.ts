import { NextResponse } from 'next/server';

import { evaluateBootControl } from '@/lib/licensing/boot-gate';
import { getLicenseGateState } from '@/lib/licensing/license-gate';
import { authorizeStackControl } from '@/lib/stacks/control-auth';

export const runtime = 'nodejs';

interface ControlBody {
  password?: unknown;
}

/**
 * Endpoint de controlo da stack. Protegido pela senha de controlo da
 * stack (`STACK_ACCESS_PASSWORD`).
 *
 * Devolve o estado da instância — licença, instalação, armazenamento —
 * sem nunca expor segredos. É o que o super admin consulta para
 * confirmar que a stack dele está de pé e licenciada.
 */
export async function GET(request: Request) {
  return handle(request, null);
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as ControlBody | null;
  return handle(request, body);
}

async function handle(request: Request, body: ControlBody | null) {
  const auth = await authorizeStackControl(request, body?.password);

  if (!auth.ok) {
    const status = auth.code === 'MISSING_PASSWORD' ? 400 : 401;
    return NextResponse.json(
      { ok: false, error: auth.code },
      { status },
    );
  }

  const license = await getLicenseGateState();
  const boot = await evaluateBootControl();

  return NextResponse.json({
    ok: true,
    installationId: auth.installationId ?? process.env.INSTALLATION_ID ?? null,
    license: {
      status: license.status,
      mode: license.mode,
      reason: license.reason ?? null,
      expiresAt: license.claims?.exp
        ? new Date(license.claims.exp * 1000).toISOString()
        : null,
      graceDays: license.claims?.grace ?? null,
    },
    boot: { ok: boot.ok, reason: boot.reason ?? null },
    storage: {
      provider: process.env.STORAGE_PROVIDER ?? 'supabase',
      endpoint: process.env.MINIO_ENDPOINT ?? null,
      bucket: process.env.MINIO_BUCKET ?? null,
    },
    supabase: {
      url: process.env.NEXT_PUBLIC_SUPABASE_URL ?? null,
    },
    version: '0.8.0',
    uptimeSeconds: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
  });
}
