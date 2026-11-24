import fs from 'node:fs';
import { createClient } from '@supabase/supabase-js';

// Load .env.local
for (const line of fs.readFileSync('.env.local', 'utf8').split('\n')) {
  const idx = line.indexOf('=');
  if (idx > 0) {
    const k = line.slice(0, idx).trim();
    const v = line.slice(idx + 1).trim();
    if (!process.env[k]) process.env[k] = v;
  }
}

const USER_AGENT = 'WooChat-Prospecting/1.0 (https://wootech.com.br)';

const OVERPASS_ENDPOINTS = [
  process.env.OVERPASS_URL,
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://lz4.overpass-api.de/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
].filter(Boolean);

function normalizePhoneBr(raw) {
  if (!raw) return undefined;
  const digits = String(raw).replace(/\D/g, '');
  if (!digits) return undefined;
  if (digits.startsWith('55') && digits.length >= 12) return digits;
  if (digits.length === 10 || digits.length === 11) return `55${digits}`;
  if (digits.length === 8 || digits.length === 9) return `5548${digits}`;
  return digits;
}

function stripAccents(v) {
  return String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

function formatAddress(tags) {
  if (tags['addr:full']) return tags['addr:full'];
  const street = [tags['addr:street'], tags['addr:housenumber']].filter(Boolean).join(', ');
  const bairro = tags['addr:suburb'] || '';
  const cityState = [tags['addr:city'] || 'São José', tags['addr:state'] || 'SC'].filter(Boolean).join(' - ');
  return [street, bairro, cityState].filter(Boolean).join(' • ') || 'São José - SC';
}

async function resolveSaoJoseAreaId() {
  const res = await fetch(
    'https://nominatim.openstreetmap.org/search?city=S%C3%A3o+Jos%C3%A9&state=SC&country=Brazil&format=jsonv2&limit=5&addressdetails=1',
    { headers: { 'User-Agent': USER_AGENT, 'Accept-Language': 'pt-BR,pt;q=0.9' }, signal: AbortSignal.timeout(12000) }
  );
  if (!res.ok) throw new Error(`Nominatim HTTP ${res.status}`);
  const items = await res.json();
  const rel = items.find((i) => i.osm_type === 'relation' && Number(i.osm_id) > 0);
  if (rel) return { areaId: 3600000000 + Number(rel.osm_id), bbox: rel.boundingbox };
  return { areaId: null, bbox: items[0]?.boundingbox || null };
}

async function queryNominatimPetShops() {
  const queries = [
    'pet shop São José SC',
    'petshop São José SC',
    'pet São José SC',
    'banho e tosa São José SC',
    'ração São José SC',
    'clinica veterinaria São José SC',
    'veterinario São José SC',
    'agropecuaria São José SC',
    'cobasi São José SC',
  ];
  const collected = [];
  for (const q of queries) {
    try {
      const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}&countrycodes=br&format=jsonv2&addressdetails=1&extratags=1&limit=25`;
      const r = await fetch(url, {
        headers: { 'User-Agent': USER_AGENT, 'Accept-Language': 'pt-BR,pt;q=0.9' },
        signal: AbortSignal.timeout(10000),
      });
      if (!r.ok) continue;
      const items = await r.json();
      for (const item of items) {
        const addr = item.address || {};
        const city = stripAccents(addr.city || addr.town || addr.municipality || item.display_name || '');
        const state = stripAccents(addr.state_code || addr.state || item.display_name || '');
        if (!city.includes('sao jose') || (!state.includes('sc') && !state.includes('santa catarina'))) continue;
        const extra = item.extratags || {};
        const name = String(item.name || '').trim() || String(item.display_name || '').split(',')[0].trim();
        if (!name) continue;
        collected.push({
          type: item.osm_type || 'node',
          id: item.osm_id,
          lat: Number(item.lat),
          lon: Number(item.lon),
          tags: {
            name,
            shop: extra.shop || (item.type === 'pet' ? 'pet' : undefined),
            amenity: extra.amenity || (item.type === 'veterinary' ? 'veterinary' : undefined),
            phone: extra.phone || extra['contact:phone'] || extra['contact:whatsapp'] || extra['contact:mobile'],
            website: extra.website || extra['contact:website'] || extra.url,
            email: extra.email || extra['contact:email'],
            opening_hours: extra.opening_hours,
            'contact:instagram': extra['contact:instagram'] || extra.instagram,
            'addr:street': addr.road,
            'addr:housenumber': addr.house_number,
            'addr:suburb': addr.suburb || addr.neighbourhood,
            'addr:city': addr.city || addr.town || 'São José',
            'addr:state': 'SC',
            'addr:full': item.display_name,
          },
        });
      }
    } catch {
      // continue
    }
  }
  return collected;
}

async function queryOverpassPetShops(areaInfo) {
  let query;
  if (areaInfo.areaId) {
    query = `[out:json][timeout:15];\narea(${areaInfo.areaId})->.searchArea;\n(\n  nwr["shop"="pet"]["name"](area.searchArea);\n  nwr["shop"="pet_grooming"]["name"](area.searchArea);\n  nwr["amenity"="veterinary"]["name"](area.searchArea);\n);\nout center 60;`;
  } else {
    const [south, north, west, east] = areaInfo.bbox.map(Number);
    const bbox = `${south},${west},${north},${east}`;
    query = `[out:json][timeout:15];\n(\n  nwr["shop"="pet"]["name"](${bbox});\n  nwr["shop"="pet_grooming"]["name"](${bbox});\n  nwr["amenity"="veterinary"]["name"](${bbox});\n);\nout center 60;`;
  }

  let data = null;
  let usedEndpoint = null;
  const errors = [];
  for (const endpoint of OVERPASS_ENDPOINTS) {
    try {
      const r = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8', 'User-Agent': USER_AGENT },
        body: `data=${encodeURIComponent(query)}`,
        signal: AbortSignal.timeout(18000),
      });
      if (r.ok) {
        data = await r.json();
        usedEndpoint = endpoint;
        break;
      }
      const errText = await r.text().catch(() => '');
      errors.push(`${endpoint} -> HTTP ${r.status}: ${errText.slice(0, 120)}`);
    } catch (err) {
      errors.push(`${endpoint} -> ${err?.message || err}`);
    }
  }
  return {
    elements: data?.elements || [],
    endpoint: usedEndpoint || 'nominatim.openstreetmap.org',
    overpassErrors: errors,
    query,
  };
}

async function crawlSiteForExtras(url) {
  if (!url) return {};
  const normalized = url.startsWith('http') ? url : `https://${url}`;
  try {
    const res = await fetch(normalized, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; WooTechProspectingBot/1.0)', Accept: 'text/html' },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return {};
    const html = (await res.text()).slice(0, 350 * 1024);
    const cnpjMatch = html.match(/\b\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}\b/);
    const emailMatches = html.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g) || [];
    const phoneMatches = html.match(/(?:\(?48\)?\s*)?(?:9\s*)?\d{4}[-\s]?\d{4}/g) || [];
    return {
      cnpj: cnpjMatch ? cnpjMatch[0].replace(/\D/g, '') : undefined,
      email: emailMatches.find((e) => !e.includes('sentry') && !e.includes('wixpress') && !e.endsWith('.png')),
      phone: phoneMatches[0],
    };
  } catch {
    return {};
  }
}

