import { NextResponse } from 'next/server';

import { toErrorResponse } from '@/lib/auth/account';
import { checkRateLimit, rateLimitResponse, RATE_LIMITS } from '@/lib/rate-limit';
import { requireResellerSuperAdmin } from '@/lib/resellers/auth';
import { resellerAdminClient } from '@/lib/resellers/admin-client';
import { getMaskedDataSource } from '@/lib/resellers/data-source';
import {
  DEFAULT_STACK_IMAGE,
  generateStackForReseller,
  StackGenerationError,
} from '@/lib/stacks/generate';

export const runtime = 'nodejs';

const LICENSE_COLUMNS =
  'id, installation_id, jti, mode, valid_until, grace_period_days, status, issued_at';
const STACK_COLUMNS =
  'installation_id, mode, host, app_version, last_seen, status, created_at';

interface GenerateBody {
  host?: unknown;
  siteUrl?: unknown;
  brandName?: unknown;
  image?: unknown;
  installationId?: unknown;
  validDays?: unknown;
  gracePeriodDays?: unknown;
}

function readOptionalString(value: unknown, field: string): string | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'string') {
    throw new StackGenerationError(
      'INVALID_REQUEST',
      `${field} tem de ser uma string.`,
      400,
    );
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function readOptionalNumber(
  value: unknown,
  field: string,
  min: number,
  max: number,
): number | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) {
    throw new StackGenerationError(
      'INVALID_REQUEST',
      `${field} tem de ser um inteiro entre ${min} e ${max}.`,
      400,
    );
  }
  return value;
}

function parseBody(body: unknown): {
  host?: string;
  siteUrl?: string;
  brandName?: string;
  image?: string;
  installationId?: string;
  validDays?: number;
  gracePeriodDays?: number;
} {
  const raw = (body ?? {}) as GenerateBody;
  return {
    host: readOptionalString(raw.host, 'host'),
    siteUrl: readOptionalString(raw.siteUrl, 'siteUrl'),
    brandName: readOptionalString(raw.brandName, 'brandName'),
    image: readOptionalString(raw.image, 'image'),
    installationId: readOptionalString(raw.installationId, 'installationId'),
    validDays: readOptionalNumber(raw.validDays, 'validDays', 1, 3650),
    gracePeriodDays: readOptionalNumber(
      raw.gracePeriodDays,
      'gracePeriodDays',
      0,
      365,
    ),
  };
}

/**
 * Estado da stack do super admin: data source (Supabase/MinIO próprios),
 * licenças emitidas e stacks registadas.
 */
export async function GET() {
  try {
    const ctx = await requireResellerSuperAdmin();
    const admin = resellerAdminClient();

    const [dataSource, licensesRes, stacksRes] = await Promise.all([
      getMaskedDataSource(ctx.resellerId),
      admin
        .from('stack_licenses')
        .select(LICENSE_COLUMNS)
        .eq('reseller_id', ctx.resellerId)
        .order('issued_at', { ascending: false }),
      admin
        .from('stacks')
        .select(STACK_COLUMNS)
        .eq('reseller_id', ctx.resellerId)
        .order('created_at', { ascending: false }),
    ]);

    if (licensesRes.error || stacksRes.error) {
      console.error('[reseller/stack] list error:', licensesRes.error ?? stacksRes.error);
      return NextResponse.json(
        { error: 'Falha ao carregar o estado da stack.' },
        { status: 500 },
      );
    }

    return NextResponse.json({
      dataSource,
      licenses: licensesRes.data ?? [],
      stacks: stacksRes.data ?? [],
      defaults: {
        image: DEFAULT_STACK_IMAGE,
      },
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}

/**
 * Gera (ou regenera) o pacote de instalação da stack.
 *
 * A resposta traz o compose, o `.env` e a senha de controlo — em claro,
 * uma única vez. Depois disto só existe o hash no control plane.
 */
export async function POST(request: Request) {
  try {
    const ctx = await requireResellerSuperAdmin();

    const limit = checkRateLimit(
      `reseller:stack:${ctx.userId}`,
      RATE_LIMITS.adminAction,
    );
    if (!limit.success) return rateLimitResponse(limit);

    const body = await request.json().catch(() => null);
    const parsed = parseBody(body);

    const { data: reseller } = await resellerAdminClient()
      .from('resellers')
      .select('name, slug')
      .eq('id', ctx.resellerId)
      .maybeSingle();

    const host = parsed.host ?? `${reseller?.slug ?? 'stack'}.wootech.com.br`;

    const generated = await generateStackForReseller({
      resellerId: ctx.resellerId,
      actorId: ctx.userId,
      host,
      siteUrl: parsed.siteUrl,
      brandName: parsed.brandName ?? reseller?.name,
      image: parsed.image,
      installationId: parsed.installationId,
      validDays: parsed.validDays,
      gracePeriodDays: parsed.gracePeriodDays,
    });

    return NextResponse.json(
      {
        installationId: generated.installationId,
        host,
        licenseValidUntil: generated.licenseValidUntil,
        // Uma vez — não volta a ser mostrada.
        stackPassword: generated.stackPassword,
        licenseKey: generated.licenseKey,
        compose: generated.bundle.compose,
        env: generated.bundle.env,
        readme: generated.bundle.readme,
        dataSourceStatus: generated.dataSourceStatus,
      },
      { status: 201 },
    );
  } catch (err) {
    if (err instanceof StackGenerationError) {
      console.error('[reseller/stack] generation error:', err.code, err.message);
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: err.status },
      );
    }
    return toErrorResponse(err);
  }
}
