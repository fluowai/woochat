import { NextResponse } from 'next/server';
import { requireRole, toErrorResponse } from '@/lib/auth/account';
import {
  deleteTenantIntegration,
  type IntegrationProviderType,
} from '@/lib/integrations/tenant-integrations';

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireRole('admin');
    const { id } = await params;

    if (!id) {
      return NextResponse.json({ error: 'ID do provedor obrigatório.' }, { status: 400 });
    }

    await deleteTenantIntegration(ctx.accountId, id as IntegrationProviderType);
    return NextResponse.json({ success: true });
  } catch (err) {
    return toErrorResponse(err);
  }
}
