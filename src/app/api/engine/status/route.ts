import { NextResponse } from 'next/server';
import { getCurrentAccount, toErrorResponse } from '@/lib/auth/account';
import { WoodeskEngineClient, getEngineConfig } from '@/lib/engine/client';

export async function GET() {
  try {
    const { supabase, accountId } = await getCurrentAccount();
    const config = await getEngineConfig(supabase, accountId);

    const client = new WoodeskEngineClient({
      engineUrl: config?.engine_url,
      apiToken: config?.api_token,
      workspaceId: config?.workspace_id,
    });

    const health = await client.checkHealth();

    return NextResponse.json({
      configured: Boolean(config?.is_enabled),
      engineUrl: config?.engine_url || 'http://localhost:3123',
      ...health,
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}
