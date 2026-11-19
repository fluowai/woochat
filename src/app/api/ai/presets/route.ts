import { NextResponse } from 'next/server';
import { requireRole, toErrorResponse } from '@/lib/auth/account';
import { AGENT_TEMPLATES } from '@/lib/ai/agent-templates';

/**
 * GET /api/ai/presets
 *
 * Lista os modelos pré-configurados do sistema (24+ templates)
 * juntamente com os presets personalizados salvos pela conta.
 */
export async function GET() {
  try {
    const { supabase, accountId } = await requireRole('agent');

    const { data: savedPresets, error } = await supabase
      .from('ai_agent_presets')
      .select('*')
      .eq('account_id', accountId)
      .order('is_favorite', { ascending: false })
      .order('updated_at', { ascending: false });

    if (error) {
      console.warn('[presets/route] Error fetching saved presets:', error);
    }

    return NextResponse.json({
      builtIn: AGENT_TEMPLATES,
      saved: savedPresets || [],
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}

/**
 * POST /api/ai/presets
 *
 * Salva um novo agente na biblioteca de presets da conta.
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

    if (!name || !systemPrompt) {
      return NextResponse.json(
        { error: 'Nome do agente e Prompt do Sistema são obrigatórios.' },
        { status: 400 },
      );
    }

    const { data, error } = await supabase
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
      })
      .select('*')
      .single();

    if (error) throw error;

    return NextResponse.json({ preset: data });
  } catch (err) {
    return toErrorResponse(err);
  }
}
