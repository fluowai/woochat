import { NextResponse } from 'next/server';

import { toErrorResponse } from '@/lib/auth/account';
import { checkRateLimit, rateLimitResponse, RATE_LIMITS } from '@/lib/rate-limit';
import { requireResellerSuperAdmin } from '@/lib/resellers/auth';
import { resellerAdminClient } from '@/lib/resellers/admin-client';
import type { ResellerBranding } from '@/lib/resellers/types';
import { recordAuditLog } from '@/lib/saas/audit';

export const runtime = 'nodejs';

function sanitizeOptionalString(val: unknown, maxLen = 255): string | null {
  if (typeof val !== 'string') return null;
  const trimmed = val.trim();
  if (trimmed.length === 0) return null;
  return trimmed.slice(0, maxLen);
}

function sanitizeHexColor(val: unknown): string | null {
  if (typeof val !== 'string') return null;
  const trimmed = val.trim();
  if (/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(trimmed)) {
    return trimmed;
  }
  return null;
}

export async function GET() {
  try {
    const ctx = await requireResellerSuperAdmin();
    const admin = resellerAdminClient();

    const { data, error } = await admin
      .from('resellers')
      .select('id, name, slug, branding')
      .eq('id', ctx.resellerId)
      .maybeSingle();

    if (error || !data) {
      console.error('[reseller/branding] fetch error:', error);
      return NextResponse.json(
        { error: 'Não foi possível carregar as configurações de marca.' },
        { status: 500 },
      );
    }

    const branding = (data.branding ?? {}) as ResellerBranding;

    return NextResponse.json({
      resellerId: data.id,
      resellerName: data.name,
      resellerSlug: data.slug,
      branding: {
        brand_name: branding.brand_name ?? data.name,
        brand_short: branding.brand_short ?? data.name.slice(0, 15),
        tagline: branding.tagline ?? null,
        logo_url: branding.logo_url ?? null,
        logo_dark_url: branding.logo_dark_url ?? null,
        favicon_url: branding.favicon_url ?? null,
        primary_color: branding.primary_color ?? '#059669',
        theme_preset: branding.theme_preset ?? 'emerald',
        support_url: branding.support_url ?? null,
        terms_url: branding.terms_url ?? null,
        onboarding_completed: branding.onboarding_completed ?? false,
      },
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireResellerSuperAdmin();

    const limit = checkRateLimit(
      `reseller:branding:${ctx.userId}`,
      RATE_LIMITS.adminAction,
    );
    if (!limit.success) return rateLimitResponse(limit);

    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || typeof body !== 'object') {
      return NextResponse.json(
        { error: 'Corpo da requisição inválido.' },
        { status: 400 },
      );
    }

    const admin = resellerAdminClient();

    // Fetch existing branding to merge cleanly
    const { data: existing } = await admin
      .from('resellers')
      .select('branding, name')
      .eq('id', ctx.resellerId)
      .maybeSingle();

    const current = (existing?.branding ?? {}) as ResellerBranding;

    const brandName = sanitizeOptionalString(body.brand_name, 100) ?? current.brand_name ?? existing?.name ?? 'Woodesk';
    const brandShort = sanitizeOptionalString(body.brand_short, 30) ?? current.brand_short ?? brandName.slice(0, 15);
    const tagline = sanitizeOptionalString(body.tagline, 250);
    const logoUrl = sanitizeOptionalString(body.logo_url, 1000);
    const logoDarkUrl = sanitizeOptionalString(body.logo_dark_url, 1000);
    const faviconUrl = sanitizeOptionalString(body.favicon_url, 1000);
    const primaryColor = sanitizeHexColor(body.primary_color) ?? current.primary_color ?? '#059669';
    const themePreset = sanitizeOptionalString(body.theme_preset, 50) ?? current.theme_preset ?? 'emerald';
    const supportUrl = sanitizeOptionalString(body.support_url, 500);
    const termsUrl = sanitizeOptionalString(body.terms_url, 500);
    const onboardingCompleted = typeof body.onboarding_completed === 'boolean'
      ? body.onboarding_completed
      : (current.onboarding_completed ?? true);

    const updatedBranding: ResellerBranding = {
      brand_name: brandName,
      brand_short: brandShort,
      tagline: tagline ?? current.tagline,
      logo_url: logoUrl ?? current.logo_url,
      logo_dark_url: logoDarkUrl ?? current.logo_dark_url,
      favicon_url: faviconUrl ?? current.favicon_url,
      primary_color: primaryColor,
      theme_preset: themePreset,
      support_url: supportUrl ?? current.support_url,
      terms_url: termsUrl ?? current.terms_url,
      onboarding_completed: onboardingCompleted,
    };

    const { error: updateErr } = await admin
      .from('resellers')
      .update({
        branding: updatedBranding,
        updated_at: new Date().toISOString(),
      })
      .eq('id', ctx.resellerId);

    if (updateErr) {
      console.error('[reseller/branding] update error:', updateErr);
      return NextResponse.json(
        { error: 'Falha ao salvar as configurações de marca.' },
        { status: 500 },
      );
    }

    await recordAuditLog(admin, {
      actorId: ctx.userId,
      action: 'reseller.branding_updated',
      targetType: 'reseller',
      targetId: ctx.resellerId,
      details: {
        brand_name: brandName,
        onboarding_completed: onboardingCompleted,
      },
    });

    return NextResponse.json({
      success: true,
      branding: updatedBranding,
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}