async function enrichCnpj(cnpj) {
  if (!cnpj || cnpj.length !== 14) return null;
  try {
    const res = await fetch(`https://publica.cnpj.ws/cnpj/${cnpj}`, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(8000),
    });
    if (res.ok) {
      const d = await res.json();
      const est = d.estabelecimento || {};
      return {
        provider: 'CNPJ.ws',
        razaoSocial: d.razao_social,
        nomeFantasia: est.nome_fantasia,
        situacao: est.situacao_cadastral,
        cnae: est.atividade_principal?.id,
        cnaeDesc: est.atividade_principal?.descricao,
        socios: (d.socios || []).map((s) => ({ nome: s.nome, qualificacao: s.qualificacao_socio?.descricao })),
      };
    }
  } catch {
    // fallback BrasilAPI
  }
  try {
    const res = await fetch(`https://brasilapi.com.br/api/cnpj/v1/${cnpj}`, { signal: AbortSignal.timeout(8000) });
    if (res.ok) {
      const d = await res.json();
      return {
        provider: 'BrasilAPI',
        razaoSocial: d.razao_social,
        nomeFantasia: d.nome_fantasia,
        situacao: d.descricao_situacao_cadastral,
        cnae: d.cnae_fiscal ? String(d.cnae_fiscal) : undefined,
        cnaeDesc: d.cnae_fiscal_descricao,
        socios: (d.qsa || []).map((s) => ({ nome: s.nome_socio, qualificacao: s.qualificacao_socio })),
      };
    }
  } catch {
    // ignore
  }
  return null;
}

