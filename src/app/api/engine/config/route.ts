import { NextResponse } from 'next/server';
import { getCurrentAccount, requireRole, toErrorResponse } from '@/lib/auth/account';
import { getEngineConfig, saveEngineConfig } from '@/lib/engine/client';

export async function GET() {
  try {
    const { supabase, accountId } = await getCurrentAccount();
    const config = await getEngineConfig(supabase, accountId);
    return NextResponse.json({ config });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function POST(request: Request) {
  try {
    const { accountId, supabase } = await requireRole('admin');
    const body = await request.json().catch(() => null);

    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Payload inválido.' }, { status: 400 });
    }

    const engineUrl = typeof body.engine_url === 'string' ? body.engine_url.trim() : 'http://localhost:3123';
    const apiToken = typeof body.api_token === 'string' ? body.api_token.trim() : null;
    const workspaceId = typeof body.workspace_id === 'string' ? body.workspace_id.trim() : null;
    const webhookSecret = typeof body.webhook_secret === 'string' ? body.webhook_secret.trim() : null;
    const isEnabled = typeof body.is_enabled === 'boolean' ? body.is_enabled : true;

    const saved = await saveEngineConfig(supabase, accountId, {
      engine_url: engineUrl,
      api_token: apiToken,
      workspace_id: workspaceId,
      webhook_secret: webhookSecret,
      is_enabled: isEnabled,
    });

    return NextResponse.json({ config: saved });
  } catch (err) {
    return toErrorResponse(err);
  }
}
