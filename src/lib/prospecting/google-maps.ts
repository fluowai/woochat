import { getTenantIntegrationCredentials } from '@/lib/integrations/tenant-integrations';
import { ProspectingError } from './errors';
import { searchMinhaReceitaRadar } from './radar-service';

export type MapsSearchProvider =
  | 'auto'
  | 'garimpo_rastro'
  | 'gosom'
  | 'scraper_kit'
  | 'serper'
  | 'openstreetmap'
  | 'google_places';

export type ResolvedMapsProvider = Exclude<MapsSearchProvider, 'auto'>;

export interface PlaceSearchResult {
  placeId: string;
  name: string;
  address: string;
  phone?: string;
  website?: string;
  email?: string;
  cnpj?: string;
  openingHours?: string;
  instagram?: string;
  rating?: number;
  totalRatings?: number;
  types?: string[];
  lat?: number;
  lng?: number;
  mapsUrl?: string;
  source?: ResolvedMapsProvider;
}

export interface SearchPlacesOptions {
  query: string;
  city?: string;
  state?: string;
  radiusMeters?: number;
  provider?: MapsSearchProvider;
}

export interface SearchPlacesResponse {
  places: PlaceSearchResult[];
  nextPageToken?: string;
  providerUsed: ResolvedMapsProvider;
  notice?: string;
  overpassQuery?: string;
}

/**
 * Busca pelo Rastro, motor de navegador do Garimpo.
 * O Rastro fica isolado como serviço porque mantém um perfil Chromium,
 * fila de execução e controle de CAPTCHA/limite por hora.
 */
export async function searchViaGarimpoRastro(
  options: SearchPlacesOptions,
  config: { baseUrl: string; token: string }
): Promise<SearchPlacesResponse> {
  const baseUrl = config.baseUrl.replace(/\/+$/, '');
  if (!baseUrl || !config.token) {
    throw new ProspectingError(
      'O motor Rastro do Garimpo não está configurado. Defina RASTRO_URL e RASTRO_TOKEN.',
      503
    );
  }

  const cidade = [options.city, options.state].filter(Boolean).join(' - ');
  if (!cidade) {
    throw new ProspectingError('Informe a cidade e o estado para usar o motor Rastro.', 400);
  }

  const endpoint = `${baseUrl}${options.query.trim() ? '/buscar' : '/vizinhos'}`;
  const body = options.query.trim()
    ? { nome: options.query.trim(), cidade }
    : { tipo: options.query.trim(), cidade, limite: 20 };

  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-rastro-token': config.token,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(100_000),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    throw new ProspectingError(`Não foi possível conectar ao Rastro do Garimpo: ${message}`, 502);
  }

  const payload = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) {
    const reason = String(payload.detalhe || payload.motivo || `HTTP ${response.status}`);
    const status = response.status === 429 ? 429 : response.status === 503 ? 503 : 502;
    throw new ProspectingError(`O Rastro do Garimpo não concluiu a busca: ${reason}.`, status);
  }

  const places = (Array.isArray(payload.lugares) ? payload.lugares : [])
    .map((item, index) => {
      const place = (item || {}) as Record<string, unknown>;
      const name = String(place.nome || '').trim();
      if (!name) return null;
      const rating = Number(place.nota);
      const reviews = Number(place.totalAvaliacoes);
      return {
        placeId: String(place.placeId || `garimpo-rastro-${index}`),
        name,
        address: String(place.endereco || '').trim(),
        phone: String(place.telefone || '').trim() || undefined,
        website: String(place.site || '').trim() || undefined,
        rating: Number.isFinite(rating) && rating > 0 ? rating : undefined,
        totalRatings: Number.isFinite(reviews) && reviews > 0 ? reviews : undefined,
        types: String(place.categoria || '').trim() ? [String(place.categoria).trim()] : [],
        mapsUrl: String(place.linkMaps || '').trim() || undefined,
        source: 'garimpo_rastro' as const,
      };
    })
    .filter((place): place is NonNullable<typeof place> => place !== null);

  return { places, providerUsed: 'garimpo_rastro' };
}

interface OsmTagRule {
  keywords: string[];
  filters: string[];
}

const OSM_CATEGORY_RULES: OsmTagRule[] = [
  {
    keywords: ['padaria', 'panificadora', 'confeitaria', 'bakery', 'pao'],
    filters: ['["shop"="bakery"]', '["amenity"="cafe"]'],
  },
  {
    keywords: ['restaurante', 'pizzaria', 'hamburgueria', 'churrascaria', 'lanchonete', 'comida', 'bistro'],
    filters: ['["amenity"~"restaurant|fast_food|cafe"]'],
  },
  {
    keywords: ['cafe', 'cafeteria', 'doceria'],
    filters: ['["amenity"="cafe"]', '["shop"~"bakery|confectionery|pastry"]'],
  },
  {
    keywords: ['bar', 'pub', 'cervejaria', 'boteco'],
    filters: ['["amenity"~"bar|pub"]'],
  },
  {
    keywords: ['farmacia', 'drogaria', 'pharmacy'],
    filters: ['["amenity"="pharmacy"]', '["shop"="chemist"]'],
  },
  {
    keywords: ['dentista', 'odonto', 'odontologia', 'ortodontia'],
    filters: ['["amenity"="dentist"]', '["healthcare"="dentist"]'],
  },
  {
    keywords: ['clinica', 'medico', 'medica', 'consultorio', 'hospital', 'laboratorio', 'saude'],
    filters: ['["amenity"~"clinic|doctors|hospital"]', '["healthcare"]'],
  },
  {
    keywords: ['veterinaria', 'veterinario', 'pet', 'petshop', 'pet shop', 'racao', 'banho e tosa'],
    filters: ['["shop"="pet"]', '["shop"="pet_grooming"]', '["amenity"="veterinary"]'],
  },
  {
    keywords: ['academia', 'crossfit', 'pilates', 'fitness', 'musculacao'],
    filters: ['["leisure"="fitness_centre"]', '["sport"="fitness"]'],
  },
  {
    keywords: ['supermercado', 'mercado', 'mercearia', 'hortifruti', 'atacado'],
    filters: ['["shop"~"supermarket|convenience|grocery|greengrocer"]'],
  },
  {
    keywords: ['advocacia', 'advogado', 'juridico'],
    filters: ['["office"="lawyer"]'],
  },
  {
    keywords: ['contabilidade', 'contador', 'contabil'],
    filters: ['["office"="accountant"]'],
  },
  {
    keywords: ['imobiliaria', 'imoveis', 'corretor'],
    filters: ['["office"="estate_agent"]'],
  },
  {
    keywords: ['salao', 'barbearia', 'cabeleireiro', 'estetica', 'beleza', 'manicure'],
    filters: ['["shop"~"hairdresser|beauty"]'],
  },
  {
    keywords: ['oficina', 'mecanica', 'autopecas', 'funilaria', 'borracharia'],
    filters: ['["shop"~"car_repair|car_parts|tyres"]'],
  },
  {
    keywords: ['hotel', 'pousada', 'hostel', 'hospedagem'],
    filters: ['["tourism"~"hotel|guest_house|hostel|motel"]'],
  },
  {
    keywords: ['escola', 'colegio', 'faculdade', 'curso', 'ensino'],
    filters: ['["amenity"~"school|college|university|language_school"]'],
  },
  {
    keywords: ['otica', 'oculos'],
    filters: ['["shop"="optician"]'],
  },
  {
    keywords: ['loja', 'roupa', 'moda', 'calcado', 'vestuario'],
    filters: ['["shop"~"clothes|shoes|boutique|fashion"]'],
  },
  {
    keywords: ['construcao', 'ferragem', 'eletrica', 'hidraulica', 'material'],
    filters: ['["shop"~"hardware|doityourself|trade"]'],
  },
];

