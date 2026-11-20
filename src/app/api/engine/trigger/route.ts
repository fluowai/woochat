import { NextResponse } from 'next/server';
import { getCurrentAccount, toErrorResponse } from '@/lib/auth/account';
import { WoodeskEngineClient, getEngineConfig, logEngineEvent } from '@/lib/engine/client';

export async function POST(request: Request) {
  try {
    const { supabase, accountId } = await getCurrentAccount();
    const body = await request.json().catch(() => null);

    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Payload inválido.' }, { status: 400 });
    }

    const config = await getEngineConfig(supabase, accountId);
    if (!config?.is_enabled) {
      return NextResponse.json({ error: 'Woodesk Engine está desativado para esta conta.' }, { status: 403 });
    }

    const client = new WoodeskEngineClient({
      engineUrl: config.engine_url,
      apiToken: config.api_token,
      workspaceId: config.workspace_id,
    });

    const token = typeof body.webhook_token === 'string' ? body.webhook_token.trim() : null;
    const phone = typeof body.phone === 'string' ? body.phone.trim() : undefined;
    const message = typeof body.message === 'string' ? body.message : undefined;
    const contactName = typeof body.contact_name === 'string' ? body.contact_name : undefined;
    const variables = body.variables && typeof body.variables === 'object' ? body.variables : {};

    if (!token) {
      return NextResponse.json({ error: 'webhook_token é obrigatório para disparo.' }, { status: 400 });
    }

    const result = await client.triggerWebhook(token, {
      contactPhone: phone,
      contactName,
      messageText: message,
      variables,
    });

    // Registra log do disparo
    await logEngineEvent(supabase, accountId, {
      direction: 'outbound_to_engine',
      event_type: 'trigger.manual',
      status: result.accepted ? 'success' : 'error',
      payload: { token, phone, message, variables },
      response: { ...result },
      error_message: result.accepted ? null : result.message || 'Falha ao aceitar disparo',
    });

    return NextResponse.json({ result });
  } catch (err) {
    return toErrorResponse(err);
  }
}
