import { NextResponse } from 'next/server';

import { toErrorResponse } from '@/lib/auth/account';
import { supabaseAdmin } from '@/lib/flows/admin-client';
import {
  generateLicenseKeyPair,
  issueStackLicense,
} from '@/lib/licensing/stack-license';
import { checkRateLimit, rateLimitResponse, RATE_LIMITS } from '@/lib/rate-limit';
import { recordAuditLog } from '@/lib/saas/audit';
import { requirePlatformRole } from '@/lib/saas/platform-access';

export const runtime = 'nodejs';

const LICENSE_COLUMNS =
  'id, reseller_id, installation_id, jti, license_key, mode, valid_until, grace_period_days, features, status, issued_by, issued_at, revoked_at, revoked_reason';

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const MAX_INSTALLATION_ID_LEN = 128;
const MAX_GRACE_DAYS = 365;
const MAX_FEATURES_KEYS = 64;
const SECONDS_PER_DAY = 86_400;

interface LicenseRow {
  id: string;
  reseller_id: string;
  installation_id: string;
  jti: string;
  license_key?: string;
  mode: string;
  valid_until: string;
  grace_period_days: number;
  features: Record<string, unknown>;
  status: string;
  issued_by: string | null;
  issued_at: string;
  revoked_at: string | null;
  revoked_reason: string | null;
}

interface IssueRequestBody {
  reseller_id?: unknown;
  installation_id?: unknown;
  mode?: unknown;
  domain?: unknown;
  valid_until?: unknown;
  grace_period_days?: unknown;
  features?: unknown;
}

interface ParsedIssueBody {
  reseller_id: string;
  installation_id: string;
  mode: 'hosted' | 'self_hosted';
  domain?: string | null;
  validUntil: Date;
  grace_period_days: number;
  features: Record<string, unknown>;
}

type ParseResult =
  | { ok: true; value: ParsedIssueBody }
  | { ok: false; error: string };

function calculateStatus(
  row: Pick<LicenseRow, 'status' | 'valid_until' | 'grace_period_days'>,
  now: Date,
): 'valid' | 'grace' | 'expired' | 'revoked' | 'invalid' {
  if (row.status === 'revoked') return 'revoked';
  if (row.status === 'expired') return 'expired';
  const expiresAt = Date.parse(row.valid_until);
  if (Number.isNaN(expiresAt)) return 'invalid';
  const nowMs = now.getTime();
  if (nowMs <= expiresAt) return 'valid';
  if (nowMs <= expiresAt + Math.max(0, row.grace_period_days) * SECONDS_PER_DAY * 1000) {
    return 'grace';
  }
  return 'expired';
}

function parseFeatures(value: unknown): Record<string, unknown> | null {
  if (value === undefined || value === null) return {};
  if (typeof value !== 'object' || Array.isArray(value)) return null;
  const entries = Object.entries(value as Record<string, unknown>);
  if (entries.length > MAX_FEATURES_KEYS) return null;
  return value as Record<string, unknown>;
}

function parseIssueBody(body: IssueRequestBody | null): ParseResult {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Corpo da requisição inválido.' };
  }

  const resellerId =
    typeof body.reseller_id === 'string' ? body.reseller_id.trim() : '';
  if (!UUID_PATTERN.test(resellerId)) {
    return { ok: false, error: 'reseller_id inválido.' };
  }

  const installationId =
    typeof body.installation_id === 'string' ? body.installation_id.trim() : '';
  if (!installationId || installationId.length > MAX_INSTALLATION_ID_LEN) {
    return { ok: false, error: 'installation_id inválido.' };
  }

  if (body.mode !== 'hosted' && body.mode !== 'self_hosted') {
    return { ok: false, error: 'mode deve ser hosted ou self_hosted.' };
  }

  const validUntil =
    typeof body.valid_until === 'string'
      ? new Date(body.valid_until)
      : new Date(Number.NaN);
  if (Number.isNaN(validUntil.getTime()) || validUntil.getTime() <= Date.now()) {
    return { ok: false, error: 'valid_until deve ser uma data futura.' };
  }

  const grace = body.grace_period_days;
  if (
    typeof grace !== 'number' ||
    !Number.isInteger(grace) ||
    grace < 0 ||
    grace > MAX_GRACE_DAYS
  ) {
    return { ok: false, error: 'grace_period_days inválido.' };
  }

  const features = parseFeatures(body.features);
  if (features === null) {
    return { ok: false, error: 'features deve ser um objeto JSON.' };
  }

  const domain =
    typeof body.domain === 'string' && body.domain.trim().length > 0
      ? body.domain.trim()
      : null;

  return {
    ok: true,
    value: {
      reseller_id: resellerId,
      installation_id: installationId,
      mode: body.mode,
      domain,
      validUntil,
      grace_period_days: grace,
      features,
    },
  };
}