const GENERIC_QUERY_STOPWORDS = new Set([
  'em', 'de', 'da', 'do', 'das', 'dos', 'para', 'com', 'e', 'na', 'no', 'nas', 'nos',
  'shop', 'store', 'loja', 'lojas', 'casa', 'centro', 'clinica', 'studio', 'espaco',
  'grupo', 'servico', 'servicos', 'comercio',
]);

const BR_STATE_NAME_BY_UF: Record<string, string> = {
  ac: 'acre',
  al: 'alagoas',
  ap: 'amapa',
  am: 'amazonas',
  ba: 'bahia',
  ce: 'ceara',
  df: 'distrito federal',
  es: 'espirito santo',
  go: 'goias',
  ma: 'maranhao',
  mt: 'mato grosso',
  ms: 'mato grosso do sul',
  mg: 'minas gerais',
  pa: 'para',
  pb: 'paraiba',
  pr: 'parana',
  pe: 'pernambuco',
  pi: 'piaui',
  rj: 'rio de janeiro',
  rn: 'rio grande do norte',
  rs: 'rio grande do sul',
  ro: 'rondonia',
  rr: 'roraima',
  sc: 'santa catarina',
  sp: 'sao paulo',
  se: 'sergipe',
  to: 'tocantins',
};

const BR_UF_BY_STATE_NAME: Record<string, string> = Object.fromEntries(
  Object.entries(BR_STATE_NAME_BY_UF).map(([uf, name]) => [name, uf])
);

function getStateAliases(stateNormalized: string): string[] {
  if (!stateNormalized) return [];
  if (BR_STATE_NAME_BY_UF[stateNormalized]) {
    return [BR_STATE_NAME_BY_UF[stateNormalized]];
  }
  if (BR_UF_BY_STATE_NAME[stateNormalized]) {
    return [BR_UF_BY_STATE_NAME[stateNormalized]];
  }
  return [];
}

