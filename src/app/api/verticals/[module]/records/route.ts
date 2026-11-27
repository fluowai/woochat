import { NextResponse } from 'next/server';
import { getCurrentAccount, requireRole, toErrorResponse } from '@/lib/auth/account';
import { requireModule } from '@/lib/saas/modules';
import { getVerticalModule } from '@/lib/verticals/catalog';

type Params = { params: Promise<{ module: string }> };

export async function GET(_request: Request, { params }: Params) {
  try {
    const verticalModule = getVerticalModule((await params).module);
    if (!verticalModule) return NextResponse.json({ error: 'Módulo não encontrado.' }, { status: 404 });
    const { supabase, accountId } = await getCurrentAccount();
    await requireModule(supabase, accountId, verticalModule.code);
    const { data, error } = await supabase.from('vertical_records').select('*').eq('account_id', accountId).eq('module_code', verticalModule.code).order('created_at', { ascending: false });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ records: data ?? [], module: verticalModule });
  } catch (error) { return toErrorResponse(error); }
}

export async function POST(request: Request, { params }: Params) {
  try {
    const verticalModule = getVerticalModule((await params).module);
    if (!verticalModule) return NextResponse.json({ error: 'Módulo não encontrado.' }, { status: 404 });
    const { supabase, accountId } = await requireRole('agent');
    await requireModule(supabase, accountId, verticalModule.code);
    const body = await request.json().catch(() => null) as { title?: unknown; data?: unknown } | null;
    const title = typeof body?.title === 'string' ? body.title.trim() : '';
    if (!title) return NextResponse.json({ error: `Informe o nome d${verticalModule.recordLabel === 'imóvel' ? 'o' : 'o'} ${verticalModule.recordLabel}.` }, { status: 400 });
    const data = body?.data && typeof body.data === 'object' && !Array.isArray(body.data) ? body.data : {};
    const { data: record, error } = await supabase.from('vertical_records').insert({ account_id: accountId, module_code: verticalModule.code, title, data }).select('*').single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ record }, { status: 201 });
  } catch (error) { return toErrorResponse(error); }
}
