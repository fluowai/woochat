import { NextResponse } from 'next/server';
import { getCurrentAccount, requireRole, toErrorResponse } from '@/lib/auth/account';
import {
  applyNicheModules,
  getEffectiveAccountModules,
  isModuleCode,
  ModuleToggleError,
  setAccountModuleEnabled,
  setAccountModulesBatch,
  type ModuleCode,
} from '@/lib/saas/modules';
import { isSegmentId, resolveSegment } from '@/lib/segments';
import { seedSegmentResources } from '@/lib/segments/seeding';
import { VERTICAL_MODULES } from '@/lib/verticals/catalog';

async function loadAccountNicheMeta(
  supabase: Awaited<ReturnType<typeof getCurrentAccount>>['supabase'],
  accountId: string
) {
  const { data, error } = await supabase
    .from('accounts')
    .select('segment, onboarding_completed_at')
    .eq('id', accountId)
    .maybeSingle();

  if (!error && data) {
    const row = data as { segment?: string | null; onboarding_completed_at?: string | null };
    return {
      segment: resolveSegment(row.segment).id,
      onboardingCompleted: row.onboarding_completed_at !== null && row.onboarding_completed_at !== undefined,
    };
  }

  // Fallback for pre-108 schemas lacking onboarding_completed_at
  const { data: legacyData } = await supabase
    .from('accounts')
    .select('segment')
    .eq('id', accountId)
    .maybeSingle();

  const legacyRow = legacyData as { segment?: string | null } | null;
  return {
    segment: resolveSegment(legacyRow?.segment).id,
    onboardingCompleted: true,
  };
}

function buildSnapshotResponse(
  segment: string,
  onboardingCompleted: boolean,
  modules: Awaited<ReturnType<typeof getEffectiveAccountModules>>
) {
  const activeModuleCodes = modules
    .filter((mod) => mod.effectiveEnabled)
    .map((mod) => mod.code);
  const activeSet = new Set(activeModuleCodes);
  const activeVerticals = VERTICAL_MODULES.filter((v) => activeSet.has(v.code));

  return {
    segment: resolveSegment(segment).id,
    onboardingCompleted,
    modules,
    activeModuleCodes,
    activeVerticals,
  };
}

export async function GET() {
  try {
    const ctx = await getCurrentAccount();
    const [meta, modules] = await Promise.all([
      loadAccountNicheMeta(ctx.supabase, ctx.accountId),
      getEffectiveAccountModules(ctx.supabase, ctx.accountId),
    ]);

    return NextResponse.json(
      buildSnapshotResponse(meta.segment, meta.onboardingCompleted, modules)
    );
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function PATCH(request: Request) {
  try {
    const ctx = await requireRole('admin');
    const body = (await request.json().catch(() => null)) as {
      moduleCode?: unknown;
      enabled?: unknown;
      segment?: unknown;
      applyPreset?: unknown;
      completeOnboarding?: unknown;
      enabledModules?: unknown;
    } | null;

    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Payload inválido.' }, { status: 400 });
    }

    // 1. Single module toggle
    if (body.moduleCode !== undefined) {
      if (!isModuleCode(body.moduleCode) || typeof body.enabled !== 'boolean') {
        return NextResponse.json(
          { error: 'Informe um moduleCode válido e o booleano enabled.' },
          { status: 400 }
        );
      }

      if (body.moduleCode === 'medical_clinic_commercial') {
        return NextResponse.json(
          { error: 'Este módulo é ativado exclusivamente pelo Mega Admin ou Super Admin.' },
          { status: 403 }
        );
      }

      const modules = await setAccountModuleEnabled(
        ctx.supabase,
        ctx.accountId,
        body.moduleCode,
        body.enabled,
        'manual'
      );
      const meta = await loadAccountNicheMeta(ctx.supabase, ctx.accountId);
      return NextResponse.json(
        buildSnapshotResponse(meta.segment, meta.onboardingCompleted, modules)
      );
    }

    // 2. Segment/niche update and/or batch module update
    const hasSegment = body.segment !== undefined;
    const hasBatch = Array.isArray(body.enabledModules);
    const shouldCompleteOnboarding = body.completeOnboarding !== false;

    if (!hasSegment && !hasBatch && body.completeOnboarding === undefined) {
      return NextResponse.json(
        { error: 'Nenhuma alteração de nicho ou módulo informada.' },
        { status: 400 }
      );
    }

    let nextSegment: string | undefined;
    if (hasSegment) {
      if (!isSegmentId(body.segment)) {
        return NextResponse.json(
          { error: 'Nicho/segmento inválido.' },
          { status: 400 }
        );
      }
      nextSegment = body.segment;
    }

    const accountUpdate: Record<string, unknown> = {};
    if (nextSegment) accountUpdate.segment = nextSegment;
    if (shouldCompleteOnboarding) {
      accountUpdate.onboarding_completed_at = new Date().toISOString();
    }

    if (Object.keys(accountUpdate).length > 0) {
      const { error: updErr } = await ctx.supabase
        .from('accounts')
        .update(accountUpdate)
        .eq('id', ctx.accountId);

      if (updErr) {
        // Retry without onboarding_completed_at if column is not yet migrated
        if (nextSegment && 'onboarding_completed_at' in accountUpdate) {
          const { error: retryErr } = await ctx.supabase
            .from('accounts')
            .update({ segment: nextSegment })
            .eq('id', ctx.accountId);
          if (retryErr) {
            return NextResponse.json({ error: retryErr.message }, { status: 400 });
          }
        } else {
          return NextResponse.json({ error: updErr.message }, { status: 400 });
        }
      }
    }

    if (hasBatch) {
      const validCodes = (body.enabledModules as unknown[]).filter(
        (item): item is ModuleCode => isModuleCode(item)
      );
      if (validCodes.includes('medical_clinic_commercial')) {
        return NextResponse.json(
          { error: 'O módulo Clínica Comercial IA é ativado exclusivamente pelo Mega Admin ou Super Admin.' },
          { status: 403 }
        );
      }
      await setAccountModulesBatch(ctx.supabase, ctx.accountId, validCodes, 'manual');
    } else if (nextSegment && body.applyPreset !== false) {
      await applyNicheModules(ctx.supabase, ctx.accountId, nextSegment, {
        preserveManual: false,
        source: 'preset',
      });
    }

    if (nextSegment) {
      try {
        await seedSegmentResources(ctx.supabase, {
          accountId: ctx.accountId,
          userId: ctx.userId,
        });
      } catch (seedErr) {
        console.warn('[PATCH /api/account/modules] seed warning:', seedErr);
      }
    }

    const [meta, modules] = await Promise.all([
      loadAccountNicheMeta(ctx.supabase, ctx.accountId),
      getEffectiveAccountModules(ctx.supabase, ctx.accountId),
    ]);

    return NextResponse.json(
      buildSnapshotResponse(nextSegment ?? meta.segment, meta.onboardingCompleted, modules)
    );
  } catch (err) {
    if (err instanceof ModuleToggleError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return toErrorResponse(err);
  }
}
