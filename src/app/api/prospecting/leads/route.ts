import { NextResponse } from 'next/server';
import { getCurrentAccount, requireRole, toErrorResponse } from '@/lib/auth/account';

export async function GET(request: Request) {
  try {
    const ctx = await getCurrentAccount();
    const { searchParams } = new URL(request.url);

    const status = searchParams.get('status');
    const search = searchParams.get('q');
    const limit = Math.min(Number(searchParams.get('limit') || 50), 200);
    const offset = Number(searchParams.get('offset') || 0);

    let query = ctx.supabase
      .from('prospecting_leads')
      .select('*, companies(id, razao_social, cnae_principal, porte, situacao_cadastral, capital_social)', { count: 'exact' })
      .eq('account_id', ctx.accountId)
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);

    if (status && status !== 'all') {
      query = query.eq('status', status);
    }

    if (search && search.trim()) {
      const term = `%${search.trim()}%`;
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