type SigningKeys =
  | { ok: true; privateKeyB64: string; publicKeyB64: string }
  | { ok: false; error: string };

async function resolveSigningKeys(): Promise<SigningKeys> {
  const envPrivate = process.env.LICENSE_PRIVATE_KEY ?? null;
  const envPublic = process.env.LICENSE_PUBLIC_KEY ?? null;

  if (envPrivate && envPublic) {
    return { ok: true, privateKeyB64: envPrivate, publicKeyB64: envPublic };
  }
  if (envPrivate && !envPublic) {
    return {
      ok: false,
      error: 'LICENSE_PUBLIC_KEY não configurada no control plane.',
    };
  }
  if (!envPrivate && envPublic) {
    return {
      ok: false,
      error: 'LICENSE_PRIVATE_KEY não configurada no control plane.',
    };
  }

  const pair = await generateLicenseKeyPair();
  return {
    ok: true,
    privateKeyB64: pair.privateKeyB64,
    publicKeyB64: pair.publicKeyB64,
  };
}

export async function GET() {
  try {
    const ctx = await requirePlatformRole('support');

    const { data, error } = await ctx.supabase
      .from('stack_licenses')
      .select(LICENSE_COLUMNS)
      .order('issued_at', { ascending: false });

    if (error) {
      console.error('[platform/licenses] list error:', error);
      return NextResponse.json(
        { error: 'Falha ao carregar as licenças.' },
        { status: 500 },
      );
    }

    const keys = await resolveSigningKeys();
    const publicKeyB64 = keys.ok ? keys.publicKeyB64 : null;
    const now = new Date();
    const rows = (data ?? []) as LicenseRow[];
    return NextResponse.json({
      publicKeyB64,
      licenses: rows.map((row) => ({
        ...row,
        status_calculated: calculateStatus(row, now),
      })),
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requirePlatformRole('mega_admin');

    const limit = checkRateLimit(
      `admin:stackLicenseIssue:${ctx.userId}`,
      RATE_LIMITS.adminAction,
    );
    if (!limit.success) return rateLimitResponse(limit);

    const body = (await request.json().catch(() => null)) as IssueRequestBody | null;
    const parsed = parseIssueBody(body);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }
    const input = parsed.value;

    const keys = await resolveSigningKeys();
    if (!keys.ok) {
      return NextResponse.json({ error: keys.error }, { status: 500 });
    }

    const issued = await issueStackLicense({
      privateKeyB64: keys.privateKeyB64,
      resellerId: input.reseller_id,
      installationId: input.installation_id,
      mode: input.mode,
      domain: input.domain,
      validUntil: input.validUntil,
      gracePeriodDays: input.grace_period_days,
      features: input.features,
    });

    const admin = supabaseAdmin();
    const { data: row, error } = await admin
      .from('stack_licenses')
      .insert({
        reseller_id: input.reseller_id,
        installation_id: input.installation_id,
        jti: issued.jti,
        license_key: issued.licenseKey,
        mode: input.mode,
        valid_until: input.validUntil.toISOString(),
        grace_period_days: input.grace_period_days,
        features: input.features,
        status: 'active',
        issued_by: ctx.userId,
      })
      .select('id, jti, mode, valid_until, issued_at')
      .single();

    if (error || !row) {
      console.error('[platform/licenses] insert error:', error);
      return NextResponse.json(
        { error: 'Falha ao gravar a licença.' },
        { status: 500 },
      );
    }

    await recordAuditLog(admin, {
      actorId: ctx.userId,
      action: 'stack_license.issued',
      targetType: 'stack_license',
      targetId: issued.jti,
      details: {
        reseller_id: input.reseller_id,
        installation_id: input.installation_id,
        mode: input.mode,
        valid_until: input.validUntil.toISOString(),
        grace_period_days: input.grace_period_days,
      },
    });

    return NextResponse.json(
      {
        id: row.id,
        license_key: issued.licenseKey,
        jti: issued.jti,
        exp: Math.floor(input.validUntil.getTime() / 1000),
        valid_until: input.validUntil.toISOString(),
        publicKeyB64: keys.publicKeyB64,
        mode: input.mode,
        domain: input.domain ?? null,
        installation_id: input.installation_id,
        reseller_id: input.reseller_id,
      },
      { status: 201 },
    );
  } catch (err) {
    return toErrorResponse(err);
  }
}
