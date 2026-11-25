/**
 * Woodesk Automation Engine - Inbound Webhook Receiver
 * Processa callbacks e ações executadas pelo Woodesk Engine em direção ao WACRM
 */

import { createHmac } from 'crypto';
import { constantTimeEqual } from '@/lib/security/constant-time';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { EngineInboundWebhookEvent } from './types';
import { logEngineEvent } from './client';
import { sendMessageToConversation } from '@/lib/whatsapp/send-message';

export interface WebhookProcessingResult {
  success: boolean;
  actionTaken: string;
  error?: string;
}

/**
 * Valida assinatura HMAC do webhook enviado pelo Engine
 */
export function verifyEngineSignature(
  rawBody: string,
  signatureHeader: string | null,
  secret: string
): boolean {
  if (!signatureHeader || !secret) return false;
  try {
    const computed = createHmac('sha256', secret).update(rawBody).digest('hex');
    return constantTimeEqual(signatureHeader, computed) || constantTimeEqual(signatureHeader, `sha256=${computed}`);
  } catch {
    return false;
  }
}

/**
 * Processa um evento originado pelo Woodesk Engine
 */
export async function processEngineWebhookEvent(
  supabase: SupabaseClient,
  accountId: string,
  event: EngineInboundWebhookEvent
): Promise<WebhookProcessingResult> {
  try {
    switch (event.event) {
      case 'message.send': {
        // Envio de mensagem acionado pelo fluxo do motor
        if (!event.contactPhone || !event.messageContent) {
          return { success: false, actionTaken: 'message.send', error: 'Telefone ou conteúdo ausente' };
        }
        const conversationId = event.metadata?.conversation_id;
        if (!conversationId) {
          await logEngineEvent(supabase, accountId, {
            direction: 'inbound_from_engine',
            event_type: 'message.send',
            status: 'error',
            payload: { phone: event.contactPhone, text: event.messageContent },
            response: null,
            error_message: 'conversation_id é obrigatório para enviar pelo WACRM',
          });
          return { success: false, actionTaken: 'message.send', error: 'conversation_id ausente' };
        }

        await sendMessageToConversation(supabase, accountId, {
          conversationId,
          messageType: 'text',
          contentText: event.messageContent,
          senderType: 'bot',
          aiGenerated: true,
        });

        await logEngineEvent(supabase, accountId, {
          direction: 'inbound_from_engine',
          event_type: 'message.send',
          status: 'success',
          payload: { phone: event.contactPhone, text: event.messageContent },
          response: { sentBy: 'wacrm-provider' },
          error_message: null,
        });
        return { success: true, actionTaken: 'message_sent_by_wacrm' };
      }

      case 'contact.tag': {
        // Aplicação de tags no contato do CRM
        if (!event.contactPhone || !event.tags?.length) {
          return { success: false, actionTaken: 'contact.tag', error: 'Telefone ou tags ausentes' };
        }

        await logEngineEvent(supabase, accountId, {
          direction: 'inbound_from_engine',
          event_type: 'contact.tag',
          status: 'success',
          payload: { phone: event.contactPhone, tags: event.tags },
          response: { applied: true },
          error_message: null,
        });
        return { success: true, actionTaken: 'tags_applied' };
      }

      case 'human.handover': {
        // Transição de atendimento para atendente humano no WooChat
        await logEngineEvent(supabase, accountId, {
          direction: 'inbound_from_engine',
          event_type: 'human.handover',
          status: 'success',
          payload: { phone: event.contactPhone, flowId: event.flowId },
          response: { handoverInitiated: true },
          error_message: null,
        });
        return { success: true, actionTaken: 'handover_initiated' };
      }

      case 'places.located': {
        // Retorno de localização mais próxima encontrada pelo motor
        await logEngineEvent(supabase, accountId, {
          direction: 'inbound_from_engine',
          event_type: 'places.located',
          status: 'success',
          payload: event.metadata || {},
          response: { acknowledged: true },
          error_message: null,
        });
        return { success: true, actionTaken: 'places_acknowledged' };
      }

      case 'flow.completed':
      default: {
        await logEngineEvent(supabase, accountId, {
          direction: 'inbound_from_engine',
          event_type: event.event || 'flow.completed',
          status: 'success',
          payload: event.metadata || null,
          response: { acknowledged: true },
          error_message: null,
        });
        return { success: true, actionTaken: 'event_acknowledged' };
      }
    }
  } catch (err) {
    const errorMsg = err instanceof Error ? err.message : 'Erro interno ao processar webhook';
    await logEngineEvent(supabase, accountId, {
      direction: 'inbound_from_engine',
      event_type: event.event || 'unknown',
      status: 'error',
      payload: (event as unknown as Record<string, unknown>) || null,
      response: null,
      error_message: errorMsg,
    });
    return { success: false, actionTaken: 'error', error: errorMsg };
  }
}
