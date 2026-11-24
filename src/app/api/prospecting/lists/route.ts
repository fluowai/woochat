import { NextResponse } from 'next/server';
import { getCurrentAccount, toErrorResponse } from '@/lib/auth/account';
import {
  normalizeIncomingLead,
  persistProspectingLeads,
  type ProspectingLeadInput,
} from '@/lib/prospecting/lead-import';

export async function GET() {
  try {
    const ctx = await getCurrentAccount();

    const { data: lists, error } = await ctx.supabase
      .from('prospecting_lists')
      .select('*')
      .eq('account_id', ctx.accountId)
      .order('created_at', { ascending: false });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    const enriched = await Promise.all(
      (lists || []).map(async (list) => {
        const { count } = await ctx.supabase
          .from('prospecting_leads')
          .select('*', { count: 'exact', head: true })
          .eq('account_id', ctx.accountId)
          .eq('list_id', list.id);

        return {
          ...list,
          leads_count: count ?? list.leads_count ?? 0,
        };
      })
    );

    return NextResponse.json({ lists: enriched });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await getCurrentAccount();
    const body = await request.json().catch(() => null);

    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Payload inválido.' }, { status: 400 });
    }

    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (!name) {
      return NextResponse.json({ error: 'Nome da pesquisa salva obrigatório.' }, { status: 400 });
    }

    const description = typeof body.description === 'string' ? body.description.trim() : null;
    const filters = body.filters && typeof body.filters === 'object' ? body.filters : {};
    const searchType = typeof body.searchType === 'string' ? body.searchType : 'maps';
    const providerUsed = typeof body.providerUsed === 'string' ? body.providerUsed : null;

    const { data: createdList, error: createErr } = await ctx.supabase
      .from('prospecting_lists')
      .insert({
        account_id: ctx.accountId,
        name,
        description,
        filters,
        search_type: searchType,
        provider_used: providerUsed,
        last_run_at: new Date().toISOString(),
        leads_count: 0,
      })
      .select('*')
      .single();

    if (createErr || !createdList) {
      throw createErr || new Error('Falha ao criar pesquisa salva.');
    }

    let savedLeadsCount = 0;
    if (Array.isArray(body.leads) && body.leads.length > 0) {
      const normalized = (body.leads as ProspectingLeadInput[]).map(normalizeIncomingLead);
      const persisted = await persistProspectingLeads(
        ctx.supabase,
        ctx.accountId,
        normalized,
        createdList.id
      );
      savedLeadsCount = persisted.count;
    }

    return NextResponse.json({
      success: true,
      list: {
        ...createdList,
        leads_count: savedLeadsCount,
      },
      savedLeadsCount,
      message: `Pesquisa "${name}" salva com ${savedLeadsCount} leads!`,
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}
