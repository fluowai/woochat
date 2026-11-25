import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/ai/admin-client';
import { loadAiConfig } from '@/lib/ai/config';
import { generateReply } from '@/lib/ai/generate';
import { buildSystemPrompt } from '@/lib/ai/defaults';
import { retrieveKnowledge } from '@/lib/ai/knowledge';
import { buildConversationContext } from '@/lib/ai/context';
import { logAiUsage } from '@/lib/ai/usage';
import { constantTimeEqual } from '@/lib/security/constant-time';
import { checkRateLimit, rateLimitResponse, RATE_LIMITS } from '@/lib/rate-limit';

/**
 * POST /api/webchat/message
 *
 * Endpoint omnichannel público para widget de Webchat em websites e landing pages.
 * Permite que visitantes conversem em tempo real com os agentes de IA autônomos
 * com simulação humana ("digitando..."), base de conhecimento RAG e criação de contatos.
 */
export async function POST(request: Request) {
  try {
    const expectedKey = process.env.WEBCHAT_API_KEY;
    if (!expectedKey && process.env.NODE_ENV === 'production') {
      return NextResponse.json({ error: 'Webchat não configurado.' }, { status: 503 });
    }

    const suppliedKey = request.headers.get('x-webchat-key');
    if (expectedKey && !constantTimeEqual(suppliedKey, expectedKey)) {
      return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const accountId = String(body?.accountId || '').trim();
    const visitorId = String(body?.visitorId || '').trim();
    const visitorName = String(body?.visitorName || 'Visitante Web').trim();
    const visitorEmail = body?.visitorEmail ? String(body.visitorEmail).trim() : null;
    const messageText = String(body?.message || '').trim();
    const agentId = body?.agentId ? String(body.agentId).trim() : null;
    let conversationId = body?.conversationId ? String(body.conversationId).trim() : null;

    if (!accountId || !messageText) {
      return NextResponse.json(
        { error: 'accountId e message são obrigatórios' },
        { status: 400 },
      );
    }

    const limit = checkRateLimit(`webchat:${accountId}:${visitorId || 'anonymous'}`, RATE_LIMITS.webchat);
    if (!limit.success) return rateLimitResponse(limit);

    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(accountId)) {
      return NextResponse.json({ error: 'accountId inválido' }, { status: 400 });
    }

    const db = supabaseAdmin();

    // 1. Localiza ou cria o contato do visitante
    let contactId: string | null = null;
    const visitorKey = visitorEmail || `webchat:${visitorId || crypto.randomUUID()}`;

    const { data: existingContact } = await db
      .from('contacts')
      .select('id, name, email')
      .eq('account_id', accountId)
      .eq(visitorEmail ? 'email' : 'business_scoped_user_id', visitorKey)
      .maybeSingle();

    if (existingContact) {
      contactId = existingContact.id;
    } else {
      const { data: newContact, error: contactErr } = await db
        .from('contacts')
        .insert({
          account_id: accountId,
          name: visitorName,
          email: visitorEmail,
          business_scoped_user_id: visitorKey,
          custom_fields: { source: 'webchat', visitor_id: visitorId },
        })
        .select('id')
        .single();

      if (contactErr || !newContact) {
        throw new Error('Falha ao registrar visitante do webchat');
      }
      contactId = newContact.id;
    }

    // 2. Localiza ou cria a conversa com channel_type = 'webchat'
    if (conversationId) {
      const { data: existingConv } = await db
        .from('conversations')
        .select('id, account_id, contact_id')
        .eq('id', conversationId)
        .eq('account_id', accountId)
        .maybeSingle();

      if (!existingConv) {
        conversationId = null;
      }
    }

    if (!conversationId) {
      const { data: newConv, error: convErr } = await db
        .from('conversations')
        .insert({
          account_id: accountId,
          contact_id: contactId,
          user_id: '00000000-0000-0000-0000-000000000000', // marcador de sistema/bot
          status: 'open',
          channel_type: 'webchat',
          last_message_text: messageText,
          last_message_at: new Date().toISOString(),
        })
        .select('id')
        .single();

      if (convErr || !newConv) {
        throw new Error('Falha ao iniciar conversa de webchat');
      }
      conversationId = newConv.id;
    }

    if (!conversationId || !contactId) {
      throw new Error('Falha ao identificar contexto do visitante no webchat');
    }

    // 3. Registra a mensagem inbound do visitante
    await db.from('messages').insert({
      account_id: accountId,
      conversation_id: conversationId,
      sender_type: 'contact',
      direction: 'inbound',
      content_type: 'text',
      content: messageText,
    });

    // 4. Carrega a configuração de IA e resolve o agente autônomo
    const config = await loadAiConfig(db, accountId);
    if (!config || !config.isActive) {
      return NextResponse.json({
        conversationId,
        reply: 'Olá! No momento nosso atendimento automatizado está offline. Por favor, deixe seu contato.',
        typingDelayMs: 0,
      });
    }

    // Resolução do agente (específico por agentId, omnichannel 'webchat' ou fallback global)
    let agentQuery = db.from('ai_agent_presets').select('*').eq('account_id', accountId).eq('is_active', true);
    if (agentId) {
      agentQuery = agentQuery.eq('id', agentId);
    } else {
      agentQuery = agentQuery.contains('supported_channels', ['webchat']);
    }

    let { data: matchedAgent } = await agentQuery.limit(1).maybeSingle();

    if (!matchedAgent) {
      const { data: fallbackAgent } = await db
        .from('ai_agent_presets')
        .select('*')
        .eq('account_id', accountId)
        .eq('is_active', true)
        .order('is_favorite', { ascending: false })
        .limit(1)
        .maybeSingle();
      matchedAgent = fallbackAgent;
    }

    // 5. Contexto e Base de Conhecimento RAG
    const messages = await buildConversationContext(db, conversationId);
    const knowledge = await retrieveKnowledge(db, accountId, config, messageText);

    const sdrContext = matchedAgent
      ? {
          agentName: matchedAgent.name,
          companyPitch: matchedAgent.company_pitch || undefined,
          objections: matchedAgent.objection_playbook || [],
          bookingUrl: matchedAgent.handoff_rules?.booking_url,
          minBantScore: matchedAgent.handoff_rules?.min_bant_score,
        }
      : undefined;

    const systemPrompt = buildSystemPrompt({
      userPrompt: matchedAgent?.system_prompt || config.systemPrompt,
      mode: 'auto_reply',
      knowledge,
      sdrContext,
    });

    const { text, usage } = await generateReply({
      config,
      systemPrompt,
      messages,
      toolContext: {
        accountId,
        conversationId,
        contactId,
        userId: '00000000-0000-0000-0000-000000000000',
      },
    });

    void logAiUsage(db, {
      accountId,
      conversationId,
      mode: 'auto_reply',
      provider: config.provider,
      model: config.model,
      usage,
    });

    const replyText = text || 'Desculpe, não consegui processar a resposta no momento.';

    // 6. Salva a resposta outbound do agente no histórico
    await db.from('messages').insert({
      account_id: accountId,
      conversation_id: conversationId,
      sender_type: 'ai',
      direction: 'outbound',
      content_type: 'text',
      content: replyText,
    });

    // Atualiza a conversa
    await db
      .from('conversations')
      .update({
        last_message_text: replyText,
        last_message_at: new Date().toISOString(),
      })
      .eq('id', conversationId);

    // 7. Cálculo do delay de presença humana ("digitando...")
    const humanDelayEnabled = matchedAgent?.human_delay_enabled !== false;
    const charsPerSec = Math.max(25, Math.min(60, ((matchedAgent?.typing_speed_wpm || 45) * 0.8)));
    const typingDelayMs = humanDelayEnabled
      ? Math.max(1200, Math.min(4500, Math.round((replyText.length / charsPerSec) * 1000)))
      : 0;

    return NextResponse.json({
      conversationId,
      reply: replyText,
      agent: {
        id: matchedAgent?.id || null,
        name: matchedAgent?.name || 'Assistente Virtual',
        avatarEmoji: matchedAgent?.avatar_emoji || '🤖',
        niche: matchedAgent?.niche || 'Atendimento',
      },
      typingDelayMs,
    });
  } catch (err) {
    console.error('[webchat/message] Error:', err);
    return NextResponse.json({ error: 'Erro ao processar mensagem do webchat' }, { status: 500 });
  }
}
