import { requireApiKey } from '@/lib/auth/api-context';
import { fail, ok, toApiErrorResponse } from '@/lib/api/v1/respond';
import { deleteTenantIntegration } from '@/lib/integrations/tenant-integrations';

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ providerType: string }> }
) {
  try {
    const ctx = await requireApiKey(request, 'integrations:manage');
    const { providerType } = await params;
    if (!/^[a-z][a-z0-9_]{1,40}$/.test(providerType)) {
      return fail('bad_request', 'Invalid provider type', 400);
    }
    await deleteTenantIntegration(ctx.accountId, providerType as never);
    return ok({ deleted: true, provider_type: providerType });
  } catch (err) {
    return toApiErrorResponse(err);
  }
}
