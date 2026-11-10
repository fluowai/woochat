import { NextResponse } from 'next/server';
import { getCurrentAccount, requireRole, toErrorResponse } from '@/lib/auth/account';

export async function GET() {
  try {
    const ctx = await getCurrentAccount();

    const [{ data: config, error }, { data: qualifications }] = await Promise.all([
      ctx.supabase
        .from('sdr_configurations')
        .select('*')
        .eq('account_id', ctx.accountId)
        .maybeSingle(),
      ctx.supabase
        .from('sdr_qualifications')
        .select('*, contacts(name, phone), prospecting_leads(name, trade_name)')
        .eq('account_id', ctx.accountId)
        .order('updated_at', { ascending: false })
        .limit(25),
    ]);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({
      config: config || {
        is_active: false,
        agent_name: 'Sofia SDR',
        company_pitch: '',
        bant_questions: { budget: true, authority: true, need: true, timeline: true },
        objection_playbook: [
          {
            objection: 'Está caro',
            response: 'Entendo! Nosso foco é retorno sobre o investimento já nos primeiros 30 dias aumentando suas reuniões agendadas. Posso mostrar uma simulação rápida?',
          },
          {
            objection: 'Sem tempo agora',
            response: 'Sem problemas! Leva apenas 10 minutos para alinharmos se faz sentido para sua equipe agora. Qual o melhor dia na próxima semana?',
          },
        ],
        handoff_rules: { min_bant_score: 70, auto_offer_meeting: true, booking_url: '' },
      },
      qualifications: qualifications || [],
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireRole('admin');
    const body = await request.json().catch(() => ({}));

    const payload = {
      account_id: ctx.accountId,
      is_active: Boolean(body.is_active),
      agent_name: body.agent_name || 'Sofia SDR',
      company_pitch: body.company_pitch || '',
      bant_questions: body.bant_questions || { budget: true, authority: true, need: true, timeline: true },
      objection_playbook: Array.isArray(body.objection_playbook) ? body.objection_playbook : [],
      handoff_rules: body.handoff_rules || { min_bant_score: 70, auto_offer_meeting: true, booking_url: '' },
    };

    const { data, error } = await ctx.supabase
      .from('sdr_configurations')
      .upsert(payload, { onConflict: 'account_id' })
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ config: data, success: true });
  } catch (err) {
    return toErrorResponse(err);
  }
}