function stripAccents(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

function escapeOverpassRegex(value: string): string {
  return value.replace(/[\\^$.*+?()[\]{}|"]/g, '\\$&');
}

function extractOsmTagFilters(query: string): string[] {
  const normalized = stripAccents(query);
  const tokens = normalized.split(/\s+/).filter((t) => t.length >= 3);
  const matched = new Set<string>();

  // "pizzaria" is a specific intent. Do not broaden it to every restaurant
  // in the city, otherwise the free provider returns unrelated businesses.
  if (normalized.includes('pizza')) {
    return [
      '["name"~"pizza|pizzaria",i]',
      '["cuisine"~"pizza",i]',
    ];
  }

  for (const rule of OSM_CATEGORY_RULES) {
    if (rule.keywords.some((kw) => normalized.includes(kw))) {
      for (const f of rule.filters) matched.add(f);
    }
  }

  if (
    normalized.includes('pet shop') ||
    normalized.includes('petshop') ||
    normalized.includes('banho e tosa') ||
    tokens.includes('pet')
  ) {
    matched.add('["shop"]["name"~"pet|agrovet|banho.*tosa|racao|ração",i]');
    return Array.from(matched);
  }

  // Include name/brand text match only for non-generic tokens inside the city area
  const meaningfulTokens = tokens.filter((t) => !GENERIC_QUERY_STOPWORDS.has(t));
  if (meaningfulTokens.length > 0) {
    const pattern = meaningfulTokens.map(escapeOverpassRegex).join('|');
    matched.add(`["name"~"${pattern}",i]`);
  }

  if (matched.size === 0 && tokens.length > 0) {
    const pattern = tokens.map(escapeOverpassRegex).join('|');
    matched.add(`["name"~"${pattern}",i]`);
  }

  return Array.from(matched);
}

function normalizedLocation(value: string): string {
  return stripAccents(value).replace(/[^a-z0-9]+/g, ' ').trim();
}

function stripLeadingEntityName(displayName: string, entityName?: string): string {
  const parts = String(displayName || '')
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length <= 1) return displayName;
  const firstNorm = normalizedLocation(parts[0]);
  const entityNorm = normalizedLocation(entityName || '');
  if (entityNorm && (firstNorm === entityNorm || firstNorm.includes(entityNorm))) {
    return parts.slice(1).join(', ');
  }
  return displayName;
}

function matchesRequestedLocation(
  item: Record<string, unknown>,
  city?: string,
  state?: string
): boolean {
  const address = (item.address as Record<string, unknown> | undefined) || {};
  const structuredCity = normalizedLocation(
    [
      address.city,
      address.town,
      address.village,
      address.municipality,
      address.city_district,
    ]
      .filter(Boolean)
      .join(' ')
  );
  const isoState =
    typeof address['ISO3166-2-lvl4'] === 'string'
      ? address['ISO3166-2-lvl4'].replace(/^BR-/i, '')
      : '';
  const structuredState = normalizedLocation(
    [address.state, address.state_code, isoState].filter(Boolean).join(' ')
  );
  const fallbackLocation = normalizedLocation(
    stripLeadingEntityName(String(item.display_name || ''), String(item.name || ''))
  );

  const wantedCity = normalizedLocation(city || '');
  const wantedState = normalizedLocation(state || '');
  const aliases = getStateAliases(wantedState);

  const cityHaystack = structuredCity || fallbackLocation;
  const stateHaystack = structuredState || fallbackLocation;

  const cityOk = !wantedCity || cityHaystack.includes(wantedCity);
  const stateOk =
    !wantedState ||
    stateHaystack.includes(wantedState) ||
    aliases.some((alias) => stateHaystack.includes(alias));
  return cityOk && stateOk;
}

function formatNominatimAddress(
  item: Record<string, unknown>,
  fallbackCity?: string,
  fallbackState?: string
): string {
  const addr = (item.address as Record<string, unknown> | undefined) || {};
  const street = [addr.road || addr.street, addr.house_number].filter(Boolean).join(', ');
  const suburb = String(addr.suburb || addr.neighbourhood || addr.quarter || '').trim();
  const cityName = String(addr.city || addr.town || addr.village || addr.municipality || fallbackCity || '').trim();
  const stateName = String(addr.state_code || addr.state || fallbackState || '').trim();
  const cityState = [cityName, stateName].filter(Boolean).join(' - ');
  const postcode = String(addr.postcode || '').trim();
  const structured = [street, suburb, cityState, postcode].filter(Boolean).join(' • ');
  if (structured) return structured;
  return stripLeadingEntityName(String(item.display_name || ''), String(item.name || ''));
}

function matchesRequestedCategory(
  item: Record<string, unknown>,
  query: string
): boolean {
  const normalizedQuery = stripAccents(query);
  const extra = (item.extratags as Record<string, string> | undefined) || {};
  const haystack = stripAccents(
    [item.name, item.type, item.class, extra.cuisine, extra.amenity, extra.shop, item.display_name]
      .filter(Boolean)
      .join(' ')
  );

  if (normalizedQuery.includes('pizza')) {
    return haystack.includes('pizza') || haystack.includes('pizzaria');
  }

  if (normalizedQuery.includes('pet shop') || normalizedQuery.includes('petshop')) {
    return (
      extra.shop === 'pet' ||
      extra.shop === 'pet_grooming' ||
      extra.amenity === 'veterinary' ||
      /\bpet\b|petshop|veterin|agrovet|banho|tosa|racao|animal|cao|gato|bicho/.test(haystack)
    );
  }

  return true;
}

function filterPlacesByRequestedLocation(
  response: SearchPlacesResponse,
  options: SearchPlacesOptions
): SearchPlacesResponse {
  if (!options.city && !options.state) return response;
  const city = normalizedLocation(options.city || '');
  const state = normalizedLocation(options.state || '');
  const aliases = getStateAliases(state);
  const places = response.places.filter((place) => {
    const cleanedAddr = stripLeadingEntityName(place.address, place.name);
    const address = normalizedLocation(cleanedAddr);
    const cityOk = !city || address.includes(city);
    const stateOk = !state || address.includes(state) || aliases.some((alias) => address.includes(alias));
    return cityOk && stateOk;
  });
  return { ...response, places };
}

/**
 * Parse RFC-4180 CSV text (supporting quoted fields with commas/newlines) into row objects.
 */
export function parseGosomCsv(csvText: string): Array<Record<string, string>> {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i++) {
    const ch = csvText[i];
    const next = csvText[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentField += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentField += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      currentRow.push(currentField);
      currentField = '';
    } else if (ch === '\r' && next === '\n') {
      currentRow.push(currentField);
      rows.push(currentRow);
      currentRow = [];
      currentField = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      currentRow.push(currentField);
      rows.push(currentRow);
      currentRow = [];
      currentField = '';
    } else {
      currentField += ch;
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField);
    rows.push(currentRow);
  }

  if (rows.length < 2) return [];
  const headers = rows[0].map((h) => h.trim());
  const records: Array<Record<string, string>> = [];

  for (let r = 1; r < rows.length; r++) {
    const row = rows[r];
    if (row.length === 1 && row[0].trim() === '') continue;
    const rec: Record<string, string> = {};
    headers.forEach((h, idx) => {
      if (h) rec[h] = (row[idx] ?? '').trim();
    });
    records.push(rec);
  }

  return records;
}

function mapGosomRecord(
  item: Record<string, unknown>,
  index: number,
  sourceOverride: ResolvedMapsProvider = 'gosom'
): PlaceSearchResult | null {
  const name = String(item.title || item.name || '').trim();
  if (!name) return null;

  const latVal = Number(item.latitude ?? item.lat);
  const lngVal = Number(item.longitude ?? item.lng ?? item.lon);
  const ratingVal = Number(item.review_rating ?? item.totalScore ?? item.rating);
  const ratingsCount = Number(item.review_count ?? item.reviewsCount ?? item.totalRatings);
  const emailsRaw = String(item.emails || item.email || '').trim();
  const firstEmail = emailsRaw
    .split(/[,;\s]+/)
    .map((e) => e.trim())
    .find((e) => e.includes('@'));

  const category = String(item.category || item.categoryName || '').trim();

  return {
    placeId: String(item.place_id || item.placeId || item.cid || item.data_id || `${sourceOverride}-${index}`),
    name,
    address: String(item.address || item.complete_address || '').trim(),
    phone: String(item.phone || item.phone_number || '').trim() || undefined,
    website: String(item.website || item.website_url || '').trim() || undefined,
    email: firstEmail || undefined,
    rating: Number.isFinite(ratingVal) && ratingVal > 0 ? ratingVal : undefined,
    totalRatings: Number.isFinite(ratingsCount) && ratingsCount > 0 ? ratingsCount : undefined,
    types: category ? [category] : [],
    lat: Number.isFinite(latVal) && latVal !== 0 ? latVal : undefined,
    lng: Number.isFinite(lngVal) && lngVal !== 0 ? lngVal : undefined,
    mapsUrl: String(item.link || item.url || '').trim() || undefined,
    source: sourceOverride,
  };
}

/**
 * Search Google Maps via self-hosted `gosom/google-maps-scraper` REST API.
 */
export async function searchViaGosomScraper(
  options: SearchPlacesOptions,
  config: { baseUrl: string; apiKey?: string }
): Promise<SearchPlacesResponse> {
  const baseUrl = config.baseUrl.replace(/\/+$/, '');
  if (!baseUrl) {
    throw new ProspectingError(
      'URL do servidor Google Maps Scraper (gosom) não configurada. Informe a URL em Configurações > Central de Integrações.',
      400
    );
  }

  const keyword = [options.query, options.city, options.state, 'Brasil'].filter(Boolean).join(' ');
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (config.apiKey) {
    headers['X-API-Key'] = config.apiKey;
  }

  let createRes: Response;
  try {
    createRes = await fetch(`${baseUrl}/api/v1/jobs`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        name: `woochat-${Date.now()}`,
        keywords: [keyword],
        lang: 'pt',
        depth: 1,
        max_time: 50,
      }),
      signal: AbortSignal.timeout(10000),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new ProspectingError(
      `Não foi possível conectar ao Google Maps Scraper em ${baseUrl}: ${msg}`,
      502
    );
  }

  if (!createRes.ok) {
    const errText = await createRes.text().catch(() => '');
    throw new ProspectingError(
      `Google Maps Scraper (${baseUrl}) retornou HTTP ${createRes.status}${errText ? `: ${errText.slice(0, 160)}` : ''}`,
      502
    );
  }

  const created = (await createRes.json().catch(() => ({}))) as Record<string, unknown>;
  const jobId = String(created.id || created.job_id || (created.data as Record<string, unknown> | undefined)?.id || '');
  if (!jobId) {
    throw new ProspectingError('Resposta inesperada do Google Maps Scraper ao criar job (ID ausente).', 502);
  }

  // Poll job until finished (up to ~40 seconds)
  let jobData: Record<string, unknown> = {};
  let completed = false;
  for (let attempt = 0; attempt < 26; attempt++) {
    await new Promise((r) => setTimeout(r, 1500));
    const statusRes = await fetch(`${baseUrl}/api/v1/jobs/${encodeURIComponent(jobId)}`, {
      headers: config.apiKey ? { 'X-API-Key': config.apiKey } : {},
      signal: AbortSignal.timeout(8000),
    });
    if (!statusRes.ok) continue;

    jobData = (await statusRes.json().catch(() => ({}))) as Record<string, unknown>;
    const status = String(jobData.status || jobData.state || '').toLowerCase();
    if (status === 'ok' || status === 'completed' || status === 'done' || status === 'finished') {
      completed = true;
      break;
    }
    if (status === 'failed' || status === 'error') {
      throw new ProspectingError(
        `O job no Google Maps Scraper falhou: ${String(jobData.error || 'Erro desconhecido')}`,
        502
      );
    }
  }

  if (!completed) {
    throw new ProspectingError(
      'A extração no Google Maps Scraper excedeu o tempo limite da requisição. Tente refinar a cidade/nicho.',
      504
    );
  }

  // Check if job JSON already includes results array
  const inlineResults = (jobData.results || jobData.data) as Array<Record<string, unknown>> | undefined;
  if (Array.isArray(inlineResults) && inlineResults.length > 0) {
    const places = inlineResults
      .map((item, idx) => mapGosomRecord(item, idx))
      .filter((p): p is PlaceSearchResult => p !== null);
    return { places, providerUsed: 'gosom' };
  }

  // Otherwise download CSV from /api/v1/jobs/{id}/download
  const dlRes = await fetch(`${baseUrl}/api/v1/jobs/${encodeURIComponent(jobId)}/download`, {
    headers: config.apiKey ? { 'X-API-Key': config.apiKey } : {},
    signal: AbortSignal.timeout(10000),
  });
  if (!dlRes.ok) {
    throw new ProspectingError(
      `Falha ao baixar resultados do Google Maps Scraper (HTTP ${dlRes.status}).`,
      502
    );
  }

  const rawText = await dlRes.text();
  let places: PlaceSearchResult[] = [];

  if (rawText.trim().startsWith('[') || rawText.trim().startsWith('{')) {
    const parsed = JSON.parse(rawText) as unknown;
    const arr = Array.isArray(parsed)
      ? parsed
      : ((parsed as Record<string, unknown>).results as Array<Record<string, unknown>>) || [];
    places = arr
      .map((item, idx) => mapGosomRecord(item as Record<string, unknown>, idx))
      .filter((p): p is PlaceSearchResult => p !== null);
  } else {
    const csvRows = parseGosomCsv(rawText);
    places = csvRows
      .map((row, idx) => mapGosomRecord(row, idx))
      .filter((p): p is PlaceSearchResult => p !== null);
  }

  return { places, providerUsed: 'gosom' };
}

