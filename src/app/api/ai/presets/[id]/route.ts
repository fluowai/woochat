import { NextResponse } from 'next/server';
import { requireRole, toErrorResponse } from '@/lib/auth/account';

type RouteContext = { params: Promise<{ id: string }> };

/**
 * PATCH /api/ai/presets/[id]
 *
 * Atualiza um agente existente (nome, instância vinculada, status ativo, prompt, etc).
 */
export async function PATCH(request: Request, { params }: RouteContext) {
  try {
    const { supabase, accountId } = await requireRole('admin');
    const { id } = await params;

    if (!id) {
      return NextResponse.json({ error: 'ID do preset é obrigatório' }, { status: 400 });
    }

    const body = await request.json().catch(() => ({}));
    const updates: Record<string, any> = {
      updated_at: new Date().toISOString(),
    };

    if (typeof body.name === 'string' && body.name.trim()) {
      updates.name = body.name.trim();
    }
    if (typeof body.niche === 'string') {
      updates.niche = body.niche.trim();
    }
    if (typeof body.description === 'string') {
      updates.description = body.description;
    }
    if (typeof body.avatar_emoji === 'string') {
      updates.avatar_emoji = body.avatar_emoji;
    }
    if (typeof body.system_prompt === 'string' && body.system_prompt.trim()) {
      updates.system_prompt = body.system_prompt.trim();
    }
    if (body.company_pitch !== undefined) {
      updates.company_pitch = body.company_pitch;
    }
    if (Array.isArray(body.objection_playbook)) {
      updates.objection_playbook = body.objection_playbook;
    }
    if (typeof body.is_active === 'boolean') {
      updates.is_active = body.is_active;
    }
    if (typeof body.is_favorite === 'boolean') {
      updates.is_favorite = body.is_favorite;
    }

    // Gerenciamento de instância vinculada
    let nextChannelId: string | null | undefined = undefined;
    if ('whatsapp_channel_id' in body) {
      const raw = body.whatsapp_channel_id;
      nextChannelId = raw && raw !== 'all' ? String(raw).trim() : null;
      updates.whatsapp_channel_id = nextChannelId;
    }
    for (const key of ['voice_enabled', 'voice_profile_id', 'voice_reply_mode', 'voice_speed'] as const) {
      if (key in body) updates[key] = body[key];
    }

    // Booking URL inside handoff_rules
    if (body.booking_url !== undefined) {
      const { data: existingPreset } = await supabase
        .from('ai_agent_presets')
        .select('handoff_rules')
        .eq('id', id)
        .eq('account_id', accountId)
        .maybeSingle();

      const existingRules = (existingPreset?.handoff_rules as Record<string, any>) || {};
      updates.handoff_rules = {
        ...existingRules,
        booking_url: body.booking_url,
      };
    }

    const { data: updated, error } = await supabase
      .from('ai_agent_presets')
      .update(updates)
      .eq('id', id)
      .eq('account_id', accountId)
      .select('*, whatsapp_channel:whatsapp_channels(id, name, phone_number_id, provider, connection_state)')
      .single();

    if (error) throw error;

    // Se houve alteração no canal vinculado:
    if (nextChannelId !== undefined) {
      // 1. Remove qualquer canal anterior que apontava para este agente
      await supabase
        .from('whatsapp_channels')
        .update({ ai_agent_id: null, updated_at: new Date().toISOString() })
        .eq('account_id', accountId)
        .eq('ai_agent_id', id);

      // 2. Se um novo canal específico foi selecionado, aponta para este agente
      if (nextChannelId) {
        await supabase
          .from('whatsapp_channels')
          .update({ ai_agent_id: id, updated_at: new Date().toISOString() })
          .eq('id', nextChannelId)
          .eq('account_id', accountId);
      }
    }

    return NextResponse.json({ preset: updated });
  } catch (err) {
    return toErrorResponse(err);
  }
}

/**
 * DELETE /api/ai/presets/[id]
 *
 * Remove um preset salvo pela conta e desvincula canais que apontavam para ele.
 */
export async function DELETE(
  _request: Request,
  { params }: RouteContext,
) {
  try {
    const { supabase, accountId } = await requireRole('admin');
    const { id } = await params;

    if (!id) {
      return NextResponse.json({ error: 'ID do preset é obrigatório' }, { status: 400 });
    }

    // Desvincula instâncias do WhatsApp antes de deletar
    await supabase
      .from('whatsapp_channels')
      .update({ ai_agent_id: null, updated_at: new Date().toISOString() })
      .eq('account_id', accountId)
      .eq('ai_agent_id', id);

    const { error } = await supabase
      .from('ai_agent_presets')
      .delete()
      .eq('id', id)
      .eq('account_id', accountId);

    if (error) throw error;

    return NextResponse.json({ success: true });
  } catch (err) {
    return toErrorResponse(err);
  }
}
