import { NextResponse } from 'next/server';
import { getCurrentAccount, toErrorResponse } from '@/lib/auth/account';
import { parseSpreadsheetBuffer } from '@/lib/prospecting/excel-parser';

export async function POST(request: Request) {
  try {
    const ctx = await getCurrentAccount();
    const contentType = request.headers.get('content-type') || '';

    let leadsToInsert: Array<{
      name: string;
      trade_name?: string;
      legal_name?: string;
      phone?: string;
      phone_normalized?: string;
      email?: string;
      cnpj?: string;
      city?: string;
      state?: string;
      address?: string;
      rating?: number;
      website?: string;
      tags?: string[];
      source: string;
      source_metadata?: Record<string, unknown>;
    }> = [];

    if (contentType.includes('multipart/form-data')) {
      const formData = await request.formData();
      const file = formData.get('file') as File | null;
      if (!file) {
        return NextResponse.json({ error: 'Nenhum arquivo enviado.' }, { status: 400 });
      }

      const buffer = Buffer.from(await file.arrayBuffer());
      const parsed = parseSpreadsheetBuffer(buffer);

      leadsToInsert = parsed.rows.map((r) => ({
        name: r.name,
        trade_name: r.tradeName,
        legal_name: r.legalName,
        phone: r.phone,
        phone_normalized: r.phoneNormalized,
        email: r.email,
        cnpj: r.cnpj,
        city: r.city,
        state: r.state,
        website: r.website,
        tags: r.tags.length > 0 ? r.tags : ['Importação Planilha'],
        source: file.name.endsWith('.csv') ? 'csv_import' : 'xlsx_import',
      }));
    } else {
      const body = await request.json().catch(() => null);
      if (!body || !Array.isArray(body.leads)) {
        return NextResponse.json({ error: 'Payload deve conter array `leads`.' }, { status: 400 });
      }

      const ALLOWED_SOURCES = new Set([
        'google_places',
        'google_search',
        'cnpj_lookup',
        'csv_import',
        'xlsx_import',
        'manual',
        'radar_receita_federal',
        'openstreetmap',
      ]);

      leadsToInsert = body.leads.map((l: Record<string, unknown>) => {
        const rawSource = String(l.source || 'google_places');
        const normalizedSource = ALLOWED_SOURCES.has(rawSource) ? rawSource : 'google_places';
        const ratingNum = typeof l.rating === 'number' ? l.rating : undefined;

        return {
          name: String(l.name || l.tradeName || 'Sem Nome'),
          trade_name: l.tradeName ? String(l.tradeName) : undefined,
          legal_name: l.legalName ? String(l.legalName) : undefined,
          phone: l.phone ? String(l.phone) : undefined,
          phone_normalized: l.phoneNormalized ? String(l.phoneNormalized) : undefined,
          email: l.email ? String(l.email) : undefined,
          // CNPJ is a text identifier: keep leading zeroes, but normalize punctuation.
          cnpj: l.cnpj ? String(l.cnpj).replace(/[^0-9A-Za-z]/g, '').toUpperCase() : undefined,
          city: l.city ? String(l.city) : undefined,
          state: l.state ? String(l.state) : undefined,
          address: l.address ? String(l.address) : undefined,
          rating: ratingNum,
          website: l.website ? String(l.website) : undefined,
          tags: Array.isArray(l.tags) ? (l.tags as string[]) : ['Prospecção'],
          source: normalizedSource,
          source_metadata:
            l.sourceMetadata && typeof l.sourceMetadata === 'object'
              ? (l.sourceMetadata as Record<string, unknown>)
              : rawSource !== normalizedSource
                ? { provider: rawSource }
                : {},
        };
      });
    }

    if (leadsToInsert.length === 0) {
      return NextResponse.json({ success: true, count: 0, message: 'Nenhum lead válido para importar.' });
    }

    // Insert into prospecting_leads with account_id
    const rows = leadsToInsert.map((lead) => ({
      ...lead,
      account_id: ctx.accountId,
      status: 'new',
    }));

    const { data, error } = await ctx.supabase
      .from('prospecting_leads')
      .upsert(rows, { onConflict: 'account_id,cnpj', ignoreDuplicates: false })
      .select('id');

    if (error) throw error;

    return NextResponse.json({
      success: true,
      count: data?.length || 0,
      message: `${data?.length || 0} leads importados ou atualizados sem duplicar CNPJs.`,
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}