/**
 * Search Google Maps via self-hosted `mahanaicoach/google-maps-scraper-kit` engine.
 * Supports enriched fields (social links, email addresses, websites).
 */
export async function searchViaScraperKit(
  options: SearchPlacesOptions,
  config: { baseUrl: string; apiKey?: string }
): Promise<SearchPlacesResponse> {
  const baseUrl = config.baseUrl.replace(/\/+$/, '');
  if (!baseUrl) {
    throw new ProspectingError(
      'URL do servidor WooChat Scraper Kit não configurada. Informe a URL em Configurações > Central de Integrações.',
      400
    );
  }

  const keyword = [options.query, options.city, options.state, 'Brasil'].filter(Boolean).join(' ');
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (config.apiKey) {
    headers['X-API-Key'] = config.apiKey;
  }

  let createRes: Response;
  try {
    createRes = await fetch(`${baseUrl}/api/v1/jobs`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        query: keyword,
        city: options.city,
        state: options.state,
        depth: 1,
        grid: false,
      }),
      signal: AbortSignal.timeout(10000),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new ProspectingError(
      `Não foi possível conectar ao motor WooChat Scraper Kit em ${baseUrl}: ${msg}`,
      502
    );
  }

  if (!createRes.ok) {
    const errText = await createRes.text().catch(() => '');
    throw new ProspectingError(
      `WooChat Scraper Kit (${baseUrl}) retornou HTTP ${createRes.status}${errText ? `: ${errText.slice(0, 160)}` : ''}`,
      502
    );
  }

  const created = (await createRes.json().catch(() => ({}))) as Record<string, unknown>;
  const jobId = String(created.id || created.job_id || (created.data as Record<string, unknown> | undefined)?.id || '');
  if (!jobId) {
    throw new ProspectingError('Resposta inesperada do motor WooChat Scraper Kit ao criar job (ID ausente).', 502);
  }

  let jobData: Record<string, unknown> = {};
  let completed = false;
  for (let attempt = 0; attempt < 26; attempt++) {
    await new Promise((r) => setTimeout(r, 1500));
    const statusRes = await fetch(`${baseUrl}/api/v1/jobs/${encodeURIComponent(jobId)}`, {
      headers: config.apiKey ? { 'X-API-Key': config.apiKey } : {},
      signal: AbortSignal.timeout(8000),
    });
    if (!statusRes.ok) continue;

    jobData = (await statusRes.json().catch(() => ({}))) as Record<string, unknown>;
    const status = String(jobData.status || jobData.state || '').toLowerCase();
    if (status === 'ok' || status === 'completed' || status === 'done' || status === 'finished') {
      completed = true;
      break;
    }
    if (status === 'failed' || status === 'error') {
      throw new ProspectingError(
        `O job no WooChat Scraper Kit falhou: ${String(jobData.error || 'Erro desconhecido')}`,
        502
      );
    }
  }

  if (!completed) {
    throw new ProspectingError(
      'A extração no WooChat Scraper Kit excedeu o tempo limite da requisição. Tente refinar a cidade/nicho.',
      504
    );
  }

  const inlineResults = (jobData.results || jobData.data || jobData.places) as Array<Record<string, unknown>> | undefined;
  if (Array.isArray(inlineResults) && inlineResults.length > 0) {
    const places = inlineResults
      .map((item, idx) => mapGosomRecord(item, idx, 'scraper_kit'))
      .filter((p): p is PlaceSearchResult => p !== null);
    return { places, providerUsed: 'scraper_kit' };
  }

  const dlRes = await fetch(`${baseUrl}/api/v1/jobs/${encodeURIComponent(jobId)}/download`, {
    headers: config.apiKey ? { 'X-API-Key': config.apiKey } : {},
    signal: AbortSignal.timeout(10000),
  });
  if (!dlRes.ok) {
    throw new ProspectingError(
      `Falha ao baixar resultados do WooChat Scraper Kit (HTTP ${dlRes.status}).`,
      502
    );
  }

  const rawText = await dlRes.text();
  let places: PlaceSearchResult[] = [];

  if (rawText.trim().startsWith('[') || rawText.trim().startsWith('{')) {
    const parsed = JSON.parse(rawText) as unknown;
    const arr = Array.isArray(parsed)
      ? parsed
      : ((parsed as Record<string, unknown>).results as Array<Record<string, unknown>>) || [];
    places = arr
      .map((item, idx) => mapGosomRecord(item as Record<string, unknown>, idx, 'scraper_kit'))
      .filter((p): p is PlaceSearchResult => p !== null);
  } else {
    const csvRows = parseGosomCsv(rawText);
    places = csvRows
      .map((row, idx) => mapGosomRecord(row, idx, 'scraper_kit'))
      .filter((p): p is PlaceSearchResult => p !== null);
  }

  return { places, providerUsed: 'scraper_kit' };
}

/**
 * Search Google Maps via Serper.dev (`https://google.serper.dev/maps`).
 */
