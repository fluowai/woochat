import { NextResponse } from 'next/server';
import { requireRole, toErrorResponse } from '@/lib/auth/account';
import {
  testIntegrationConnection,
  updateIntegrationTestStatus,
  getTenantIntegrationCredentials,
  type IntegrationProviderType,
} from '@/lib/integrations/tenant-integrations';

export async function POST(request: Request) {
  try {
    const ctx = await requireRole('admin');
    const body = await request.json().catch(() => null);

    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Payload inválido.' }, { status: 400 });
    }

    const { providerType, credentials, config } = body as {
      providerType: IntegrationProviderType;
      credentials?: Record<string, unknown>;
      config?: Record<string, unknown>;
    };

    if (!providerType) {
      return NextResponse.json({ error: 'providerType obrigatório.' }, { status: 400 });
    }

    let testCreds = credentials;
    let testConfig = config;

    // If credentials are not supplied in the request (e.g. testing an already-saved masked integration),
    // load the decrypted credentials from the database for this tenant.
    if (!testCreds || Object.keys(testCreds).length === 0) {
      const existing = await getTenantIntegrationCredentials(ctx.accountId, providerType);
      if (!existing) {
        return NextResponse.json(
          { ok: false, message: 'Nenhuma credencial configurada para testar.' },
          { status: 400 }
        );
      }
      testCreds = existing.credentials;
      testConfig = testConfig || existing.config;
    }

    const result = await testIntegrationConnection(providerType, testCreds, testConfig || {});

    // Save test result in database
    await updateIntegrationTestStatus(ctx.accountId, providerType, result);

    return NextResponse.json(result);
  } catch (err) {
    return toErrorResponse(err);
  }
}
