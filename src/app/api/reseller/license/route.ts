import { NextResponse } from 'next/server';

import { toErrorResponse } from '@/lib/auth/account';
import {
  computeStackLicenseStatus,
  type LicenseDisplayStatus,
} from '@/lib/licensing/license-status';
import { requireResellerSuperAdmin } from '@/lib/resellers/auth';
import { resellerAdminClient } from '@/lib/resellers/admin-client';

export const runtime = 'nodejs';

const LICENSE_COLUMNS =
  'jti, installation_id, mode, valid_until, grace_period_days, status, issued_at';

const STACK_COLUMNS =
  'installation_id, mode, app_version, host, last_seen, status';

interface LicenseRow {
  jti: string;
  installation_id: string;
  mode: string;
  valid_until: string;
  grace_period_days: number;
  status: string;
  issued_at: string;
}

interface StackRow {
  installation_id: string;
  mode: string;
  app_version: string | null;
  host: string | null;
  last_seen: string;
  status: string;
}

interface LicenseView extends LicenseRow {
  status_calculated: LicenseDisplayStatus;
}

const USABLE: LicenseDisplayStatus[] = ['active', 'grace'];

function pickLicense(rows: LicenseRow[], now: Date): LicenseView | null {
  const views = rows.map((row) => ({
    ...row,
    status_calculated: computeStackLicenseStatus(row, now),
  }));
  return (
    views.find((view) => USABLE.includes(view.status_calculated)) ??
    views[0] ??
    null
  );
}

export async function GET() {
  try {
    const ctx = await requireResellerSuperAdmin();
    const admin = resellerAdminClient();

    const [licensesRes, stacksRes] = await Promise.all([
      admin
        .from('stack_licenses')
        .select(LICENSE_COLUMNS)
        .eq('reseller_id', ctx.resellerId)
        .order('issued_at', { ascending: false }),
      admin
        .from('stacks')
        .select(STACK_COLUMNS)
        .eq('reseller_id', ctx.resellerId)
        .order('last_seen', { ascending: false }),
    ]);

    if (licensesRes.error) {
      console.error('[reseller/license] licenses error:', licensesRes.error);
      return NextResponse.json(
        { error: 'Falha ao carregar a licença.' },
        { status: 500 },
      );
    }
    if (stacksRes.error) {
      console.error('[reseller/license] stacks error:', stacksRes.error);
      return NextResponse.json(
        { error: 'Falha ao carregar as stacks.' },
        { status: 500 },
      );
    }

    const now = new Date();
    const licenses = (licensesRes.data ?? []) as LicenseRow[];
    const stacks = (stacksRes.data ?? []) as StackRow[];

    return NextResponse.json({
      license: pickLicense(licenses, now),
      stacks,
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}
