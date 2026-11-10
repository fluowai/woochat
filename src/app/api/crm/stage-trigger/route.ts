import { NextResponse } from 'next/server';
import { getCurrentAccount, toErrorResponse } from '@/lib/auth/account';

const TERMINAL_STAGE_KEYWORDS = [
  'won',
  'ganho',
  'fechado',
  'lost',
  'perdido',
  'desqualificado',
  'disqualified',
  'agendada',
  'reunião',
  'meeting',
];

export async function POST(request: Request) {
  try {
    const ctx = await getCurrentAccount();
    const body = await request.json().catch(() => ({}));
    const { dealId, toStageId } = body as { dealId?: string; toStageId?: string };

    if (!dealId || !toStageId) {
      return NextResponse.json({ error: 'dealId e toStageId obrigatórios.' }, { status: 400 });
    }

    const [{ data: deal }, { data: stage }] = await Promise.all([
      ctx.supabase
        .from('deals')
        .select('id, contact_id, name')
        .eq('id', dealId)
        .eq('account_id', ctx.accountId)
        .maybeSingle(),
      ctx.supabase
        .from('pipeline_stages')
        .select('id, name')
        .eq('id', toStageId)
        .maybeSingle(),
    ]);

    if (!deal || !stage) {
      return NextResponse.json({ triggered: false });
    }

    const stageLower = (stage.name || '').toLowerCase();
    const isTerminalOrMeeting = TERMINAL_STAGE_KEYWORDS.some((kw) => stageLower.includes(kw));

    let pausedEnrollments = 0;

    if (isTerminalOrMeeting && deal.contact_id) {
      const newStatus =
        stageLower.includes('won') || stageLower.includes('ganho') || stageLower.includes('fechado')
          ? 'completed'
          : 'paused';

      const { data: updated } = await ctx.supabase
        .from('cadence_enrollments')
        .update({ status: newStatus, updated_at: new Date().toISOString() })
        .eq('account_id', ctx.accountId)
        .eq('contact_id', deal.contact_id)
        .eq('status', 'active')
        .select('id');

      pausedEnrollments = (updated || []).length;
    }

    return NextResponse.json({
      triggered: true,
      stageName: stage.name,
      pausedEnrollments,
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}
