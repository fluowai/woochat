import { NextResponse } from 'next/server';
import { getCurrentAccount, toErrorResponse } from '@/lib/auth/account';
import { getTenantIntegrationCredentials } from '@/lib/integrations/tenant-integrations';
import { getOrEnrichCompany, cleanCnpj } from '@/lib/prospecting/cnpj-service';
import { ProspectingError } from '@/lib/prospecting/errors';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ cnpj: string }> }
) {
  try {
    const ctx = await getCurrentAccount();
    const { cnpj } = await params;
    const clean = cleanCnpj(cnpj);

    if (clean.length !== 14) {
      return NextResponse.json({ error: 'CNPJ inválido (deve conter 14 dígitos).' }, { status: 400 });
    }

    const { searchParams } = new URL(request.url);
    const forceRefresh = searchParams.get('refresh') === 'true';
    const queryProvider = searchParams.get('provider') || undefined;

    const integration = await getTenantIntegrationCredentials(ctx.accountId, 'cnpj_provider').catch(() => null);
    const cfg = (integration?.config || {}) as Record<string, unknown>;
    const creds = (integration?.credentials || {}) as Record<string, unknown>;

    const company = await getOrEnrichCompany(ctx.accountId, clean, {
      forceRefresh,
      provider: queryProvider || (cfg.provider ? String(cfg.provider) : 'auto'),
      apiKey: creds.apiKey ? String(creds.apiKey).trim() : undefined,
      baseUrl: cfg.baseUrl ? String(cfg.baseUrl).trim() : undefined,
    });

    return NextResponse.json({ company: { ...company, providerUsed: 'WooChat Leads' } });
  } catch (err) {
    if (err instanceof ProspectingError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return toErrorResponse(err);
  }
}
