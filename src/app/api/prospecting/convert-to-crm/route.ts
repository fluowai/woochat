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
        enderecoCompleto?: string;
        telefone?: string;
        whatsapp?: string;
        email?: string;
        situacao?: string;
        decisor?: {
          nome: string;
          qualificacao?: string;
          cargo?: string;
        };
      }>;
      pipelineId?: string;
      stageId?: string;
    };

    // 1. Resolve pipeline and target stage, always scoped to this account
    let targetPipelineId = typeof pipelineId === 'string' ? pipelineId.trim() : '';
    let targetStageId = typeof stageId === 'string' ? stageId.trim() : '';

    if (targetPipelineId) {
      const { data: pipelineCheck, error: pipelineErr } = await ctx.supabase
        .from('pipelines')
        .select('id')
        .eq('id', targetPipelineId)
        .eq('account_id', ctx.accountId)
        .maybeSingle();

      if (pipelineErr) throw pipelineErr;
      if (!pipelineCheck) {
        return NextResponse.json({ error: 'Pipeline não encontrado para esta conta.' }, { status: 404 });
      }
      targetPipelineId = pipelineCheck.id;
    }

    if (targetStageId && !targetPipelineId) {
      return NextResponse.json(
        { error: 'pipelineId é obrigatório quando stageId é informado.' },
        { status: 400 }
      );
    }

    if (!targetPipelineId) {
      const { data: pipeline } = await ctx.supabase
        .from('pipelines')
        .select('id')
        .eq('account_id', ctx.accountId)
        .order('created_at', { ascending: true })
        .limit(1)
        .maybeSingle();

      if (pipeline) targetPipelineId = pipeline.id as string;
    }

    if (targetPipelineId) {
      if (targetStageId) {
        const { data: stageCheck, error: stageErr } = await ctx.supabase
          .from('pipeline_stages')
          .select('id')
          .eq('id', targetStageId)
          .eq('pipeline_id', targetPipelineId)
          .maybeSingle();

        if (stageErr) throw stageErr;
        if (!stageCheck) {
          return NextResponse.json(
            { error: 'Etapa não encontrada neste pipeline.' },
            { status: 404 }
          );
        }
        targetStageId = stageCheck.id as string;
      } else {
        const { data: firstStage } = await ctx.supabase
          .from('pipeline_stages')
          .select('id')
          .eq('pipeline_id', targetPipelineId)
          .order('position', { ascending: true })
          .limit(1)
          .maybeSingle();
        targetStageId = (firstStage?.id as string | undefined) || '';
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

        // Deduplicate by email or exact name when phone is absent
        if (!contactId && rl.email) {
          const { data: byEmail } = await ctx.supabase
            .from('contacts')
            .select('id')
            .eq('account_id', ctx.accountId)
            .eq('email', rl.email)
            .maybeSingle();
          if (byEmail) contactId = byEmail.id;
        }
        if (!contactId && !cleanPhone) {
          const { data: byName } = await ctx.supabase
            .from('contacts')
            .select('id')
            .eq('account_id', ctx.accountId)
            .eq('name', contactName)
            .maybeSingle();
          if (byName) contactId = byName.id;
        }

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
          phone: rl.telefone || cleanPhone,
          phone_normalized: cleanPhone,
          email: rl.email,
          cnpj: normalizedCnpj,
          city: rl.municipio,
          state: rl.uf,
          address: rl.enderecoCompleto,
          cnae_principal: rl.cnaePrincipal,
          registration_status: rl.situacao || 'ATIVA',
          decision_maker_name: rl.decisor?.nome,
          decision_maker_title: rl.decisor?.cargo || rl.decisor?.qualificacao,
          source: 'radar_receita_federal',
          status: 'converted_to_crm',
          converted_contact_id: contactId,
          tags: ['Radar Receita', rl.cnaeDescricao || rl.cnaePrincipal || 'CNPJ'],
        };
        if (existingProspect) await ctx.supabase.from('prospecting_leads').update(prospectPayload).eq('id', existingProspect.id).eq('account_id', ctx.accountId);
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
          .eq('id', lead.id)
          .eq('account_id', ctx.accountId);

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
