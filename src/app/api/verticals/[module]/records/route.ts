import { NextResponse } from 'next/server';
import { getCurrentAccount, requireRole, toErrorResponse } from '@/lib/auth/account';
import { getVerticalModule } from '@/lib/verticals/catalog';

type Params = { params: Promise<{ module: string }> };

export async function GET(_request: Request, { params }: Params) {
  try {
    const module = getVerticalModule((await params).module);
    if (!module) return NextResponse.json({ error: 'Módulo não encontrado.' }, { status: 404 });
    const { supabase, accountId } = await getCurrentAccount();
    const { data, error } = await supabase.from('vertical_records').select('*').eq('account_id', accountId).eq('module_code', module.code).order('created_at', { ascending: false });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ records: data ?? [], module });
  } catch (error) { return toErrorResponse(error); }
}

export async function POST(request: Request, { params }: Params) {
  try {
    const module = getVerticalModule((await params).module);
    if (!module) return NextResponse.json({ error: 'Módulo não encontrado.' }, { status: 404 });
    const { supabase, accountId } = await requireRole('agent');
    const body = await request.json().catch(() => null) as { title?: unknown; data?: unknown } | null;
    const title = typeof body?.title === 'string' ? body.title.trim() : '';
    if (!title) return NextResponse.json({ error: `Informe o nome d${module.recordLabel === 'imóvel' ? 'o' : 'o'} ${module.recordLabel}.` }, { status: 400 });
    const data = body?.data && typeof body.data === 'object' && !Array.isArray(body.data) ? body.data : {};
    const { data: record, error } = await supabase.from('vertical_records').insert({ account_id: accountId, module_code: module.code, title, data }).select('*').single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ record }, { status: 201 });
  } catch (error) { return toErrorResponse(error); }
}
