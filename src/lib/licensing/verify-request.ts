import { NextResponse } from 'next/server';

import { maskSecret } from '@/lib/crypto/secrets';
import { supabaseAdmin } from '@/lib/flows/admin-client';
import { checkRateLimit, rateLimitResponse, RATE_LIMITS } from '@/lib/rate-limit';
import { recordAuditLog } from '@/lib/saas/audit';

import { loadLicenseDenyList } from './deny-list';
import { verifyStackLicense, type StackLicenseClaims } from './stack-license';

interface VerifyRequestBody {
  license_key?: unknown;
  installation_id?: unknown;
}

function clientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();
  const realIp = request.headers.get('x-real-ip');
  if (realIp) return realIp.trim();
  return 'unknown';
}

function readBody(body: VerifyRequestBody | null): {
  licenseKey: string;
  installationId: string;
} {
  return {
    licenseKey:
      typeof body?.license_key === 'string' ? body.license_key.trim() : '',
    installationId:
      typeof body?.installation_id === 'string'
        ? body.installation_id.trim()
        : '',
  };
}

async function auditFailure(
  reason: string,
  licenseKey: string,
  installationId: string,
): Promise<void> {
  await recordAuditLog(supabaseAdmin(), {
    action: 'license.verify_failed',
    targetType: 'stack_license',
    targetId: null,
    details: {
      reason,
      license_key_masked: maskSecret(licenseKey),
      installation_id: installationId || null,
    },
  });
}

async function touchStack(claims: StackLicenseClaims): Promise<void> {
  const { error } = await supabaseAdmin().from('stacks').upsert(
    {
      installation_id: claims.installation_id,
      reseller_id: claims.reseller_id,
      mode: claims.mode,
      last_seen: new Date().toISOString(),
      status: 'active',
    },
    { onConflict: 'installation_id' },
  );
  if (error) {
    console.error('[licensing/verify-request] stacks upsert error:', error);
  }
}

export async function handleLicenseVerify(request: Request): Promise<Response> {
  const limit = checkRateLimit(
    `licenseVerify:${clientIp(request)}`,
    RATE_LIMITS.invitationPeek,
  );
  if (!limit.success) return rateLimitResponse(limit);

  const body = (await request.json().catch(() => null)) as VerifyRequestBody | null;
  const { licenseKey, installationId } = readBody(body);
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
    await auditFailure(result.reason, licenseKey, installationId);
    console.warn(
      `[licensing/verify-request] rejected (${result.reason}) key=${maskSecret(licenseKey)}`,
    );
    return NextResponse.json({ ok: false, reason: result.reason }, { status: 401 });
  }

  if (installationId && installationId !== result.claims.installation_id) {
    await auditFailure('installation_mismatch', licenseKey, installationId);
    return NextResponse.json(
      { ok: false, reason: 'installation_mismatch' },
      { status: 403 },
    );
  }

  await touchStack(result.claims);

  return NextResponse.json({ ok: true, claims: result.claims });
}