export async function searchViaSerper(
  options: SearchPlacesOptions,
  apiKey: string
): Promise<SearchPlacesResponse> {
  if (!apiKey) {
    throw new ProspectingError(
      'Chave de API do Serper.dev ausente. Cadastre em Configurações > Central de Integrações.',
      400
    );
  }

  const locationParts = [options.city, options.state, 'Brasil'].filter(Boolean);
  const fullQuery = [options.query, ...locationParts].join(' ');

  let res: Response;
  try {
    res = await fetch('https://google.serper.dev/maps', {
      method: 'POST',
      headers: {
        'X-API-KEY': apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        q: fullQuery,
        gl: 'br',
        hl: 'pt-br',
      }),
      signal: AbortSignal.timeout(12000),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new ProspectingError(`Erro ao conectar na API Serper.dev: ${msg}`, 502);
  }

  if (!res.ok) {
    const errJson = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    const msg = String(errJson.message || errJson.error || `HTTP ${res.status}`);
    const status = res.status === 401 || res.status === 403 ? 422 : res.status === 429 ? 429 : 502;
    throw new ProspectingError(`Serper.dev recusou a requisição: ${msg}`, status);
  }

  const data = (await res.json().catch(() => ({}))) as {
    places?: Array<Record<string, unknown>>;
  };

  const places: PlaceSearchResult[] = (data.places || []).map((p, idx) => ({
    placeId: String(p.placeId || p.cid || `serper-${idx}`),
    name: String(p.title || p.name || '').trim(),
    address: String(p.address || '').trim(),
    phone: p.phoneNumber ? String(p.phoneNumber).trim() : undefined,
    website: p.website ? String(p.website).trim() : undefined,
    rating: typeof p.rating === 'number' ? p.rating : undefined,
    totalRatings: typeof p.ratingCount === 'number' ? p.ratingCount : undefined,
    types: p.category ? [String(p.category)] : [],
    lat: typeof p.latitude === 'number' ? p.latitude : undefined,
    lng: typeof p.longitude === 'number' ? p.longitude : undefined,
    mapsUrl: p.cid ? `https://www.google.com/maps?cid=${String(p.cid)}` : undefined,
    source: 'serper',
  }));

  return { places: places.filter((p) => p.name), providerUsed: 'serper' };
}

function formatOsmAddress(tags: Record<string, string>, fallbackCity?: string, fallbackState?: string): string {
  if (tags['addr:full']) return tags['addr:full'];
  const street = [tags['addr:street'], tags['addr:housenumber']].filter(Boolean).join(', ');
  const cityState = [tags['addr:city'] || fallbackCity, tags['addr:state'] || fallbackState]
    .filter(Boolean)
    .join(' - ');
  return [street, tags['addr:suburb'], cityState].filter(Boolean).join(' • ') || 'Endereço não informado no OSM';
}

/**
 * Search local businesses via free OpenStreetMap (Nominatim + Overpass API).
 * Requires zero API keys or external containers.
 * Uses resilient multi-tier fallback:
 * 1. Fast Nominatim POI search with address & extratags.
 * 2. Overpass API bbox query if Nominatim returns few results.
 */
function scorePlaceCompleteness(place: PlaceSearchResult): number {
  return (
    (place.phone ? 3 : 0) +
    (place.website ? 2 : 0) +
    (place.openingHours ? 1 : 0) +
    (place.email ? 1 : 0) +
    (place.address && !place.address.includes('não informado') ? 1 : 0)
  );
}

function mergeOsmPlaces(primary: PlaceSearchResult[], secondary: PlaceSearchResult[]): PlaceSearchResult[] {
  const merged = new Map<string, PlaceSearchResult>();

  const register = (place: PlaceSearchResult) => {
    const normName = stripAccents(place.name).replace(/[^a-z0-9]/g, '');
    if (!normName) return;
    const existing = merged.get(normName);
    if (!existing) {
      merged.set(normName, place);
      return;
    }
    merged.set(normName, {
      ...existing,
      address:
        existing.address && !existing.address.includes('não informado')
          ? existing.address
          : place.address,
      phone: existing.phone || place.phone,
      website: existing.website || place.website,
      email: existing.email || place.email,
      openingHours: existing.openingHours || place.openingHours,
      instagram: existing.instagram || place.instagram,
      lat: existing.lat ?? place.lat,
      lng: existing.lng ?? place.lng,
      mapsUrl: existing.mapsUrl || place.mapsUrl,
      types: existing.types?.length ? existing.types : place.types,
    });
  };

  for (const p of primary) register(p);
  for (const p of secondary) register(p);

  return Array.from(merged.values()).sort(
    (a, b) => scorePlaceCompleteness(b) - scorePlaceCompleteness(a)
  );
}

const QUERY_TO_CNAES: Array<{ keywords: string[]; cnaes: string[] }> = [
  { keywords: ['padaria', 'panificadora', 'confeitaria', 'bakery', 'pao'], cnaes: ['4721102', '1091102'] },
  { keywords: ['restaurante', 'churrascaria', 'bistro', 'pizzaria', 'pizza'], cnaes: ['5611201'] },
  { keywords: ['lanchonete', 'hamburgueria', 'cafe', 'cafeteria', 'doceria'], cnaes: ['5611203'] },
  { keywords: ['farmacia', 'drogaria', 'pharmacy'], cnaes: ['4771701'] },
  { keywords: ['dentista', 'odonto', 'odontologia', 'ortodontia'], cnaes: ['8630504'] },
  { keywords: ['clinica', 'medico', 'medica', 'consultorio', 'saude'], cnaes: ['8630503'] },
  { keywords: ['veterinaria', 'veterinario'], cnaes: ['7500100'] },
  { keywords: ['pet', 'petshop', 'pet shop', 'racao', 'banho e tosa'], cnaes: ['4789004', '9609208'] },
  { keywords: ['academia', 'crossfit', 'pilates', 'fitness'], cnaes: ['9313100'] },
  { keywords: ['supermercado', 'mercado', 'mercearia', 'minimercado'], cnaes: ['4712100'] },
  { keywords: ['advocacia', 'advogado', 'juridico'], cnaes: ['6911701'] },
  { keywords: ['contabilidade', 'contador', 'contabil'], cnaes: ['6920601'] },
  { keywords: ['imobiliaria', 'imoveis', 'corretor'], cnaes: ['6821801'] },
  { keywords: ['salao', 'barbearia', 'cabeleireiro', 'estetica', 'beleza'], cnaes: ['9602501', '9602502'] },
  { keywords: ['oficina', 'mecanica', 'autopecas'], cnaes: ['4520001'] },
  { keywords: ['hotel', 'pousada', 'hostel'], cnaes: ['5510801'] },
  { keywords: ['otica', 'oculos'], cnaes: ['4774100'] },
  { keywords: ['loja', 'roupa', 'moda', 'vestuario'], cnaes: ['4781000'] },
  { keywords: ['construcao', 'ferragem', 'material'], cnaes: ['4744099'] },
];

function mapQueryToCnaes(query: string): string[] {
  const norm = stripAccents(query);
  for (const rule of QUERY_TO_CNAES) {
    if (rule.keywords.some((kw) => norm.includes(kw))) {
      return rule.cnaes;
    }
  }
  return [];
}

function resolveStateAbbrev(rawState?: string): string | undefined {
  const norm = normalizedLocation(rawState || '');
  if (!norm) return undefined;
  if (BR_STATE_NAME_BY_UF[norm]) return norm.toUpperCase();
  if (BR_UF_BY_STATE_NAME[norm]) return BR_UF_BY_STATE_NAME[norm].toUpperCase();
  return undefined;
}

/**
 * Search local businesses via free OpenStreetMap (Nominatim + Overpass API + Photon)
 * with real Receita Federal enrichment fallback when OSM coverage is sparse.
 */
export async function searchViaOpenStreetMap(
  options: SearchPlacesOptions,
  customOverpassUrl?: string
): Promise<SearchPlacesResponse> {
  const userAgent = 'WooChat-Prospecting/1.0 (https://wootech.com.br)';
  const locationParts = [options.query, options.city, options.state, 'Brasil'].filter(Boolean);
  const fullSearchQuery = locationParts.join(' ');
  const nominatimPlaces: PlaceSearchResult[] = [];

  // 1. Fast Nominatim POI Search
  try {
    const nomUrl = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(
      fullSearchQuery
    )}&countrycodes=br&format=jsonv2&addressdetails=1&extratags=1&limit=30`;

    const res = await fetch(nomUrl, {
      headers: { 'User-Agent': userAgent, 'Accept-Language': 'pt-BR,pt;q=0.9' },
      signal: AbortSignal.timeout(7000),
    });

    if (res.ok) {
      const items = (await res.json()) as Array<Record<string, unknown>>;
      if (Array.isArray(items) && items.length > 0) {
        for (let idx = 0; idx < items.length; idx++) {
          const item = items[idx];
          if (!matchesRequestedLocation(item, options.city, options.state)) continue;
          if (!matchesRequestedCategory(item, options.query)) continue;

          const extra = (item.extratags as Record<string, string>) || {};
          const lat = Number(item.lat);
          const lng = Number(item.lon);
          const rawName = String(item.name || '').trim();
          const displayName = String(item.display_name || '').trim();
          const name = rawName || displayName.split(',')[0].trim();
          if (!name) continue;

          nominatimPlaces.push({
            placeId: `osm-${item.osm_type || 'node'}-${item.osm_id || idx}`,
            name,
            address: formatNominatimAddress(item, options.city, options.state),
            phone:
              extra.phone ||
              extra['contact:phone'] ||
              extra['contact:whatsapp'] ||
              extra['contact:mobile'] ||
              undefined,
            website: extra.website || extra['contact:website'] || extra.url || undefined,
            email: extra.email || extra['contact:email'] || undefined,
            openingHours: extra.opening_hours || undefined,
            instagram: extra['contact:instagram'] || extra.instagram || undefined,
            types: item.type ? [String(item.type)] : [],
            lat: Number.isFinite(lat) ? lat : undefined,
            lng: Number.isFinite(lng) ? lng : undefined,
            mapsUrl:
              Number.isFinite(lat) && Number.isFinite(lng)
                ? `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=17/${lat}/${lng}`
                : undefined,
            source: 'openstreetmap',
          });
        }
      }
    }
  } catch {
    // Continue to Overpass / Photon
  }

  // If no city/state is given, return Nominatim results directly
  if (!options.city && !options.state) {
    const sorted = mergeOsmPlaces(nominatimPlaces, []);
    return {
      places: sorted,
      providerUsed: 'openstreetmap',
      notice:
        sorted.length > 0
          ? 'Busca realizada pelo Motor WooChat Instantâneo (OpenStreetMap gratuito).'
          : 'Nenhum resultado encontrado no modo gratuito para esta busca.',
    };
  }

  // 2. Query Overpass API + Photon OSM when Nominatim alone returned fewer than 10 results
  let overpassPlaces: PlaceSearchResult[] = [];
  let photonPlaces: PlaceSearchResult[] = [];
  let receitaPlaces: PlaceSearchResult[] = [];
  let overpassQueryUsed: string | undefined;
  let overpassError: ProspectingError | null = null;
  let preferredBbox: [string, string, string, string] | undefined;

  if (nominatimPlaces.length < 10) {
    try {
      const nomParams = new URLSearchParams({
        format: 'jsonv2',
        limit: '5',
        addressdetails: '1',
        country: 'Brazil',
      });
      if (options.city) nomParams.set('city', options.city);
      if (options.state) nomParams.set('state', options.state);

      const nomRes = await fetch(`https://nominatim.openstreetmap.org/search?${nomParams.toString()}`, {
        headers: { 'User-Agent': userAgent, 'Accept-Language': 'pt-BR,pt;q=0.9' },
        signal: AbortSignal.timeout(8000),
      });

      if (!nomRes.ok) {
        overpassError = new ProspectingError(
          `Falha ao localizar região no motor WooChat (HTTP ${nomRes.status}).`,
          502
        );
      } else {
        const nomData = (await nomRes.json()) as Array<{
          osm_type?: string;
          osm_id?: number;
          boundingbox?: [string, string, string, string];
          display_name?: string;
          address?: Record<string, unknown>;
        }>;

        const matchedCandidates = Array.isArray(nomData)
          ? nomData.filter((item) =>
              matchesRequestedLocation(item as unknown as Record<string, unknown>, options.city, options.state)
            )
          : [];
        const candidates = matchedCandidates.length > 0 ? matchedCandidates : nomData || [];
        const preferred =
          candidates.find((c) => c.osm_type === 'relation' && Number(c.osm_id) > 0) ||
          candidates.find((c) => Array.isArray(c.boundingbox) && c.boundingbox.length === 4);

        if (preferred?.boundingbox && preferred.boundingbox.length === 4) {
          preferredBbox = preferred.boundingbox;
        }

        if (preferred) {
          const tagFilters = extractOsmTagFilters(options.query);
          let overpassQuery = '';

          if (preferred.osm_type === 'relation' && Number(preferred.osm_id) > 0) {
            const areaId = 3600000000 + Number(preferred.osm_id);
            const statements = tagFilters
              .map((filter) => `nwr${filter}["name"](area.searchArea);`)
              .join('\n  ');
            overpassQuery = `[out:json][timeout:20];\narea(${areaId})->.searchArea;\n(\n  ${statements}\n);\nout center 80;`;
          } else if (preferred.boundingbox && preferred.boundingbox.length === 4) {
            const [south, north, west, east] = preferred.boundingbox.map(Number);
            const bbox = `${south},${west},${north},${east}`;
            const statements = tagFilters
              .map((filter) => `nwr${filter}["name"](${bbox});`)
              .join('\n  ');
            overpassQuery = `[out:json][timeout:20];\n(\n  ${statements}\n);\nout center 80;`;
          }

          if (overpassQuery) {
            overpassQueryUsed = overpassQuery;
            const endpoints = Array.from(
              new Set(
                [
                  customOverpassUrl,
                  process.env.OVERPASS_URL,
                  'https://overpass-api.de/api/interpreter',
                  'https://overpass.kumi.systems/api/interpreter',
                ]
                  .map((u) => (u || '').trim())
                  .filter(Boolean)
              )
            );

            let osmJson: { elements?: Array<Record<string, unknown>> } | null = null;
            let lastStatus = 502;

            for (const endpoint of endpoints) {
              try {
                const ovRes = await fetch(endpoint, {
                  method: 'POST',
                  headers: {
                    'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
                    'User-Agent': userAgent,
                  },
                  body: `data=${encodeURIComponent(overpassQuery)}`,
                  signal: AbortSignal.timeout(6000),
                });
                lastStatus = ovRes.status;
                if (ovRes.ok) {
                  osmJson = (await ovRes.json()) as { elements?: Array<Record<string, unknown>> };
                  break;
                }
              } catch {
                // try next mirror
              }
            }

            if (!osmJson) {
              overpassError = new ProspectingError(
                `O motor WooChat Instantâneo está com alta demanda no momento. Tente novamente em alguns segundos ou conecte uma chave dedicada na Central de Integrações.`,
                lastStatus === 429 ? 429 : 503
              );
            } else {
              const seen = new Set<string>();
              for (const el of osmJson.elements || []) {
                const tags = (el.tags as Record<string, string>) || {};
                const name = (tags.name || '').trim();
                if (!name) continue;

                const dedupeKey = `${stripAccents(name)}|${stripAccents(tags['addr:street'] || '')}`;
                if (seen.has(dedupeKey)) continue;
                seen.add(dedupeKey);

                const center = el.center as { lat?: number; lon?: number } | undefined;
                const lat = typeof el.lat === 'number' ? el.lat : center?.lat;
                const lng = typeof el.lon === 'number' ? el.lon : center?.lon;
                const phone =
                  tags.phone ||
                  tags['contact:phone'] ||
                  tags['contact:whatsapp'] ||
                  tags['contact:mobile'] ||
                  undefined;
                const website = tags.website || tags['contact:website'] || tags.url || undefined;
                const email = tags.email || tags['contact:email'] || undefined;
                const category =
                  tags.amenity || tags.shop || tags.office || tags.healthcare || tags.leisure || tags.tourism;

                overpassPlaces.push({
                  placeId: `osm-${String(el.type || 'node')}-${String(el.id || overpassPlaces.length)}`,
                  name,
                  address: formatOsmAddress(tags, options.city, options.state),
                  phone,
                  website,
                  email,
                  openingHours: tags.opening_hours || undefined,
                  instagram: tags['contact:instagram'] || tags.instagram || undefined,
                  types: category ? [category] : [],
                  lat,
                  lng,
                  mapsUrl:
                    lat && lng
                      ? `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=18/${lat}/${lng}`
                      : undefined,
                  source: 'openstreetmap',
                });
              }
            }
          }
        }
      }
    } catch (err) {
      if (err instanceof ProspectingError) {
        overpassError = err;
      }
    }
  }

  // 3. Photon OSM fallback when Nominatim + Overpass returned few results and bbox is known
  if (overpassPlaces.length + nominatimPlaces.length < 10 && preferredBbox) {
    try {
      const [south, north, west, east] = preferredBbox.map(Number);
      const stateNorm = normalizedLocation(options.state || '');
      const stateFull = BR_STATE_NAME_BY_UF[stateNorm] || options.state || '';
      const photonQuery = [options.query, options.city, stateFull].filter(Boolean).join(' ');
      const photonUrl = `https://photon.komoot.io/api/?q=${encodeURIComponent(
        photonQuery
      )}&bbox=${west},${south},${east},${north}&limit=30`;

      const phRes = await fetch(photonUrl, {
        headers: { 'User-Agent': userAgent, Accept: 'application/json' },
        signal: AbortSignal.timeout(6000),
      });

      if (phRes.ok) {
        const phJson = (await phRes.json()) as {
          features?: Array<{
            geometry?: { coordinates?: [number, number] };
            properties?: Record<string, unknown>;
          }>;
        };
        const features = Array.isArray(phJson.features) ? phJson.features : [];
        const wantedCity = normalizedLocation(options.city || '');
        const wantedState = normalizedLocation(options.state || '');
        const stateAliases = getStateAliases(wantedState);

        for (let idx = 0; idx < features.length; idx++) {
          const feat = features[idx];
          const props = feat.properties || {};
          const name = String(props.name || '').trim();
          if (!name) continue;

          const propCity = normalizedLocation(
            [props.city, props.county, props.district, props.locality].filter(Boolean).join(' ')
          );
          const propState = normalizedLocation(String(props.state || ''));
          if (wantedCity && propCity && !propCity.includes(wantedCity)) continue;
          if (
            wantedState &&
            propState &&
            !propState.includes(wantedState) &&
            !stateAliases.some((a) => propState.includes(a))
          ) {
            continue;
          }

          if (
            !matchesRequestedCategory(
              {
                name,
                type: props.osm_value,
                class: props.osm_key,
                display_name: [name, props.osm_value, props.street, props.city].filter(Boolean).join(' '),
              },
              options.query
            )
          ) {
            continue;
          }

          const coords = feat.geometry?.coordinates;
          const lng = typeof coords?.[0] === 'number' ? coords[0] : undefined;
          const lat = typeof coords?.[1] === 'number' ? coords[1] : undefined;
          const street = [props.street, props.housenumber].filter(Boolean).join(', ');
          const cityState = [props.city || options.city, props.state || options.state].filter(Boolean).join(' - ');
          const address =
            [street, props.district, cityState, props.postcode].filter(Boolean).join(' • ') ||
            'Endereço não informado no OSM';

          photonPlaces.push({
            placeId: `photon-${String(props.osm_type || 'N')}-${String(props.osm_id || idx)}`,
            name,
            address,
            types: props.osm_value ? [String(props.osm_value)] : [],
            lat,
            lng,
            mapsUrl:
              lat && lng
                ? `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=18/${lat}/${lng}`
                : undefined,
            source: 'openstreetmap',
          });
        }
      }
    } catch {
      // Photon fallback is best-effort
    }
  }

  // 4. Real Receita Federal enrichment when OSM coverage is sparse for mapped niches
  const osmTotalSoFar = mergeOsmPlaces(
    overpassPlaces,
    mergeOsmPlaces(nominatimPlaces, photonPlaces)
  ).length;
  const mappedCnaes = mapQueryToCnaes(options.query);
  if ((options.city || options.state) && osmTotalSoFar < 8 && mappedCnaes.length > 0) {
    try {
      const rfRes = await searchMinhaReceitaRadar({
        cnaes: mappedCnaes,
        uf: resolveStateAbbrev(options.state),
        city: options.city,
        days: 0,
        excludeMei: false,
        onlyDecisionMaker: false,
        onlyCellPhone: false,
        limit: 25,
      });

      for (const lead of rfRes.leads) {
        receitaPlaces.push({
          placeId: `rf-${lead.cnpj}`,
          name: lead.nomeFantasia || lead.razaoSocial,
          address:
            lead.enderecoCompleto ||
            [lead.municipio, lead.uf].filter(Boolean).join(' - ') ||
            'Endereço cadastrado na Receita Federal',
          phone: lead.telefone,
          email: lead.email,
          cnpj: lead.cnpj,
          types: [lead.cnaeDescricao || lead.cnaePrincipal].filter(Boolean),
          source: 'openstreetmap',
        });
      }
    } catch {
      // Receita Federal enrichment is best-effort
    }
  }

  const osmCombined = mergeOsmPlaces(
    overpassPlaces,
    mergeOsmPlaces(photonPlaces, nominatimPlaces)
  );
  const combined = mergeOsmPlaces(osmCombined, receitaPlaces);
  const filtered = filterPlacesByRequestedLocation(
    { places: combined, providerUsed: 'openstreetmap' },
    options
  ).places.slice(0, 50);

  if (filtered.length === 0 && overpassError) {
    throw overpassError;
  }

  const usedSources: string[] = [];
  if (nominatimPlaces.length > 0 || overpassPlaces.length > 0) usedSources.push('OpenStreetMap');
  if (photonPlaces.length > 0) usedSources.push('Photon OSM');
  if (receitaPlaces.length > 0) usedSources.push('Receita Federal');
  const sourceLabel = usedSources.length > 0 ? usedSources.join(' + ') : 'OpenStreetMap';

  return {
    places: filtered,
    providerUsed: 'openstreetmap',
    overpassQuery: overpassQueryUsed,
    notice:
      filtered.length > 0
        ? `Resultados reais obtidos gratuitamente via ${sourceLabel}. Use Google Maps, LinkedIn e CNPJ.Today para diagnóstico complementar.`
        : 'Nenhum resultado encontrado para os filtros informados.',
  };
}

