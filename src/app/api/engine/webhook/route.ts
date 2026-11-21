import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import {
  processEngineWebhookEvent,
  verifyEngineSignature,
} from '@/lib/engine/webhook-receiver';
import type { EngineInboundWebhookEvent } from '@/lib/engine/types';

export async function POST(request: Request) {
  try {
    const rawBody = await request.text();
    const signature = request.headers.get('x-engine-signature') || request.headers.get('x-hub-signature-256');
    const accountHeader = request.headers.get('x-account-id');

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
    if (!supabaseUrl || !serviceRoleKey) {
      return NextResponse.json({ error: 'Servidor não configurado para processar webhooks.' }, { status: 500 });
    }

    const supabase = createClient(supabaseUrl, serviceRoleKey);

    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(rawBody);
    } catch {
      return NextResponse.json({ error: 'JSON inválido' }, { status: 400 });
    }

    // Identifica a conta
    const accountId = (accountHeader || parsed.account_id || parsed.accountId) as string;
    if (!accountId) {
      return NextResponse.json({ error: 'x-account-id ou account_id é obrigatório.' }, { status: 400 });
    }

    // Busca o segredo cadastrado para validar assinatura (se configurado)
    const { data: config } = await supabase
      .from('woodesk_engine_configs')
      .select('webhook_secret')
      .eq('account_id', accountId)
      .maybeSingle();

    if (config?.webhook_secret && signature) {
      const isValid = verifyEngineSignature(rawBody, signature, config.webhook_secret);
      if (!isValid) {
        return NextResponse.json({ error: 'Assinatura inválida.' }, { status: 401 });
      }
    }

    const eventPayload: EngineInboundWebhookEvent = {
      event: (parsed.event || 'flow.completed') as EngineInboundWebhookEvent['event'],
      flowId: parsed.flow_id as string | undefined,
      executionId: parsed.execution_id as string | undefined,
      contactPhone: (parsed.phone || parsed.contact_phone) as string | undefined,
      messageContent: (parsed.message || parsed.message_content) as string | undefined,
      tags: Array.isArray(parsed.tags) ? parsed.tags.map(String) : undefined,
      metadata: typeof parsed.metadata === 'object'
        ? (parsed.metadata as EngineInboundWebhookEvent['metadata'])
        : undefined,
    };

    const result = await processEngineWebhookEvent(supabase, accountId, eventPayload);

    return NextResponse.json({ result });
  } catch (err) {
    console.error('[API Webhook Engine] Erro:', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Erro interno ao processar webhook' },
      { status: 500 }
    );
  }
}
