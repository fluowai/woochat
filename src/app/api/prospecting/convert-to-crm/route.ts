import { NextResponse } from 'next/server';
import { getCurrentAccount, toErrorResponse } from '@/lib/auth/account';
import { normalizePhone } from '@/lib/whatsapp/phone-utils';

export async function POST(request: Request) {
  try {
    const ctx = await getCurrentAccount();
    const body = await request.json().catch(() => null);

    if (!body || !Array.isArray(body.leadIds) || body.leadIds.length === 0) {
      return NextResponse.json({ error: 'leadIds array obrigatório.' }, { status: 400 });
    }

    const { leadIds, pipelineId, stageId } = body as {
      leadIds: string[];
      pipelineId?: string;
      stageId?: string;
    };

    // 1. Fetch leads
    const { data: leads, error: fetchErr } = await ctx.supabase
      .from('prospecting_leads')
      .select('*')
      .eq('account_id', ctx.accountId)
      .in('id', leadIds);

    if (fetchErr || !leads) {
      throw new Error(`Falha ao buscar leads: ${fetchErr?.message}`);
    }

    // 2. Fetch default pipeline and first stage if not supplied
    let targetPipelineId = pipelineId;
    let targetStageId = stageId;

    if (!targetPipelineId || !targetStageId) {
      const { data: pipeline } = await ctx.supabase
        .from('pipelines')
        .select('id, pipeline_stages(id, position)')
        .eq('account_id', ctx.accountId)
        .order('created_at', { ascending: true })
        .limit(1)
        .maybeSingle();

      if (pipeline) {
        targetPipelineId = pipeline.id;
        const stages = (pipeline.pipeline_stages || []).sort(
          (a: { position: number }, b: { position: number }) => a.position - b.position
        );
        targetStageId = stages[0]?.id;
      }
    }

    let convertedCount = 0;

    for (const lead of leads) {
      const cleanPhone = lead.phone ? normalizePhone(lead.phone) : null;
      let contactId: string | null = null;

      // Deduplicate contact by phone
      if (cleanPhone) {
        const { data: existingContact } = await ctx.supabase
          .from('contacts')
          .select('id')
          .eq('account_id', ctx.accountId)
          .eq('phone', cleanPhone)
          .maybeSingle();

        if (existingContact) {
          contactId = existingContact.id;
        }
      }

      // Create contact if not found
      if (!contactId) {
        const { data: newContact, error: contactErr } = await ctx.supabase
          .from('contacts')
          .insert({
            account_id: ctx.accountId,
            name: lead.name || lead.trade_name || 'Contato Prospecção',
            phone: cleanPhone || '',
            email: lead.email || null,
            created_by: ctx.userId,
          })
          .select('id')
          .single();

        if (!contactErr && newContact) {
          contactId = newContact.id;
        }
      }

      // Create deal in CRM if we have a stage
      if (targetStageId && contactId) {
        await ctx.supabase.from('deals').insert({
          account_id: ctx.accountId,
          contact_id: contactId,
          stage_id: targetStageId,
          name: lead.trade_name ? `${lead.trade_name} - Prospecção` : `${lead.name} - Oportunidade`,
          value: 0,
          created_by: ctx.userId,
        });
      }

      // Update lead status
      await ctx.supabase
        .from('prospecting_leads')
        .update({ status: 'converted_to_crm', ...(contactId ? { converted_contact_id: contactId } : {}) })
        .eq('id', lead.id);

      // Link existing cadence enrollments to the new CRM contact
      if (contactId) {
        await ctx.supabase
          .from('cadence_enrollments')
          .update({ contact_id: contactId })
          .eq('lead_id', lead.id)
          .is('contact_id', null);
      }

      convertedCount++;
    }

    return NextResponse.json({
      success: true,
      convertedCount,
      message: `${convertedCount} leads convertidos em contatos e oportunidades no CRM!`,
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}
