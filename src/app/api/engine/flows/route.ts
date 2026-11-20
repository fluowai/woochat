import { NextResponse } from 'next/server';
import { getCurrentAccount, requireRole, toErrorResponse } from '@/lib/auth/account';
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

    const flowsResult = await client.listFlows({ active: true });

    // Busca bindings locais configurados no WACRM
    const { data: bindings } = await supabase
      .from('woodesk_flow_bindings')
      .select('*')
      .eq('account_id', accountId)
      .order('created_at', { ascending: false });

    return NextResponse.json({
      flows: flowsResult.items,
      total: flowsResult.total,
      bindings: bindings ?? [],
    });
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

    const eventType = typeof body.event_type === 'string' ? body.event_type.trim() : 'whatsapp.inbound';
    const flowId = typeof body.flow_id === 'string' ? body.flow_id.trim() : '';
    const flowName = typeof body.flow_name === 'string' ? body.flow_name.trim() : null;
    const eventMatchValue = typeof body.event_match_value === 'string' ? body.event_match_value.trim() : null;
    const inboundWebhookToken = typeof body.inbound_webhook_token === 'string' ? body.inbound_webhook_token.trim() : null;

    if (!flowId) {
      return NextResponse.json({ error: 'flow_id é obrigatório.' }, { status: 400 });
    }

    const { data, error } = await supabase
      .from('woodesk_flow_bindings')
      .insert({
        account_id: accountId,
        event_type: eventType,
        event_match_value: eventMatchValue,
        flow_id: flowId,
        flow_name: flowName,
        inbound_webhook_token: inboundWebhookToken,
        is_active: true,
      })
      .select('*')
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ binding: data }, { status: 201 });
  } catch (err) {
    return toErrorResponse(err);
  }
}
