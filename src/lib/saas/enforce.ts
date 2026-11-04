import type { SupabaseClient } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';

import { supabaseAdmin } from '@/lib/flows/admin-client';
import { recordAuditLog } from './audit';
import { checkResourceLimit } from './limits';
import { ProvisioningError, requireResellerLicense } from './provisioning';
import { getAccountSubscription, isAccountOperational } from './subscriptions';
import type { Subscription, UsageMetric } from './types';

export type EnforcementCode =
  | 'PLAN_LIMIT'
  | 'ACCOUNT_SUSPENDED'
  | 'NO_SUBSCRIPTION'
  | 'LICENSE_REQUIRED'
  | 'LICENSE_REVOKED';

export type PlanLimitStatus = 402 | 403;

export class EnforcementError extends Error {
  readonly code: EnforcementCode;
  readonly status: PlanLimitStatus;
  readonly details: Record<string, unknown>;

  constructor(
    code: EnforcementCode,
    message: string,
    status: PlanLimitStatus,
    details: Record<string, unknown> = {},
  ) {
    super(message);
    this.name = 'EnforcementError';
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

export interface PlanLimitResource {
  supabase: SupabaseClient;
  metric: UsageMetric;
  customCount?: number;
  actorId?: string | null;
  requireSubscription?: boolean;
}

export type PlanLimitResourceArgs =
  | PlanLimitResource
  | Parameters<typeof checkResourceLimit>;

export type EnforceableError = EnforcementError | ProvisioningError;

function resolveResource(resource: PlanLimitResourceArgs): PlanLimitResource {
  if (Array.isArray(resource)) {
    const [supabase, , metric, customCount] = resource;
    return { supabase, metric, customCount };
  }
  return resource;
}

async function recordBlockedAudit(input: {
  accountId?: string | null;
  actorId?: string | null;
  action: 'plan.limit_hit' | 'provisioning.blocked';
  targetType: string;
  targetId?: string | null;
  details: Record<string, unknown>;
}): Promise<void> {
  try {
    await recordAuditLog(supabaseAdmin(), input);
  } catch (err) {
    console.error('[saas/enforce] audit_log write failed:', err);
  }
}

async function assertSubscriptionOperational(
  supabase: SupabaseClient,
  accountId: string,
  actorId?: string | null,
): Promise<Subscription | null> {
  const subscription = await getAccountSubscription(supabase, accountId);

  if (subscription && !isAccountOperational(subscription.status)) {
    await recordBlockedAudit({
      accountId,
      actorId,
      action: 'plan.limit_hit',
      targetType: 'subscription',
      targetId: subscription.id,
      details: {
        reason: 'subscription_status',
        status: subscription.status,
        plan_id: subscription.planId,
      },
    });
    throw new EnforcementError(
      'ACCOUNT_SUSPENDED',
      `Assinatura em status '${subscription.status}' — esta conta não pode realizar ações até a assinatura voltar a ficar ativa.`,
      403,
      { accountId, status: subscription.status },
    );
  }

  return subscription;
}

export async function enforceAccountOperational(
  supabase: SupabaseClient,
  accountId: string,
  actorId?: string | null,
): Promise<Subscription | null> {
  return assertSubscriptionOperational(supabase, accountId, actorId);
}

export async function enforcePlanLimit(
  accountId: string,
  resource: PlanLimitResourceArgs,
): Promise<void> {
  const { supabase, metric, customCount, actorId, requireSubscription } =
    resolveResource(resource);

  const subscription = await assertSubscriptionOperational(
    supabase,
    accountId,
    actorId,
  );

  if (!subscription && requireSubscription) {
    await recordBlockedAudit({
      accountId,
      actorId,
      action: 'plan.limit_hit',
      targetType: 'subscription',
      targetId: null,
      details: { reason: 'missing_subscription' },
    });
    throw new EnforcementError(
      'NO_SUBSCRIPTION',
      'A conta não possui assinatura de plano ativa.',
      403,
      { accountId },
    );
  }

  const check = await checkResourceLimit(
    supabase,
    accountId,
    metric,
    customCount,
  );
  if (check.allowed) return;

  await recordBlockedAudit({
    accountId,
    actorId,
    action: 'plan.limit_hit',
    targetType: 'subscription',
    targetId: subscription?.id ?? null,
    details: {
      reason: 'quota',
      resource: check.metric,
      current: check.current,
      limit: check.limit,
      plan_id: subscription?.planId ?? null,
    },
  });

  throw new EnforcementError(
    'PLAN_LIMIT',
    check.reason ??
      `Limite do plano atingido para ${check.metric} (${check.current}/${check.limit}).`,
    402,
    {
      accountId,
      resource: check.metric,
      current: check.current,
      limit: check.limit,
    },
  );
}

export async function enforceProvisioning(
  resellerId: string,
  actorId?: string | null,
): Promise<void> {
  const result = await requireResellerLicense(resellerId);
  if (result.ok) return;

  await recordBlockedAudit({
    accountId: null,
    actorId,
    action: 'provisioning.blocked',
    targetType: 'reseller',
    targetId: resellerId || null,
    details: { code: result.code },
  });

  throw new ProvisioningError(result.code);
}

export function isEnforcementError(err: unknown): err is EnforceableError {
  return err instanceof EnforcementError || err instanceof ProvisioningError;
}

export function enforcementErrorResponse(err: EnforceableError): NextResponse {
  return NextResponse.json(
    { error: err.message, code: err.code },
    { status: err.status },
  );
}
