import { NextResponse } from 'next/server';
import { requireRole, toErrorResponse } from '@/lib/auth/account';
import { getTemplateById } from '@/lib/ai/agent-templates';

/**
 * POST /api/ai/presets/apply
 *
 * Aplica um modelo ou preset de agente diretamente nas configurações ativas da conta:
 * 1. Atualiza ai_configs (system_prompt, is_active: true, auto_reply_enabled: true)
 * 2. Atualiza/upsert sdr_configurations (agent_name, company_pitch, objection_playbook, is_active: true)
 */
export async function POST(request: Request) {
  try {
    const { supabase, accountId } = await requireRole('admin');

    const body = await request.json().catch(() => ({}));
    const templateId = body?.templateId;
    const presetId = body?.presetId;
    const customAgent = body?.customAgent;

    let targetAgent: {
      name: string;
      systemPrompt: string;
      companyPitch?: string;
      objectionPlaybook?: Array<{ objection: string; response: string }>;
      bookingUrl?: string;
    } | null = null;

    if (templateId) {
      const t = getTemplateById(templateId);
      if (t) {
        targetAgent = {
          name: t.name,
          systemPrompt: t.systemPrompt,
          companyPitch: t.companyPitch,
          objectionPlaybook: t.objectionPlaybook,
          bookingUrl: t.bookingUrlPlaceholder || '',
        };
      }
    } else if (presetId) {
      const { data: p } = await supabase
        .from('ai_agent_presets')
        .select('*')
        .eq('id', presetId)
        .eq('account_id', accountId)
        .maybeSingle();

      if (p) {
        targetAgent = {
          name: p.name,
          systemPrompt: p.system_prompt,
          companyPitch: p.company_pitch,
          objectionPlaybook: p.objection_playbook || [],
          bookingUrl: p.handoff_rules?.booking_url || '',
        };
      }
    } else if (customAgent) {
      targetAgent = {
        name: customAgent.agent_name || customAgent.name || 'Agente de IA',
        systemPrompt: customAgent.system_prompt || customAgent.systemPrompt,
        companyPitch: customAgent.company_pitch || customAgent.companyPitch || '',
        objectionPlaybook: customAgent.objection_playbook || customAgent.objectionPlaybook || [],
        bookingUrl: customAgent.booking_url || '',
      };
    }

    if (!targetAgent || !targetAgent.systemPrompt) {
      return NextResponse.json(
        { error: 'Não foi possível encontrar a configuração do agente para aplicar.' },
        { status: 400 },
      );
    }

    // 1. Atualizar ai_configs da conta
    // Se não existir linha de ai_configs, criamos uma com provedor freellm padrão
    const { data: existingAiConfig } = await supabase
      .from('ai_configs')
      .select('id, provider')
      .eq('account_id', accountId)
      .maybeSingle();

    if (existingAiConfig) {
      await supabase
        .from('ai_configs')
        .update({
          system_prompt: targetAgent.systemPrompt,
          is_active: true,
          auto_reply_enabled: true,
          updated_at: new Date().toISOString(),
        })
        .eq('account_id', accountId);
    } else {
      await supabase.from('ai_configs').insert({
        account_id: accountId,
        provider: 'freellm',
        model: 'auto',
        system_prompt: targetAgent.systemPrompt,
        is_active: true,
        auto_reply_enabled: true,
        use_platform_credits: true,
      });
    }

    // 2. Atualizar ou inserir em sdr_configurations
    const { data: existingSdr } = await supabase
      .from('sdr_configurations')
      .select('id, handoff_rules')
      .eq('account_id', accountId)
      .maybeSingle();

    const existingHandoff = (existingSdr?.handoff_rules as Record<string, any>) || {};

    if (existingSdr) {
      await supabase
        .from('sdr_configurations')
        .update({
          is_active: true,
          agent_name: targetAgent.name,
          company_pitch: targetAgent.companyPitch || null,
          objection_playbook: targetAgent.objectionPlaybook || [],
          handoff_rules: {
            min_bant_score: existingHandoff.min_bant_score ?? 70,
            auto_offer_meeting: true,
            booking_url: targetAgent.bookingUrl || existingHandoff.booking_url || '',
          },
          updated_at: new Date().toISOString(),
        })
        .eq('account_id', accountId);
    } else {
      await supabase.from('sdr_configurations').insert({
        account_id: accountId,
        is_active: true,
        agent_name: targetAgent.name,
        company_pitch: targetAgent.companyPitch || null,
        objection_playbook: targetAgent.objectionPlaybook || [],
        handoff_rules: {
          min_bant_score: 70,
          auto_offer_meeting: true,
          booking_url: targetAgent.bookingUrl || '',
        },
      });
    }

    return NextResponse.json({
      success: true,
      applied: {
        name: targetAgent.name,
        pitch: targetAgent.companyPitch,
        objectionsCount: targetAgent.objectionPlaybook?.length || 0,
      },
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}
