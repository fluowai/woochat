import type { SupabaseClient } from '@supabase/supabase-js';
import { WoodeskEngineClient, getEngineConfig, logEngineEvent } from './client';

export interface EngineInboundMessage {
  contactId: string;
  contactPhone: string;
  contactName?: string | null;
  messageText: string;
  conversationId?: string | null;
  channelId?: string | null;
  messageId?: string | null;
  metadata?: Record<string, unknown>;
}

/**
 * Forwards an inbound WhatsApp message only when the account has an active
 * Engine binding. Native WACRM flows remain the default when no binding exists.
 */
export async function dispatchInboundToEngine(
  supabase: SupabaseClient,
  accountId: string,
  input: EngineInboundMessage
): Promise<{ dispatched: number; skipped: boolean }> {
  const config = await getEngineConfig(supabase, accountId);
  if (!config?.is_enabled) return { dispatched: 0, skipped: true };

  const { data: bindings, error } = await supabase
    .from('woodesk_flow_bindings')
    .select('id, flow_id, inbound_webhook_token, event_match_value')
    .eq('account_id', accountId)
    .eq('event_type', 'whatsapp.inbound')
    .eq('is_active', true);

  if (error || !bindings?.length) return { dispatched: 0, skipped: true };

  const client = new WoodeskEngineClient({
    engineUrl: config.engine_url,
    apiToken: config.api_token,
    workspaceId: config.workspace_id,
  });

  let dispatched = 0;
  for (const binding of bindings) {
    if (!binding.inbound_webhook_token) continue;
    if (binding.event_match_value && !input.messageText.toLowerCase().includes(binding.event_match_value.toLowerCase())) {
      continue;
    }

    const result = await client.triggerWebhook(binding.inbound_webhook_token, {
      contactId: input.contactId,
      contactName: input.contactName || undefined,
      contactPhone: input.contactPhone,
      messageText: input.messageText,
      variables: {
        account_id: accountId,
        contact_id: input.contactId,
        conversation_id: input.conversationId || null,
        channel_id: input.channelId || null,
        message_id: input.messageId || null,
        ...(input.metadata || {}),
      },
    });

    await logEngineEvent(supabase, accountId, {
      direction: 'outbound_to_engine',
      event_type: 'whatsapp.inbound',
      status: result.accepted ? 'success' : 'error',
      payload: {
        binding_id: binding.id,
        flow_id: binding.flow_id,
        contact_id: input.contactId,
        conversation_id: input.conversationId || null,
      },
      response: {
        accepted: result.accepted,
        message: result.message,
        flowId: result.flowId,
        executionId: result.executionId,
      },
      error_message: result.accepted ? null : result.message || 'Engine rejeitou o disparo',
    });

    if (result.accepted) dispatched += 1;
  }

  return { dispatched, skipped: false };
}
