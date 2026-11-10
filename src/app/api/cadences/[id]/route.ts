import { NextResponse } from 'next/server';
import { getCurrentAccount, requireRole, toErrorResponse } from '@/lib/auth/account';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await getCurrentAccount();
    const { id } = await params;

    const { data: cadence, error: cadErr } = await ctx.supabase
      .from('cadences')
      .select('*, cadence_steps(*), cadence_enrollments(*, prospecting_leads(id, name, trade_name, phone, email, city, state))')
      .eq('id', id)
      .eq('account_id', ctx.accountId)
      .single();

    if (cadErr || !cadence) {
      return NextResponse.json({ error: 'Cadência não encontrada' }, { status: 404 });
    }

    // Sort steps
    const steps = (cadence.cadence_steps || []).sort(
      (a: any, b: any) => a.step_order - b.step_order
    );

    return NextResponse.json({
      cadence: {
        ...cadence,
        cadence_steps: steps,
      },
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireRole('admin');
    const { id } = await params;
    const body = await request.json().catch(() => ({}));
    const { name, description, is_active, settings, steps } = body;

    // 1. Update cadence metadata
    const updateData: Record<string, any> = {};
    if (name !== undefined) updateData.name = name;
    if (description !== undefined) updateData.description = description;
    if (is_active !== undefined) updateData.is_active = is_active;
    if (settings !== undefined) updateData.settings = settings;

    const { data: updatedCadence, error: cadErr } = await ctx.supabase
      .from('cadences')
      .update(updateData)
      .eq('id', id)
      .eq('account_id', ctx.accountId)
      .select()
      .single();

    if (cadErr) {
      return NextResponse.json({ error: cadErr.message }, { status: 400 });
    }

    // 2. If steps are provided, replace them
    if (steps && Array.isArray(steps)) {
      await ctx.supabase.from('cadence_steps').delete().eq('cadence_id', id);

      const stepsToInsert = steps.map((step, idx) => ({
        cadence_id: id,
        step_order: idx + 1,
        channel: step.channel || 'whatsapp',
        step_type: step.step_type || 'automated_message',
        delay_days: Number(step.delay_days || 0),
        delay_hours: Number(step.delay_hours || 0),
        template_subject: step.template_subject || null,
        template_body: step.template_body || '',
        ai_personalize: Boolean(step.ai_personalize),
        ai_prompt: step.ai_prompt || null,
      }));

      const { error: stepsErr } = await ctx.supabase.from('cadence_steps').insert(stepsToInsert);
      if (stepsErr) {
        return NextResponse.json({ error: stepsErr.message }, { status: 400 });
      }
    }

    return NextResponse.json({ cadence: updatedCadence, success: true });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireRole('admin');
    const { id } = await params;

    const { error } = await ctx.supabase
      .from('cadences')
      .delete()
      .eq('id', id)
      .eq('account_id', ctx.accountId);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ success: true, message: 'Cadência excluída com sucesso' });
  } catch (err) {
    return toErrorResponse(err);
  }
}
