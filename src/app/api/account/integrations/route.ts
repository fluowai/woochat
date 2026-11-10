import { NextResponse } from 'next/server';
import { requireRole, getCurrentAccount, toErrorResponse } from '@/lib/auth/account';
import {
  listTenantIntegrations,
  saveTenantIntegration,
  type IntegrationProviderType,
} from '@/lib/integrations/tenant-integrations';

export async function GET() {
  try {
    const ctx = await getCurrentAccount();
    const integrations = await listTenantIntegrations(ctx.accountId);
    return NextResponse.json({ integrations });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireRole('admin');
    const body = await request.json().catch(() => null);

    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Payload inválido.' }, { status: 400 });
    }

    const { providerType, providerName, credentials, config } = body as {
      providerType: IntegrationProviderType;
      providerName: string;
      credentials: Record<string, unknown>;
      config?: Record<string, unknown>;
    };

    if (!providerType || !providerName || !credentials || typeof credentials !== 'object') {
      return NextResponse.json(
        { error: 'Campos obrigatórios ausentes (providerType, providerName, credentials).' },
        { status: 400 }
      );
    }

    const saved = await saveTenantIntegration({
      accountId: ctx.accountId,
      providerType,
      providerName,
      credentials,
      config: config || {},
    });

    return NextResponse.json({ success: true, integration: saved });
  } catch (err) {
    return toErrorResponse(err);
  }
}
