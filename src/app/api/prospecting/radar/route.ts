import { NextResponse } from 'next/server';
import { getCurrentAccount, toErrorResponse } from '@/lib/auth/account';
import { getTenantIntegrationCredentials } from '@/lib/integrations/tenant-integrations';
import { ProspectingError } from '@/lib/prospecting/errors';
import {
  searchRadarCompanies,
  type RadarSearchParams,
} from '@/lib/prospecting/radar-service';
import { requireModule } from '@/lib/saas/modules';
import { checkAccountQuota } from '@/lib/platform/plan-quotas';

type ValidationResult<T> = { ok: true; value: T } | { ok: false; error: string };

interface ValidatedRadarParams {
  cnae?: string;
  cnaes?: string[];
  uf?: string;
  city?: string;
  days: number;
  minCapital?: number;
  maxCapital?: number;
  onlyDecisionMaker: boolean;
  onlyCellPhone: boolean;
  excludeMei: boolean;
  limit: number;
  cursor?: string;
  provider?: string;
}

const ALLOWED_KEYS = new Set([
  'cnae',
  'cnaes',
  'uf',
  'city',
  'days',
  'minCapital',
  'maxCapital',
  'onlyDecisionMaker',
  'onlyCellPhone',
  'excludeMei',
  'limit',
  'cursor',
  'provider',
]);

const CNAE_PATTERN = /^\d{4,7}$/;
const CITY_PATTERN = /^[\p{L}\p{N}\s.'-]+$/u;
const PROVIDER_PATTERN = /^[a-z0-9_]{2,32}$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readString(
  raw: unknown,
  field: string,
  maxLength: number,
  pattern?: RegExp
): ValidationResult<string | undefined> {
  if (raw === undefined || raw === null) return { ok: true, value: undefined };
  if (typeof raw !== 'string') return { ok: false, error: `Campo ${field} deve ser string.` };
  const value = raw.trim();
  if (!value) return { ok: true, value: undefined };
  if (value.length > maxLength) return { ok: false, error: `Campo ${field} excede ${maxLength} caracteres.` };
  if (pattern && !pattern.test(value)) return { ok: false, error: `Campo ${field} contém caracteres inválidos.` };
  return { ok: true, value };
}

function readStringArray(raw: unknown, field: string, maxItems: number): ValidationResult<string[] | undefined> {
  if (raw === undefined || raw === null) return { ok: true, value: undefined };
  if (!Array.isArray(raw)) return { ok: false, error: `Campo ${field} deve ser um array de strings.` };
  if (raw.length === 0 || raw.length > maxItems) {
    return { ok: false, error: `Campo ${field} deve ter entre 1 e ${maxItems} itens.` };
  }
  const values: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string' || !item.trim()) {
      return { ok: false, error: `Campo ${field} não pode conter itens vazios.` };
    }
    const parsed = readString(item, field, 7, CNAE_PATTERN);
    if (!parsed.ok) return parsed;
    if (parsed.value && !values.includes(parsed.value)) values.push(parsed.value);
  }
  return { ok: true, value: values };
}

function readNumber(
  raw: unknown,
  field: string,
  min: number,
  max: number,
  integer = false
): ValidationResult<number | undefined> {
  if (raw === undefined || raw === null) return { ok: true, value: undefined };
  if (typeof raw !== 'number' || !Number.isFinite(raw)) {
    return { ok: false, error: `Campo ${field} deve ser um número finito.` };
  }
  if (integer && !Number.isInteger(raw)) {
    return { ok: false, error: `Campo ${field} deve ser um número inteiro.` };
  }
  if (raw < min || raw > max) {
    return { ok: false, error: `Campo ${field} deve estar entre ${min} e ${max}.` };
  }
  return { ok: true, value: raw };
}

function readBoolean(raw: unknown, field: string, fallback: boolean): ValidationResult<boolean> {
  if (raw === undefined || raw === null) return { ok: true, value: fallback };
  if (typeof raw !== 'boolean') return { ok: false, error: `Campo ${field} deve ser booleano.` };
  return { ok: true, value: raw };
}

