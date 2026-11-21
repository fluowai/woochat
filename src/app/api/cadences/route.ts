import { NextResponse } from 'next/server';
import {
  getCurrentAccount,
  requireRole,
  toErrorResponse,
} from '@/lib/auth/account';
import { checkAccountQuota } from '@/lib/platform/plan-quotas';
import { requireModule } from '@/lib/saas/modules';

export async function GET() {
  try {
    const ctx = await getCurrentAccount();
    await requireModule(ctx.supabase, ctx.accountId, 'cadences');

    const { data: cadences, error } = await ctx.supabase
      .from('cadences')
      .select(
        '*, cadence_steps(id, step_order, channel, step_type), cadence_enrollments(id, status)'
      )
      .eq('account_id', ctx.accountId)
      .order('created_at', { ascending: false });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    const formatted = (cadences || []).map((c) => {
      const enrollments = c.cadence_enrollments || [];
      const active = enrollments.filter(
        (e: any) => e.status === 'active'
      ).length;
      const replied = enrollments.filter(
        (e: any) => e.status === 'replied'
      ).length;
      const completed = enrollments.filter(
        (e: any) => e.status === 'completed'
      ).length;
      const total = enrollments.length;

      return {
        id: c.id,
        name: c.name,
        description: c.description,
        is_active: c.is_active,
        settings: c.settings,
        stepCount: (c.cadence_steps || []).length,
        metrics: {
          total,
          active,
          replied,
          completed,
          replyRate: total > 0 ? Math.round((replied / total) * 100) : 0,
        },
        created_at: c.created_at,
      };
    });

    return NextResponse.json({ cadences: formatted });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireRole('admin');
    await requireModule(ctx.supabase, ctx.accountId, 'cadences');
    const body = await request.json().catch(() => ({}));
    const { name, description, settings, steps } = body;

    if (!name || typeof name !== 'string') {
      return NextResponse.json(
        { error: 'Nome da cadência é obrigatório' },
        { status: 400 }
      );
    }

    const quota = await checkAccountQuota(ctx.accountId, 'cadences', 1);
    if (!quota.allowed) {
      return NextResponse.json(
        {
          error: `Limite do plano atingido (${quota.current}/${quota.limit} cadências). Faça upgrade para continuar.`,
        },
        { status: 403 }
      );
    }

    // 1. Create cadence
    const { data: cadence, error: cadErr } = await ctx.supabase
      .from('cadences')
      .insert({
        account_id: ctx.accountId,
        name,
        description: description || null,
        settings: settings || {
          daily_limit: 50,
          stop_on_reply: true,
          business_hours_start: '08:00',
          business_hours_end: '18:00',
          send_weekends: false,
        },
      })
      .select()
      .single();

    if (cadErr) {
      return NextResponse.json({ error: cadErr.message }, { status: 400 });
    }

    // 2. Create steps if provided
    if (steps && Array.isArray(steps) && steps.length > 0) {
      const stepsToInsert = steps.map((step, idx) => ({
        cadence_id: cadence.id,
        step_order: idx + 1,
        channel: step.channel || 'whatsapp',
        step_type: step.step_type || 'automated_message',
        delay_days: Number(step.delay_days || 0),
        delay_hours: Number(step.delay_hours || 0),
        template_subject: step.template_subject || null,
        template_body: step.template_body || 'Olá {{first_name}}!',
        ai_personalize: Boolean(step.ai_personalize),
        ai_prompt: step.ai_prompt || null,
      }));

      const { error: stepsErr } = await ctx.supabase
        .from('cadence_steps')
        .insert(stepsToInsert);
      if (stepsErr) {
        return NextResponse.json({ error: stepsErr.message }, { status: 400 });
      }
    }

    return NextResponse.json({ cadence, success: true }, { status: 201 });
  } catch (err) {
    return toErrorResponse(err);
  }
}
