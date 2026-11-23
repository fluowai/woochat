import { NextResponse } from 'next/server';

import { toErrorResponse } from '@/lib/auth/account';
import {
  checkRateLimit,
  rateLimitResponse,
  RATE_LIMITS,
} from '@/lib/rate-limit';
import { requireResellerSuperAdmin } from '@/lib/resellers/auth';
import { resellerAdminClient } from '@/lib/resellers/admin-client';
import { provisionResellerDomain } from '@/lib/tenancy/edge-provisioning';

export const runtime = 'nodejs';

const HOSTNAME_PATTERN =
  /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

function normalizeDomain(value: unknown): string {
  if (typeof value !== 'string') throw new Error('domain must be a string');
  const domain = value.trim().toLowerCase().replace(/\.$/, '');
  if (
    !HOSTNAME_PATTERN.test(domain) ||
    domain === 'localhost' ||
    domain.endsWith('.localhost')
  ) {
    throw new Error('domain must be a valid public hostname');
  }
  return domain;
}

export async function GET() {
  try {
    const ctx = await requireResellerSuperAdmin();
    const { data, error } = await resellerAdminClient()
      .from('tenant_hosts')
      .select('host, status, last_error, provisioned_at')
      .eq('reseller_id', ctx.resellerId)
      .eq('kind', 'reseller')
      .maybeSingle();
    if (error) throw error;
    return NextResponse.json({
      domain: data?.host ?? null,
      status: data?.status ?? null,
      error: data?.last_error ?? null,
      provisionedAt: data?.provisioned_at ?? null,
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function PUT(request: Request) {
  try {
    const ctx = await requireResellerSuperAdmin();
    const limit = checkRateLimit(
      `reseller:domain:${ctx.userId}`,
      RATE_LIMITS.adminAction
    );
    if (!limit.success) return rateLimitResponse(limit);
    const body = (await request.json().catch(() => null)) as {
      domain?: unknown;
    } | null;
    const domain = normalizeDomain(body?.domain);
    const admin = resellerAdminClient();
    const { data: conflict } = await admin
      .from('tenant_hosts')
      .select('reseller_id')
      .eq('host', domain)
      .maybeSingle();
    if (conflict && conflict.reseller_id !== ctx.resellerId) {
      return NextResponse.json(
        { error: 'Este domínio já está em uso.' },
        { status: 409 }
      );
    }
    const { error: deleteError } = await admin
      .from('tenant_hosts')
      .delete()
      .eq('reseller_id', ctx.resellerId)
      .eq('kind', 'reseller');
    if (deleteError) throw deleteError;
    const { data: hostRow, error } = await admin
      .from('tenant_hosts')
      .upsert({ host: domain, reseller_id: ctx.resellerId, kind: 'reseller', status: 'pending', last_error: null }, { onConflict: 'host' })
      .select('host')
      .single();
    if (error) throw error;
    if (!hostRow) throw new Error('Não foi possível registrar o domínio.');
    const edge = await provisionResellerDomain({ domain, resellerId: ctx.resellerId });
    const status = edge.status;
    const { error: statusError } = await admin
      .from('tenant_hosts')
      .update({ status, last_error: edge.message ?? null, provisioned_at: status === 'active' ? new Date().toISOString() : null, updated_at: new Date().toISOString() })
      .eq('host', hostRow.host);
    if (statusError) throw statusError;
    return NextResponse.json({ domain, status, message: edge.message ?? null });
  } catch (err) {
    if (err instanceof Error && err.message.startsWith('domain'))
      return NextResponse.json({ error: err.message }, { status: 400 });
    return toErrorResponse(err);
  }
}
