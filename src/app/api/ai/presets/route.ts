import { NextResponse } from 'next/server';
import { requireRole, toErrorResponse } from '@/lib/auth/account';
import { AGENT_TEMPLATES } from '@/lib/ai/agent-templates';

/**
 * GET /api/ai/presets
 *
 * Lista os modelos pré-configurados do sistema (24+ templates),
 * presets personalizados salvos pela conta com os canais do WhatsApp vinculados,
 * e a lista de canais/instâncias do WhatsApp disponíveis.
 */
export async function GET() {
  try {
    const { supabase, accountId } = await requireRole('agent');

    const [presetsRes, channelsRes] = await Promise.all([
      supabase
        .from('ai_agent_presets')
        .select('*, whatsapp_channel:whatsapp_channels(id, name, phone_number_id, provider, connection_state)')
        .eq('account_id', accountId)
        .order('is_favorite', { ascending: false })
        .order('updated_at', { ascending: false }),
      supabase
        .from('whatsapp_channels')
        .select('id, name, phone_number_id, provider, connection_state, ai_agent_id')
        .eq('account_id', accountId)
        .order('created_at', { ascending: true }),
    ]);

    if (presetsRes.error) {
      console.warn('[presets/route] Error fetching saved presets:', presetsRes.error);
    }
    if (channelsRes.error) {
      console.warn('[presets/route] Error fetching channels:', channelsRes.error);
    }

    return NextResponse.json({
      builtIn: AGENT_TEMPLATES,
      saved: presetsRes.data || [],
      channels: channelsRes.data || [],
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}

/**
 * POST /api/ai/presets
 *
 * Salva um novo agente na biblioteca de presets da conta e opcionalmente
 * vincula a uma instância específica do WhatsApp (whatsapp_channels).
 */
export async function POST(request: Request) {
  try {
    const { supabase, accountId } = await requireRole('admin');

    const body = await request.json().catch(() => ({}));
    const name = String(body?.name || '').trim();
    const niche = String(body?.niche || '').trim();
    const category = body?.category || 'custom';
    const description = body?.description || '';
    const avatarEmoji = body?.avatar_emoji || '🤖';
    const systemPrompt = String(body?.system_prompt || '').trim();
    const companyPitch = body?.company_pitch || '';
    const objectionPlaybook = Array.isArray(body?.objection_playbook) ? body.objection_playbook : [];
    const sampleMessages = Array.isArray(body?.sample_messages) ? body.sample_messages : [];
    const bookingUrl = body?.booking_url || '';
    const rawChannelId = body?.whatsapp_channel_id;
    const whatsappChannelId =
      rawChannelId && rawChannelId !== 'all' ? String(rawChannelId).trim() : null;
    const isActive = body?.is_active !== undefined ? Boolean(body?.is_active) : true;
    const voiceEnabled = Boolean(body?.voice_enabled);
    const voiceProfileId = typeof body?.voice_profile_id === 'string' ? body.voice_profile_id.trim() : null;
    const voiceReplyMode = ['text', 'voice', 'text_and_voice'].includes(body?.voice_reply_mode)
      ? body.voice_reply_mode
      : (voiceEnabled ? 'voice' : 'text');
    const voiceSpeed = typeof body?.voice_speed === 'number' ? body.voice_speed : null;

    if (!name || !systemPrompt) {
      return NextResponse.json(
        { error: 'Nome do agente e Prompt do Sistema são obrigatórios.' },
        { status: 400 },
      );
    }

    const { data: preset, error } = await supabase
      .from('ai_agent_presets')
      .insert({
        account_id: accountId,
        name,
        niche: niche || name,
        category: ['local_business', 'infoproduct', 'custom'].includes(category) ? category : 'custom',
        description,
        avatar_emoji: avatarEmoji,
        system_prompt: systemPrompt,
        company_pitch: companyPitch,
        objection_playbook: objectionPlaybook,
        handoff_rules: {
          min_bant_score: 70,
          auto_offer_meeting: true,
          booking_url: bookingUrl,
        },
        sample_messages: sampleMessages,
        is_favorite: Boolean(body?.is_favorite),
        whatsapp_channel_id: whatsappChannelId,
        is_active: isActive,
        voice_enabled: voiceEnabled,
        voice_profile_id: voiceProfileId,
        voice_reply_mode: voiceReplyMode,
        voice_speed: voiceSpeed,
      })
      .select('*, whatsapp_channel:whatsapp_channels(id, name, phone_number_id, provider, connection_state)')
      .single();

    if (error) throw error;

    // Se vinculado a uma instância específica, atualiza a instância para apontar para este agente
    if (whatsappChannelId && preset?.id) {
      await supabase
        .from('whatsapp_channels')
        .update({ ai_agent_id: preset.id, updated_at: new Date().toISOString() })
        .eq('id', whatsappChannelId)
        .eq('account_id', accountId);
    }

    return NextResponse.json({ preset });
  } catch (err) {
    return toErrorResponse(err);
  }
}
