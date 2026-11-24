import { NextResponse } from 'next/server';
import { getCurrentAccount, toErrorResponse } from '@/lib/auth/account';
import { parseSpreadsheetBuffer } from '@/lib/prospecting/excel-parser';
import {
  normalizeIncomingLead,
  persistProspectingLeads,
  type ProspectingLeadInput,
} from '@/lib/prospecting/lead-import';

export async function POST(request: Request) {
  try {
    const ctx = await getCurrentAccount();
    const contentType = request.headers.get('content-type') || '';

    let leadsToInsert: ReturnType<typeof normalizeIncomingLead>[] = [];
    let targetListId: string | undefined;

    if (contentType.includes('multipart/form-data')) {
      const formData = await request.formData();
      const file = formData.get('file') as File | null;
      if (!file) {
        return NextResponse.json({ error: 'Nenhum arquivo enviado.' }, { status: 400 });
      }

      const listIdField = formData.get('listId');
      if (typeof listIdField === 'string' && listIdField.trim()) {
        targetListId = listIdField.trim();
      }

      const buffer = Buffer.from(await file.arrayBuffer());
      const parsed = parseSpreadsheetBuffer(buffer);

      leadsToInsert = parsed.rows.map((r) =>
        normalizeIncomingLead({
          name: r.name,
          tradeName: r.tradeName,
          legalName: r.legalName,
          phone: r.phone,
          phoneNormalized: r.phoneNormalized,
          email: r.email,
          cnpj: r.cnpj,
          city: r.city,
          state: r.state,
          website: r.website,
          tags: r.tags.length > 0 ? r.tags : ['Importação Planilha'],
          source: file.name.endsWith('.csv') ? 'csv_import' : 'xlsx_import',
        })
      );
    } else {
      const body = await request.json().catch(() => null);
      if (!body || !Array.isArray(body.leads)) {
        return NextResponse.json({ error: 'Payload deve conter array `leads`.' }, { status: 400 });
      }

      targetListId = typeof body.listId === 'string' && body.listId.trim() ? body.listId.trim() : undefined;

      if (!targetListId && typeof body.listName === 'string' && body.listName.trim()) {
        const { data: createdList, error: listErr } = await ctx.supabase
          .from('prospecting_lists')
          .insert({
            account_id: ctx.accountId,
            name: body.listName.trim(),
            description: typeof body.listDescription === 'string' ? body.listDescription.trim() : null,
            filters: body.listFilters && typeof body.listFilters === 'object' ? body.listFilters : {},
            search_type: typeof body.searchType === 'string' ? body.searchType : 'maps',
            provider_used: typeof body.providerUsed === 'string' ? body.providerUsed : null,
            last_run_at: new Date().toISOString(),
          })
          .select('id')
          .single();
        if (listErr) throw listErr;
        targetListId = createdList.id;
      }

      leadsToInsert = (body.leads as ProspectingLeadInput[]).map(normalizeIncomingLead);
    }

    if (leadsToInsert.length === 0) {
      return NextResponse.json({ success: true, count: 0, listId: targetListId, message: 'Nenhum lead válido para importar.' });
    }

    const { count } = await persistProspectingLeads(ctx.supabase, ctx.accountId, leadsToInsert, targetListId);

    return NextResponse.json({
      success: true,
      count,
      listId: targetListId,
      message: `${count} leads importados ou atualizados sem duplicar CNPJs.`,
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}
