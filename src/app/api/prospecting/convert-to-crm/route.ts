import { NextResponse } from 'next/server';
import { getCurrentAccount, toErrorResponse } from '@/lib/auth/account';
import { normalizePhone } from '@/lib/whatsapp/phone-utils';
import { checkAccountQuota } from '@/lib/platform/plan-quotas';

export async function POST(request: Request) {
  try {
    const ctx = await getCurrentAccount();
    const body = await request.json().catch(() => null);

    const hasLeadIds = body && Array.isArray(body.leadIds) && body.leadIds.length > 0;
    const hasRawLeads = body && Array.isArray(body.rawLeads) && body.rawLeads.length > 0;

    if (!body || (!hasLeadIds && !hasRawLeads)) {
      return NextResponse.json({ error: 'leadIds ou rawLeads array obrigatório.' }, { status: 400 });
    }

    const { leadIds, rawLeads, pipelineId, stageId } = body as {
      leadIds?: string[];
      rawLeads?: Array<{
        cnpj: string;
        cnpjFormatted?: string;
        razaoSocial: string;
        nomeFantasia?: string;
        cnaePrincipal?: string;
        cnaeDescricao?: string;
        capitalSocial?: number;
        capitalSocialFormatted?: string;
        uf?: string;
        municipio?: string;
        telefone?: string;
        whatsapp?: string;
        email?: string;
        decisor?: {
          nome: string;
          qualificacao?: string;
          cargo?: string;
        };
      }>;
      pipelineId?: string;
      stageId?: string;
    };

    // 1. Resolve pipeline and target stage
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

    // 2. Process Raw Leads (from Radar stateless search)
    if (hasRawLeads && rawLeads) {
      const quota = await checkAccountQuota(ctx.accountId, 'prospecting_leads', rawLeads.length);
      if (!quota.allowed) return NextResponse.json({ error: 'Limite de leads qualificados do seu plano atingido.', quota }, { status: 429 });
      for (const rl of rawLeads) {
        const rawPhone = rl.whatsapp || rl.telefone || '';
        const cleanPhone = rawPhone ? normalizePhone(rawPhone) : null;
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

        // Contact display name: Decisor name if available, otherwise Trade/Legal name
        const contactName = rl.decisor?.nome
          ? `${rl.decisor.nome} (${rl.nomeFantasia || rl.razaoSocial})`
          : (rl.nomeFantasia || rl.razaoSocial || 'Lead Radar Receita');

        if (!contactId) {
          const { data: newContact, error: contactErr } = await ctx.supabase
            .from('contacts')
            .insert({
              account_id: ctx.accountId,
              name: contactName,
              phone: cleanPhone || '',
              email: rl.email || null,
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
          const dealName = rl.nomeFantasia
            ? `${rl.nomeFantasia} - Prospecção Radar`
            : `${rl.razaoSocial} - Prospecção Radar`;

          await ctx.supabase.from('deals').insert({
            account_id: ctx.accountId,
            contact_id: contactId,
            stage_id: targetStageId,
            name: dealName,
            value: rl.capitalSocial && rl.capitalSocial > 0 ? Math.round(rl.capitalSocial * 0.05) : 0,
            created_by: ctx.userId,
          });
        }

        // Record once in prospecting_leads as converted for historical tracking
        const normalizedCnpj = rl.cnpj ? rl.cnpj.replace(/[^0-9A-Za-z]/g, '').toUpperCase() : null;
        const { data: existingProspect } = normalizedCnpj
          ? await ctx.supabase.from('prospecting_leads').select('id').eq('account_id', ctx.accountId).eq('cnpj', normalizedCnpj).maybeSingle()
          : { data: null };
        const prospectPayload = {
          account_id: ctx.accountId,
          name: contactName,
          trade_name: rl.nomeFantasia || rl.razaoSocial,
          legal_name: rl.razaoSocial,
          phone: cleanPhone,
          phone_normalized: cleanPhone,
          email: rl.email,
          cnpj: normalizedCnpj,
          city: rl.municipio,
          state: rl.uf,
          source: 'radar_receita_federal',
          status: 'converted_to_crm',
          converted_contact_id: contactId,
          tags: ['Radar Receita', rl.cnaeDescricao || rl.cnaePrincipal || 'CNPJ'],
        };
        if (existingProspect) await ctx.supabase.from('prospecting_leads').update(prospectPayload).eq('id', existingProspect.id);
        else await ctx.supabase.from('prospecting_leads').insert(prospectPayload);

        convertedCount++;
      }

      return NextResponse.json({
        success: true,
        convertedCount,
        message: `${convertedCount} empresas do Radar enviadas com sucesso para o Funil de Vendas!`,
      });
    }

    // 3. Process Existing Leads by leadIds
    if (hasLeadIds && leadIds) {
      const { data: leads, error: fetchErr } = await ctx.supabase
        .from('prospecting_leads')
        .select('*')
        .eq('account_id', ctx.accountId)
        .in('id', leadIds);

      if (fetchErr || !leads) {
        throw new Error(`Falha ao buscar leads: ${fetchErr?.message}`);
      }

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