async function main() {
  const area = await resolveSaoJoseAreaId();
  const [{ elements: ovElements, endpoint, overpassErrors, query }, nomElements] = await Promise.all([
    queryOverpassPetShops(area),
    queryNominatimPetShops(),
  ]);
  const elements = [...ovElements, ...nomElements];
  if (elements.length === 0) {
    throw new Error(`Nenhum estabelecimento retornado. Erros Overpass:\n${(overpassErrors || []).join('\n')}`);
  }

  const seen = new Set();
  const candidates = [];

  for (const el of elements) {
    const tags = el.tags || {};
    const name = String(tags.name || '').trim();
    if (!name) continue;

    // Exclude entries explicitly tagged in a neighboring city
    const addrCity = stripAccents(tags['addr:city'] || '');
    if (addrCity && !addrCity.includes('sao jose')) continue;

    // Ensure the establishment is actually pet/vet/agro/pet-supply related
    const isPetCategory =
      tags.shop === 'pet' ||
      tags.shop === 'pet_grooming' ||
      tags.amenity === 'veterinary' ||
      /\bpet\b|petshop|vet|agro|racao|bicho|cao|gato|banho|tosa|cobasi|animal/.test(stripAccents(name));
    if (!isPetCategory) continue;

    const dedupeKey = stripAccents(name).replace(/[^a-z0-9]/g, '');
    if (!dedupeKey || seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    const center = el.center || {};
    const lat = typeof el.lat === 'number' ? el.lat : center.lat;
    const lng = typeof el.lon === 'number' ? el.lon : center.lon;
    const phone = tags.phone || tags['contact:phone'] || tags['contact:whatsapp'] || tags['contact:mobile'] || undefined;
    const website = tags.website || tags['contact:website'] || tags.url || undefined;
    const email = tags.email || tags['contact:email'] || undefined;
    const openingHours = tags.opening_hours || undefined;
    const instagram = tags['contact:instagram'] || tags.instagram || undefined;
    const category = tags.shop === 'pet_grooming'
      ? 'Banho e Tosa / Pet Grooming'
      : tags.amenity === 'veterinary'
        ? 'Clínica Veterinária & Pet Shop'
        : 'Pet Shop';

    const score = (phone ? 4 : 0) + (website ? 3 : 0) + (openingHours ? 2 : 0) + (tags['addr:street'] ? 2 : 0) + (email ? 1 : 0) + (tags.shop === 'pet' ? 1 : 0);

    candidates.push({
      osmId: `${el.type || 'node'}-${el.id}`,
      name,
      category,
      address: formatAddress(tags),
      bairro: tags['addr:suburb'] || undefined,
      phone,
      website,
      email,
      openingHours,
      instagram,
      lat,
      lng,
      osmUrl: lat && lng ? `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=18/${lat}/${lng}` : undefined,
      googleMapsSearchUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${name}, São José - SC`)}`,
      linkedinSearchUrl: `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(`${name} sócio proprietário`)}`,
      cnpjTodaySearchUrl: `https://cnpj.today/pesquisar?q=${encodeURIComponent(`${name} São José SC`)}`,
      score,
    });
  }

  candidates.sort((a, b) => b.score - a.score);
  const top10 = candidates.slice(0, 10);

  // Enrich websites + CNPJ.ws/BrasilAPI (bounded to top 10)
  for (const item of top10) {
    if (item.website) {
      const extras = await crawlSiteForExtras(item.website);
      if (!item.phone && extras.phone) item.phone = extras.phone;
      if (!item.email && extras.email) item.email = extras.email;
      if (extras.cnpj) {
        item.cnpj = extras.cnpj;
        item.cnpjInfo = await enrichCnpj(extras.cnpj);
      }
    }
    item.phoneNormalized = normalizePhoneBr(item.phone);
  }

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    { auth: { autoRefreshToken: false, persistSession: false } }
  );

  // Find active accounts (attach to first active/primary account, or check all accounts if small)
  const { data: accounts, error: accErr } = await supabase
    .from('accounts')
    .select('id, name, created_at')
    .order('created_at', { ascending: true });

  if (accErr || !accounts?.length) {
    throw new Error(`Falha ao localizar conta no Supabase: ${accErr?.message || 'nenhuma conta'}`);
  }

  const listName = 'Pet Shops — São José / SC (Top 10)';
  const savedResults = [];

  for (const account of accounts) {
    const { data: existingList } = await supabase
      .from('prospecting_lists')
      .select('id')
      .eq('account_id', account.id)
      .eq('name', listName)
      .maybeSingle();

    const listPayload = {
      account_id: account.id,
      name: listName,
      description: 'Pesquisa real de 10 Pet Shops em São José/SC gerada via Overpass API (OpenStreetMap), enriquecida com crawler de sites, CNPJ.ws/BrasilAPI e links de Google Maps, LinkedIn e CNPJ.Today.',
      search_type: 'maps',
      provider_used: 'openstreetmap',
      last_run_at: new Date().toISOString(),
      leads_count: top10.length,
      filters: {
        query: 'pet shop',
        city: 'São José',
        state: 'SC',
        provider: 'openstreetmap',
        cnaes: ['4789004', '9609208', '7500100'],
        tools: ['Overpass API (drolbr)', 'CNPJ.ws', 'CNPJ.Today', 'Google Maps', 'LinkedIn'],
        overpassQuery: query,
      },
    };

    let listId;
    if (existingList) {
      await supabase.from('prospecting_lists').update(listPayload).eq('id', existingList.id);
      listId = existingList.id;
    } else {
      const { data: insertedList, error: insErr } = await supabase
        .from('prospecting_lists')
        .insert(listPayload)
        .select('id')
        .single();
      if (insErr) throw insErr;
      listId = insertedList.id;
    }

    // Remove previous entries from this exact saved list so re-running stays clean
    await supabase
      .from('prospecting_leads')
      .delete()
      .eq('account_id', account.id)
      .eq('list_id', listId);

    for (const item of top10) {
      const leadRow = {
        account_id: account.id,
        list_id: listId,
        name: item.name,
        trade_name: item.cnpjInfo?.nomeFantasia || item.name,
        legal_name: item.cnpjInfo?.razaoSocial || null,
        cnpj: item.cnpj || null,
        phone: item.phone || null,
        phone_normalized: item.phoneNormalized || null,
        email: item.email || null,
        website: item.website || null,
        city: 'São José',
        state: 'SC',
        address: item.address,
        cnae_principal: item.cnpjInfo?.cnae || '4789004',
        registration_status: item.cnpjInfo?.situacao || null,
        google_maps_url: item.googleMapsSearchUrl,
        linkedin_company_url: item.linkedinSearchUrl,
        decision_maker_name: item.cnpjInfo?.socios?.[0]?.nome || null,
        decision_maker_title: item.cnpjInfo?.socios?.[0]?.qualificacao || null,
        source: 'openstreetmap',
        status: 'new',
        tags: ['Pet Shop', 'São José - SC', 'Overpass OSM'],
        source_metadata: {
          provider: 'openstreetmap',
          overpassEndpoint: endpoint,
          osmId: item.osmId,
          osmUrl: item.osmUrl,
          openingHours: item.openingHours || null,
          instagram: item.instagram || null,
          category: item.category,
          cnpjTodayUrl: item.cnpjTodaySearchUrl,
          cnpjProvider: item.cnpjInfo?.provider || null,
        },
      };

      if (leadRow.cnpj) {
        const { error: upErr } = await supabase
          .from('prospecting_leads')
          .upsert(leadRow, { onConflict: 'account_id,cnpj', ignoreDuplicates: false });
        if (upErr) throw upErr;
      } else {
        const { error: inErr } = await supabase.from('prospecting_leads').insert(leadRow);
        if (inErr) throw inErr;
      }
    }

    savedResults.push({ accountId: account.id, accountName: account.name, listId, count: top10.length });
  }

  console.log(
    JSON.stringify(
      {
        endpoint,
        totalCandidatesFound: candidates.length,
        savedAccounts: savedResults,
        top10,
      },
      null,
      2
    )
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
