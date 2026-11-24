import { NextResponse } from 'next/server';
import { getCurrentAccount, toErrorResponse } from '@/lib/auth/account';

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await getCurrentAccount();
    const { id } = await params;

    const { data: list, error: listErr } = await ctx.supabase
      .from('prospecting_lists')
      .select('*')
      .eq('id', id)
      .eq('account_id', ctx.accountId)
      .maybeSingle();

    if (listErr) {
      return NextResponse.json({ error: listErr.message }, { status: 400 });
    }
    if (!list) {
      return NextResponse.json({ error: 'Pesquisa salva não encontrada.' }, { status: 404 });
    }

    const { data: leads, error: leadsErr } = await ctx.supabase
      .from('prospecting_leads')
      .select('*')
      .eq('account_id', ctx.accountId)
      .eq('list_id', id)
      .order('created_at', { ascending: false });

    if (leadsErr) {
      return NextResponse.json({ error: leadsErr.message }, { status: 400 });
    }

    return NextResponse.json({
      list: {
        ...list,
        leads_count: leads?.length ?? list.leads_count ?? 0,
      },
      leads: leads || [],
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await getCurrentAccount();
    const { id } = await params;
    const { searchParams } = new URL(request.url);
    const deleteLeads = searchParams.get('deleteLeads') === 'true';

    if (deleteLeads) {
      await ctx.supabase
        .from('prospecting_leads')
        .delete()
        .eq('account_id', ctx.accountId)
        .eq('list_id', id);
    }

    const { error } = await ctx.supabase
      .from('prospecting_lists')
      .delete()
      .eq('id', id)
      .eq('account_id', ctx.accountId);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    return toErrorResponse(err);
  }
}