function validateRadarBody(body: unknown): ValidationResult<ValidatedRadarParams> {
  if (!isRecord(body)) return { ok: false, error: 'Payload JSON inválido.' };

  for (const key of Object.keys(body)) {
    if (!ALLOWED_KEYS.has(key)) return { ok: false, error: `Campo não permitido: ${key}` };
  }

  const cnae = readString(body.cnae, 'cnae', 7, CNAE_PATTERN);
  if (!cnae.ok) return cnae;

  const cnaes = readStringArray(body.cnaes, 'cnaes', 50);
  if (!cnaes.ok) return cnaes;

  const uf = readString(body.uf, 'uf', 3, /^(?:ALL|[A-Za-z]{2})$/);
  if (!uf.ok) return uf;

  const city = readString(body.city, 'city', 80, CITY_PATTERN);
  if (!city.ok) return city;

  // days = 0 means "any opening period"
  const days = readNumber(body.days, 'days', 0, 3650, true);
  if (!days.ok) return days;

  const minCapital = readNumber(body.minCapital, 'minCapital', 0, 1e12);
  if (!minCapital.ok) return minCapital;

  const maxCapital = readNumber(body.maxCapital, 'maxCapital', 0, 1e12);
  if (!maxCapital.ok) return maxCapital;

  if (minCapital.value !== undefined && maxCapital.value !== undefined && minCapital.value > maxCapital.value) {
    return { ok: false, error: 'minCapital não pode ser maior que maxCapital.' };
  }

  const onlyDecisionMaker = readBoolean(body.onlyDecisionMaker, 'onlyDecisionMaker', false);
  if (!onlyDecisionMaker.ok) return onlyDecisionMaker;

  const onlyCellPhone = readBoolean(body.onlyCellPhone, 'onlyCellPhone', false);
  if (!onlyCellPhone.ok) return onlyCellPhone;

  const excludeMei = readBoolean(body.excludeMei, 'excludeMei', true);
  if (!excludeMei.ok) return excludeMei;

  const limit = readNumber(body.limit, 'limit', 1, 100, true);
  if (!limit.ok) return limit;

  const cursor = readString(body.cursor, 'cursor', 256);
  if (!cursor.ok) return cursor;

  const provider = readString(body.provider, 'provider', 32, PROVIDER_PATTERN);
  if (!provider.ok) return provider;

  return {
    ok: true,
    value: {
      cnae: cnae.value,
      cnaes: cnaes.value,
      uf: uf.value?.toUpperCase(),
      city: city.value,
      days: days.value ?? 0,
      minCapital: minCapital.value,
      maxCapital: maxCapital.value,
      onlyDecisionMaker: onlyDecisionMaker.value,
      onlyCellPhone: onlyCellPhone.value,
      excludeMei: excludeMei.value,
      limit: limit.value ?? 25,
      cursor: cursor.value,
      provider: provider.value?.toLowerCase(),
    },
  };
}

export async function POST(request: Request) {
  try {
    const ctx = await getCurrentAccount();
    await requireModule(ctx.supabase, ctx.accountId, 'radar_cnpj');
    const [queryQuota, leadQuota] = await Promise.all([
      checkAccountQuota(ctx.accountId, 'prospecting_queries', 1),
      checkAccountQuota(ctx.accountId, 'prospecting_leads', 0),
    ]);
    if (!queryQuota.allowed) {
      return NextResponse.json(
        { error: 'Limite mensal de consultas de prospecção atingido.', quota: queryQuota },
        { status: 429 }
      );
    }
    if (!leadQuota.allowed) {
      return NextResponse.json(
        { error: 'Limite mensal de leads qualificados atingido.', quota: leadQuota },
        { status: 429 }
      );
    }

    const body = await request.json().catch(() => null);
    const validated = validateRadarBody(body);
    if (!validated.ok) {
      return NextResponse.json({ error: validated.error }, { status: 400 });
    }

    const remaining = Number.isFinite(leadQuota.remaining)
      ? Math.max(0, Math.floor(leadQuota.remaining))
      : validated.value.limit;
    const effectiveLimit = Math.max(1, Math.min(validated.value.limit, remaining, 100));

    const integration = await getTenantIntegrationCredentials(ctx.accountId, 'cnpj_provider').catch(() => null);
    const cfg = (integration?.config || {}) as Record<string, unknown>;
    const creds = (integration?.credentials || {}) as Record<string, unknown>;

    const params: RadarSearchParams = { ...validated.value, limit: effectiveLimit };
    const result = await searchRadarCompanies(params, {
      provider: validated.value.provider || (cfg.provider ? String(cfg.provider) : undefined),
      apiKey: creds.apiKey ? String(creds.apiKey).trim() : undefined,
      baseUrl: cfg.baseUrl ? String(cfg.baseUrl).trim() : undefined,
    });

    try {
      await ctx.supabase.from('prospecting_searches').insert({
        account_id: ctx.accountId,
        provider_internal: result.providerUsed,
        result_count: result.leads.length,
      });
    } catch {
      // Search audit logging is best-effort
    }

    return NextResponse.json(result);
  } catch (err) {
    console.error('[Radar CNPJ]', err);
    if (err instanceof ProspectingError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return toErrorResponse(err);
  }
}
