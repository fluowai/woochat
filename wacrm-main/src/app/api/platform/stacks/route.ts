import { NextResponse } from 'next/server';

import { toErrorResponse } from '@/lib/auth/account';
import { checkRateLimit, rateLimitResponse, RATE_LIMITS } from '@/lib/rate-limit';
import { requirePlatformRole } from '@/lib/saas/platform-access';
import { resellerAdminClient } from '@/lib/resellers/admin-client';
import {
  DEFAULT_STACK_IMAGE,
  generateStackForReseller,
  StackGenerationError,
} from '@/lib/stacks/generate';

export const runtime = 'nodejs';

const STACK_COLUMNS =
  'installation_id, reseller_id, mode, app_version, host, last_seen, status';

interface GenerateBody {
  reseller_id?: unknown;
  host?: unknown;
  siteUrl?: unknown;
  brandName?: unknown;
  image?: unknown;
  installationId?: unknown;
  validDays?: unknown;
  gracePeriodDays?: unknown;
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function readString(
  body: GenerateBody,
  field: keyof GenerateBody,
): string | undefined {
  const value = body[field];
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'string') {
    throw new StackGenerationError('INVALID_REQUEST', `${field} tem de ser uma string.`, 400);
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function readNumber(
  body: GenerateBody,
  field: keyof GenerateBody,
  min: number,
  max: number,
): number | undefined {
  const value = body[field];
  if (value === undefined || value === null) return undefined;
  if (
    typeof value !== 'number' ||
    !Number.isInteger(value) ||
    value < min ||
    value > max
  ) {
    throw new StackGenerationError(
      'INVALID_REQUEST',
      `${field} tem de ser um inteiro entre ${min} e ${max}.`,
      400,
    );
  }
  return value;
}

/** Lista as stacks registadas. */
export async function GET() {
  try {
    const ctx = await requirePlatformRole('support');

    const { data, error } = await ctx.supabase
      .from('stacks')
      .select(STACK_COLUMNS)
      .order('last_seen', { ascending: false });

    if (error) {
      console.error('[platform/stacks] list error:', error);
      return NextResponse.json(
        { error: 'Falha ao carregar as stacks.' },
        { status: 500 },
      );
    }

    return NextResponse.json({ stacks: data ?? [] });
  } catch (err) {
    return toErrorResponse(err);
  }
}

/**
 * Gera o pacote de instalação de uma stack para um reseller. A senha de
 * controlo e a licença só são mostradas nesta resposta.
 */
export async function POST(request: Request) {
  try {
    const ctx = await requirePlatformRole('mega_admin');

    const limit = checkRateLimit(
      `platform:stackGenerate:${ctx.userId}`,
      RATE_LIMITS.adminAction,
    );
    if (!limit.success) return rateLimitResponse(limit);

    const body = (await request.json().catch(() => null)) as GenerateBody | null;
    const resellerId = readString(body ?? {}, 'reseller_id');
    if (!resellerId || !UUID_PATTERN.test(resellerId)) {
      return NextResponse.json(
        { error: 'reseller_id inválido.', code: 'INVALID_REQUEST' },
        { status: 400 },
      );
    }

    const { data: reseller } = await resellerAdminClient()
      .from('resellers')
      .select('name, slug')
      .eq('id', resellerId)
      .maybeSingle();

    const host =
      readString(body ?? {}, 'host') ??
      `${reseller?.slug ?? 'stack'}.wootech.com.br`;

    const generated = await generateStackForReseller({
      resellerId,
      actorId: ctx.userId,
      host,
      siteUrl: readString(body ?? {}, 'siteUrl'),
      brandName: readString(body ?? {}, 'brandName') ?? reseller?.name,
      image: readString(body ?? {}, 'image'),
      installationId: readString(body ?? {}, 'installationId'),
      validDays: readNumber(body ?? {}, 'validDays', 1, 3650),
      gracePeriodDays: readNumber(body ?? {}, 'gracePeriodDays', 0, 365),
    });

    return NextResponse.json(
      {
        installationId: generated.installationId,
        resellerId,
        host,
        licenseValidUntil: generated.licenseValidUntil,
        stackPassword: generated.stackPassword,
        licenseKey: generated.licenseKey,
        compose: generated.bundle.compose,
        env: generated.bundle.env,
        readme: generated.bundle.readme,
        dataSourceStatus: generated.dataSourceStatus,
        defaults: { image: DEFAULT_STACK_IMAGE },
      },
      { status: 201 },
    );
  } catch (err) {
    if (err instanceof StackGenerationError) {
      console.error('[platform/stacks] generation error:', err.code, err.message);
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: err.status },
      );
    }
    return toErrorResponse(err);
  }
}