/**
 * Legacy Google Places API (only when explicitly configured with an existing key).
 */
async function searchViaLegacyGooglePlaces(
  options: SearchPlacesOptions,
  apiKey: string
): Promise<SearchPlacesResponse> {
  if (!apiKey) {
    throw new ProspectingError(
      'Google Places API Key não configurada. Acesse Configurações > Central de Integrações ou selecione OpenStreetMap (Gratuito).',
      400
    );
  }

  const fullQuery = [options.query, options.city, options.state, 'Brasil']
    .filter(Boolean)
    .join(' ');
  const encodedQuery = encodeURIComponent(fullQuery);
  const url = `https://maps.googleapis.com/maps/api/place/textsearch/json?query=${encodedQuery}&language=pt-BR&key=${apiKey}`;

  const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
  if (!res.ok) {
    throw new ProspectingError(`Google Places API retornou HTTP ${res.status}`, 502);
  }

  const data = (await res.json()) as {
    status?: string;
    error_message?: string;
    next_page_token?: string;
    results?: Array<Record<string, unknown>>;
  };

  if (data.status === 'REQUEST_DENIED') {
    throw new ProspectingError(
      `Google Places recusou a chave: ${data.error_message || 'Verifique se a Places API está ativada e com faturamento no Google Cloud.'}`,
      422
    );
  }
  if (data.status === 'OVER_QUERY_LIMIT') {
    throw new ProspectingError('Cota da Google Places API excedida.', 429);
  }
  if (data.status === 'ZERO_RESULTS') {
    return { places: [], providerUsed: 'google_places' };
  }
  if (data.status && data.status !== 'OK') {
    throw new ProspectingError(
      `Google Places retornou status ${data.status}: ${data.error_message || ''}`.trim(),
      422
    );
  }

  const rawResults = data.results || [];
  const places: PlaceSearchResult[] = rawResults.map((p) => {
    const geom = (p.geometry as Record<string, unknown>)?.location as Record<string, number> | undefined;
    return {
      placeId: String(p.place_id || ''),
      name: String(p.name || ''),
      address: String(p.formatted_address || ''),
      rating: typeof p.rating === 'number' ? p.rating : undefined,
      totalRatings: typeof p.user_ratings_total === 'number' ? p.user_ratings_total : undefined,
      types: Array.isArray(p.types) ? (p.types as string[]) : [],
      lat: geom?.lat,
      lng: geom?.lng,
      source: 'google_places',
    };
  });

  // Enrich top 10 places with phone/website via Place Details
  await Promise.all(
    places.slice(0, 10).map(async (place) => {
      if (!place.placeId) return;
      const details = await fetchPlaceDetailsWithKey(apiKey, place.placeId);
      if (details.phone) place.phone = details.phone;
      if (details.website) place.website = details.website;
    })
  );

  return {
    places,
    nextPageToken: data.next_page_token,
    providerUsed: 'google_places',
  };
}

