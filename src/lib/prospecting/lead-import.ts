import type { SupabaseClient } from '@supabase/supabase-js';
import { normalizePhone } from '@/lib/whatsapp/phone-utils';

export interface ProspectingLeadInput {
  name?: string;
  tradeName?: string;
  legalName?: string;
  phone?: string;
  phoneNormalized?: string;
  email?: string;
  cnpj?: string;
  city?: string;
  state?: string;
  address?: string;
  rating?: number;
  website?: string;
  tags?: string[];
  source?: string;
  sourceMetadata?: Record<string, unknown>;
  googleMapsUrl?: string;
  cnaePrincipal?: string;
  registrationStatus?: string;
  decisionMakerName?: string;
  decisionMakerTitle?: string;
  linkedinCompanyUrl?: string;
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

export function normalizeIncomingLead(raw: ProspectingLeadInput) {
  const rawSource = String(raw.source || 'google_places');
  const source = ALLOWED_SOURCES.has(rawSource) ? rawSource : 'google_places';
  const cleanCnpj = raw.cnpj
    ? String(raw.cnpj).replace(/[^0-9A-Za-z]/g, '').toUpperCase()
    : undefined;
  const phone = raw.phone ? String(raw.phone).trim() : undefined;
  const phoneNormalized = raw.phoneNormalized
    ? String(raw.phoneNormalized).trim()
    : phone
      ? normalizePhone(phone) || undefined
      : undefined;

  const sourceMetadata =
    raw.sourceMetadata && typeof raw.sourceMetadata === 'object'
      ? { ...raw.sourceMetadata }
      : rawSource !== source
        ? { provider: rawSource }
        : {};

  return {
    name: String(raw.name || raw.tradeName || 'Sem Nome').trim() || 'Sem Nome',
    trade_name: raw.tradeName ? String(raw.tradeName).trim() : undefined,
    legal_name: raw.legalName ? String(raw.legalName).trim() : undefined,
    phone,
    phone_normalized: phoneNormalized,
    email: raw.email ? String(raw.email).trim() : undefined,
    cnpj: cleanCnpj || undefined,
    city: raw.city ? String(raw.city).trim() : undefined,
    state: raw.state ? String(raw.state).trim() : undefined,
    address: raw.address ? String(raw.address).trim() : undefined,
    rating: typeof raw.rating === 'number' && Number.isFinite(raw.rating) ? raw.rating : undefined,
    website: raw.website ? String(raw.website).trim() : undefined,
    tags: Array.isArray(raw.tags) ? raw.tags.filter(Boolean) : ['Prospecção'],
    source,
    source_metadata: sourceMetadata,
    ...(raw.googleMapsUrl ? { google_maps_url: String(raw.googleMapsUrl).trim() } : {}),
    ...(raw.cnaePrincipal ? { cnae_principal: String(raw.cnaePrincipal).trim() } : {}),
    ...(raw.registrationStatus ? { registration_status: String(raw.registrationStatus).trim() } : {}),
    ...(raw.decisionMakerName ? { decision_maker_name: String(raw.decisionMakerName).trim() } : {}),
    ...(raw.decisionMakerTitle ? { decision_maker_title: String(raw.decisionMakerTitle).trim() } : {}),
    ...(raw.linkedinCompanyUrl ? { linkedin_company_url: String(raw.linkedinCompanyUrl).trim() } : {}),
  };
}

export async function persistProspectingLeads(
  supabase: SupabaseClient,
  accountId: string,
  leads: ReturnType<typeof normalizeIncomingLead>[],
  listId?: string
): Promise<{ count: number; ids: string[] }> {
  if (leads.length === 0) return { count: 0, ids: [] };

  const baseRows = leads.map((lead) => ({
    ...lead,
    account_id: accountId,
    status: 'new',
    ...(listId ? { list_id: listId } : {}),
  }));

  const dedupedWithCnpj = new Map<string, (typeof baseRows)[number]>();
  const rowsWithoutCnpj: (typeof baseRows)[number][] = [];

  for (const row of baseRows) {
    if (row.cnpj) {
      dedupedWithCnpj.set(row.cnpj, row);
    } else {
      rowsWithoutCnpj.push(row);
    }
  }

  const insertedIds: string[] = [];

  if (dedupedWithCnpj.size > 0) {
    const withCnpjList = Array.from(dedupedWithCnpj.values());
    const { data, error } = await supabase
      .from('prospecting_leads')
      .upsert(withCnpjList, { onConflict: 'account_id,cnpj', ignoreDuplicates: false })
      .select('id');
    if (error) throw error;
    for (const row of data || []) insertedIds.push(row.id);
  }

  if (rowsWithoutCnpj.length > 0) {
    // Deduplicate non-CNPJ leads by normalized name + city inside the same list/account
    const { data: existingRows } = await supabase
      .from('prospecting_leads')
      .select('id, name, city, list_id')
      .eq('account_id', accountId)
      .is('cnpj', null);

    const existingMap = new Map<string, string>();
    for (const ex of existingRows || []) {
      const key = `${String(ex.name || '').trim().toLowerCase()}|${String(ex.city || '').trim().toLowerCase()}`;
      existingMap.set(key, ex.id);
    }

    const toInsert: (typeof baseRows)[number][] = [];
    for (const row of rowsWithoutCnpj) {
      const key = `${row.name.toLowerCase()}|${String(row.city || '').toLowerCase()}`;
      const existingId = existingMap.get(key);
      if (existingId) {
        const { data: updated, error: updateErr } = await supabase
          .from('prospecting_leads')
          .update({
            phone: row.phone,
            phone_normalized: row.phone_normalized,
            email: row.email,
            website: row.website,
            address: row.address,
            tags: row.tags,
            source_metadata: row.source_metadata,
            ...(listId ? { list_id: listId } : {}),
            ...(row.google_maps_url ? { google_maps_url: row.google_maps_url } : {}),
          })
          .eq('id', existingId)
          .select('id')
          .single();
        if (updateErr) throw updateErr;
        if (updated) insertedIds.push(updated.id);
      } else {
        toInsert.push(row);
        existingMap.set(key, '__pending__');
      }
    }

    if (toInsert.length > 0) {
      const { data, error } = await supabase
        .from('prospecting_leads')
        .insert(toInsert)
        .select('id');
      if (error) throw error;
      for (const row of data || []) insertedIds.push(row.id);
    }
  }

  if (listId) {
    const { count } = await supabase
      .from('prospecting_leads')
      .select('*', { count: 'exact', head: true })
      .eq('account_id', accountId)
      .eq('list_id', listId);

    await supabase
      .from('prospecting_lists')
      .update({
        leads_count: count ?? insertedIds.length,
        last_run_at: new Date().toISOString(),
      })
      .eq('id', listId)
      .eq('account_id', accountId);
  }

  return { count: insertedIds.length, ids: insertedIds };
}
