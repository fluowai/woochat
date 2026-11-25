import { NextResponse } from 'next/server';
import { getCurrentAccount, requireRole, toErrorResponse } from '@/lib/auth/account';

function escapePostgrestValue(value: string): string {
  return value.replace(/[\\,.:()%_"']/g, '\\$&');
}

export async function GET(request: Request) {
  try {
    const ctx = await getCurrentAccount();
    const { searchParams } = new URL(request.url);

    const status = searchParams.get('status');
    const search = searchParams.get('q');
    const listId = searchParams.get('listId');
    const rawLimit = Number(searchParams.get('limit') ?? 50);
    const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(Math.floor(rawLimit), 1), 200) : 50;
    const rawOffset = Number(searchParams.get('offset') ?? 0);
    const offset = Number.isFinite(rawOffset) ? Math.max(0, Math.floor(rawOffset)) : 0;

    let query = ctx.supabase
      .from('prospecting_leads')
      .select('*, companies(id, razao_social, cnae_principal, porte, situacao_cadastral, capital_social)', { count: 'exact' })
      .eq('account_id', ctx.accountId)
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);

    if (listId && listId !== 'all') {
      query = query.eq('list_id', listId);
    }

    if (status && status !== 'all') {
      query = query.eq('status', status);
    }

    if (search && search.trim()) {
      const term = `%${escapePostgrestValue(search.trim())}%`;
      query = query.or(`name.ilike.${term},trade_name.ilike.${term},phone.ilike.${term},city.ilike.${term},cnpj.ilike.${term}`);
    }

    const { data, count, error } = await query;
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({
      leads: data || [],
      total: count || 0,
      limit,
      offset,
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function DELETE(request: Request) {
  try {
    const ctx = await requireRole('admin');
    const body = await request.json().catch(() => ({}));
    const { leadIds } = body as { leadIds?: string[] };

    if (!leadIds || !Array.isArray(leadIds) || leadIds.length === 0) {
      return NextResponse.json({ error: 'leadIds array obrigatório.' }, { status: 400 });
    }

    const { error } = await ctx.supabase
      .from('prospecting_leads')
      .delete()
      .eq('account_id', ctx.accountId)
      .in('id', leadIds);

    if (error) throw error;

    return NextResponse.json({ success: true, count: leadIds.length });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function PATCH(request: Request) {
  try {
    const ctx = await getCurrentAccount();
    const body = await request.json().catch(() => ({}));
    const leadId = typeof body.leadId === 'string' ? body.leadId : '';
    if (!leadId) return NextResponse.json({ error: 'leadId obrigatório.' }, { status: 400 });
    const allowed = [
      'google_diagnostic_status', 'google_maps_url', 'google_diagnostic_at', 'google_notes',
      'linkedin_company_url', 'decision_maker_name', 'decision_maker_title', 'decision_maker_url',
      'decision_maker_source', 'decision_maker_verified_at', 'commercial_focus', 'priority_reason',
    ] as const;
    const updates: Record<string, unknown> = {};
    for (const key of allowed) if (body[key] !== undefined) updates[key] = body[key];
    if (!Object.keys(updates).length) return NextResponse.json({ error: 'Nenhum campo atualizável.' }, { status: 400 });
    const { data, error } = await ctx.supabase.from('prospecting_leads').update(updates).eq('id', leadId).eq('account_id', ctx.accountId).select('*').single();
    if (error) throw error;
    return NextResponse.json({ lead: data });
  } catch (err) { return toErrorResponse(err); }
}