/**
 * Perform a business prospecting search for a tenant using the configured
 * or requested provider (`gosom`, `serper`, `openstreetmap`, `google_places`),
 * falling back automatically to free OpenStreetMap when no paid key/scraper is set.
 */
export async function searchPlacesForTenant(
  accountId: string,
  options: SearchPlacesOptions
): Promise<SearchPlacesResponse> {
  const integration = await getTenantIntegrationCredentials(accountId, 'google_places').catch(() => null);
  const creds = (integration?.credentials || {}) as Record<string, unknown>;
  const cfg = (integration?.config || {}) as Record<string, unknown>;

  const configuredProvider = String(cfg.provider || '').toLowerCase() as MapsSearchProvider | '';
  const requestedProvider = options.provider && options.provider !== 'auto' ? options.provider : undefined;

  const scraperKitUrl = String(
    cfg.scraperKitUrl ||
    (configuredProvider === 'scraper_kit' ? cfg.baseUrl : '') ||
    process.env.SCRAPER_KIT_URL ||
    ''
  ).trim();

  const rastroUrl = String(
    (configuredProvider === 'garimpo_rastro' ? cfg.baseUrl : '') ||
    cfg.rastroUrl ||
    process.env.RASTRO_URL ||
    ''
  ).trim();
  const rastroToken = String(
    (configuredProvider === 'garimpo_rastro' ? creds.token : '') ||
    creds.rastroToken ||
    process.env.RASTRO_TOKEN ||
    ''
  ).trim();

  const gosomUrl = String(
    (configuredProvider === 'gosom' ? cfg.baseUrl : '') ||
    cfg.gosomUrl ||
    cfg.baseUrl ||
    process.env.GOSOM_SCRAPER_URL ||
    ''
  ).trim();

  const serperKey =
    (configuredProvider === 'serper' ? String(creds.apiKey || '').trim() : '') ||
    String(process.env.SERPER_API_KEY || '').trim();
  const googleKey =
    (configuredProvider === 'google_places' || !configuredProvider
      ? String(creds.apiKey || '').trim()
      : '');

  let target: ResolvedMapsProvider;
  if (requestedProvider) {
    target = requestedProvider;
  } else if (configuredProvider && configuredProvider !== 'auto') {
    target = configuredProvider;
  } else if (scraperKitUrl) {
    target = 'scraper_kit';
  } else if (rastroUrl && rastroToken) {
    target = 'garimpo_rastro';
  } else if (gosomUrl) {
    target = 'gosom';
  } else if (serperKey) {
    target = 'serper';
  } else if (googleKey) {
    target = 'google_places';
  } else {
    target = 'openstreetmap';
  }

  const overpassUrl = String(cfg.overpassUrl || process.env.OVERPASS_URL || '').trim() || undefined;
  const isAutoMode = !requestedProvider && (!configuredProvider || configuredProvider === 'auto');

  const runProvider = async (providerTarget: ResolvedMapsProvider): Promise<SearchPlacesResponse> => {
    switch (providerTarget) {
      case 'garimpo_rastro':
        return searchViaGarimpoRastro(options, {
          baseUrl: rastroUrl || String(cfg.baseUrl || process.env.RASTRO_URL || '').trim(),
          token: rastroToken,
        }).then((result) => filterPlacesByRequestedLocation(result, options));
      case 'scraper_kit':
        return searchViaScraperKit(options, {
          baseUrl: scraperKitUrl || String(cfg.baseUrl || process.env.SCRAPER_KIT_URL || '').trim(),
          apiKey: String(creds.apiKey || process.env.SCRAPER_KIT_API_KEY || '').trim() || undefined,
        }).then((result) => filterPlacesByRequestedLocation(result, options));
      case 'gosom':
        return searchViaGosomScraper(options, {
          baseUrl: gosomUrl || String(cfg.baseUrl || process.env.GOSOM_SCRAPER_URL || '').trim(),
          apiKey: String(creds.apiKey || process.env.GOSOM_SCRAPER_API_KEY || '').trim() || undefined,
        }).then((result) => filterPlacesByRequestedLocation(result, options));
      case 'serper':
        return searchViaSerper(options, String(creds.apiKey || serperKey || '').trim())
          .then((result) => filterPlacesByRequestedLocation(result, options));
      case 'google_places':
        return searchViaLegacyGooglePlaces(options, googleKey)
          .then((result) => filterPlacesByRequestedLocation(result, options));
      case 'openstreetmap':
      default:
        return searchViaOpenStreetMap(options, overpassUrl);
    }
  };

  try {
    return await runProvider(target);
  } catch (err) {
    if (isAutoMode && target !== 'openstreetmap') {
      const osmFallback = await searchViaOpenStreetMap(options, overpassUrl);
      const reason = err instanceof Error ? err.message : 'motor dedicado indisponível';
      return {
        ...osmFallback,
        notice: `Motor dedicado (${target}) indisponível no momento (${reason}). Resultados obtidos automaticamente via OpenStreetMap/Overpass gratuito.`,
      };
    }
    throw err;
  }
}

async function fetchPlaceDetailsWithKey(
  apiKey: string,
  placeId: string
): Promise<{ phone?: string; website?: string; address?: string }> {
  if (!apiKey) return {};
  const fields = 'formatted_phone_number,international_phone_number,website,formatted_address';
  const url = `https://maps.googleapis.com/maps/api/place/details/json?place_id=${placeId}&fields=${fields}&language=pt-BR&key=${apiKey}`;

  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) return {};
    const data = await res.json();
    const result = data.result || {};

    return {
      phone: result.formatted_phone_number || result.international_phone_number,
      website: result.website,
      address: result.formatted_address,
    };
  } catch {
    return {};
  }
}

/**
 * Fetch detailed contact info (phone, website) for a specific place_id.
 */
export async function fetchPlaceDetails(
  accountId: string,
  placeId: string
): Promise<{ phone?: string; website?: string; address?: string }> {
  const integration = await getTenantIntegrationCredentials(accountId, 'google_places').catch(() => null);
  const apiKey = String(integration?.credentials?.apiKey || '').trim();
  return fetchPlaceDetailsWithKey(apiKey, placeId);
}
