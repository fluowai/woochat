import { requireApiKey } from '@/lib/auth/api-context';
import { ok, fail, toApiErrorResponse } from '@/lib/api/v1/respond';
import {
  listTenantIntegrations,
  saveTenantIntegration,
  type IntegrationProviderType,
} from '@/lib/integrations/tenant-integrations';

const ALLOWED_TYPES = new Set<IntegrationProviderType>([
  'google_places', 'cnpj_provider', 'ai_provider', 'smtp', 'imap',
  'calendar', 'webhook', 'payment_provider', 'external_agent', 'custom_api',
]);

/** List integrations with credentials permanently masked. */
export async function GET(request: Request) {
  try {
    const ctx = await requireApiKey(request, 'integrations:manage');
    return ok({ integrations: await listTenantIntegrations(ctx.accountId) });
  } catch (err) {
    return toApiErrorResponse(err);
  }
}

/** Create or replace an account integration. Secrets are encrypted server-side. */
export async function POST(request: Request) {
  try {
    const ctx = await requireApiKey(request, 'integrations:manage');
    const body = await request.json().catch(() => null) as Record<string, unknown> | null;
    const providerType = body?.provider_type;
    const providerName = typeof body?.provider_name === 'string' ? body.provider_name.trim() : '';
    const credentials = body?.credentials;
    const config = body?.config;

    if (!ALLOWED_TYPES.has(providerType as IntegrationProviderType) || !providerName) {
      return fail('bad_request', "'provider_type' and 'provider_name' are required", 400);
    }
    if (!credentials || typeof credentials !== 'object' || Array.isArray(credentials)) {
      return fail('bad_request', "'credentials' must be a JSON object", 400);
    }
    if (config !== undefined && (!config || typeof config !== 'object' || Array.isArray(config))) {
      return fail('bad_request', "'config' must be a JSON object", 400);
    }

    const integration = await saveTenantIntegration({
      accountId: ctx.accountId,
      providerType: providerType as IntegrationProviderType,
      providerName: providerName.slice(0, 120),
      credentials: credentials as Record<string, unknown>,
      config: (config as Record<string, unknown> | undefined) || {},
    });
    return ok({ integration }, 201);
  } catch (err) {
    return toApiErrorResponse(err);
  }
}
