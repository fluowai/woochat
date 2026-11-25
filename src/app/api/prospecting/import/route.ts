import { extname } from 'node:path';
import { NextResponse } from 'next/server';
import { getCurrentAccount, toErrorResponse } from '@/lib/auth/account';
import { parseSpreadsheetBuffer } from '@/lib/prospecting/excel-parser';
import {
  normalizeIncomingLead,
  persistProspectingLeads,
  type ProspectingLeadInput,
} from '@/lib/prospecting/lead-import';

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const MAX_REQUEST_BYTES = MAX_UPLOAD_BYTES + 1024 * 1024;
const MAX_JSON_LEADS = 5000;

const ALLOWED_EXTENSIONS = new Set(['.xlsx', '.xls', '.csv']);
const ALLOWED_MIME_TYPES = new Set([
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel',
  'text/csv',
  'application/csv',
]);

type FileValidation =
  | { ok: true; extension: string }
  | { ok: false; error: string; status: number };

function validateUploadedFile(file: File): FileValidation {
  const extension = extname(file.name || '').toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(extension)) {
    return {
      ok: false,
      error: 'Formato não permitido. Envie apenas arquivos .xlsx, .xls ou .csv.',
      status: 400,
    };
  }

  const mime = (file.type || '').split(';')[0].trim().toLowerCase();
  if (mime && !ALLOWED_MIME_TYPES.has(mime)) {
    return {
      ok: false,
      error: `MIME type não permitido (${mime}). Envie apenas .xlsx, .xls ou .csv.`,
      status: 400,
    };
  }

  if (typeof file.size === 'number' && file.size > MAX_UPLOAD_BYTES) {
    return { ok: false, error: 'Arquivo excede o limite de 10 MB.', status: 413 };
  }

  return { ok: true, extension };
}

export async function POST(request: Request) {
  try {
    const declaredLength = Number(request.headers.get('content-length') || '0');
    if (Number.isFinite(declaredLength) && declaredLength > MAX_REQUEST_BYTES) {
      return NextResponse.json({ error: 'Arquivo excede o limite de 10 MB.' }, { status: 413 });
    }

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

      const validation = validateUploadedFile(file);
      if (!validation.ok) {
        return NextResponse.json({ error: validation.error }, { status: validation.status });
      }

      const listIdField = formData.get('listId');
      if (typeof listIdField === 'string' && listIdField.trim()) {
        targetListId = listIdField.trim();
      }

      const buffer = Buffer.from(await file.arrayBuffer());
      if (buffer.byteLength > MAX_UPLOAD_BYTES) {
        return NextResponse.json({ error: 'Arquivo excede o limite de 10 MB.' }, { status: 413 });
      }

      let parsed: ReturnType<typeof parseSpreadsheetBuffer>;
      try {
        parsed = parseSpreadsheetBuffer(buffer);
      } catch (err) {
        return NextResponse.json(
          { error: err instanceof Error ? err.message : 'Falha ao processar a planilha.' },
          { status: 400 }
        );
      }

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
          source: validation.extension === '.csv' ? 'csv_import' : 'xlsx_import',
        })
      );
    } else {
      const body = await request.json().catch(() => null);
      if (!body || !Array.isArray(body.leads)) {
        return NextResponse.json({ error: 'Payload deve conter array `leads`.' }, { status: 400 });
      }
      if (body.leads.length > MAX_JSON_LEADS) {
        return NextResponse.json(
          { error: `Payload excede o limite de ${MAX_JSON_LEADS} leads.` },
          { status: 413 }
        );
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
