import { getTenantIntegrationCredentials } from '@/lib/integrations/tenant-integrations';

export interface PlaceSearchResult {
  placeId: string;
  name: string;
  address: string;
  phone?: string;
  website?: string;
  rating?: number;
  totalRatings?: number;
  types?: string[];
  lat?: number;
  lng?: number;
}

export interface SearchPlacesOptions {
  query: string;
  city?: string;
  state?: string;
  radiusMeters?: number;
}

/**
 * Perform a search on Google Places API for business prospecting.
 */
export async function searchPlacesForTenant(
  accountId: string,
  options: SearchPlacesOptions
): Promise<{ places: PlaceSearchResult[]; nextPageToken?: string }> {
  const integration = await getTenantIntegrationCredentials(accountId, 'google_places');
  const apiKey = String(integration?.credentials?.apiKey || '').trim();

  if (!apiKey) {
    throw new Error(
      'Google Places API não configurada para esta empresa. Acesse "Configurações > Central de Integrações" e cadastre sua chave de API.'
    );
  }

  const fullQuery = [options.query, options.city, options.state, 'Brasil']
    .filter(Boolean)
    .join(' ');

  const encodedQuery = encodeURIComponent(fullQuery);
  const url = `https://maps.googleapis.com/maps/api/place/textsearch/json?query=${encodedQuery}&language=pt-BR&key=${apiKey}`;

  const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
  if (!res.ok) {
    throw new Error(`Google Places API retornou HTTP ${res.status}`);
  }

  const data = await res.json();
  if (data.status === 'REQUEST_DENIED') {
    throw new Error(`Google Places recusou a chave: ${data.error_message || 'Verifique as permissões da chave.'}`);
  }
  if (data.status === 'ZERO_RESULTS') {
    return { places: [] };
  }

  const places: PlaceSearchResult[] = (data.results || []).map((p: Record<string, unknown>) => {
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
    };
  });

  return { places, nextPageToken: data.next_page_token };
}

/**
 * Fetch detailed contact info (phone, website) for a specific place_id.
 */
export async function fetchPlaceDetails(
  accountId: string,
  placeId: string
): Promise<{ phone?: string; website?: string; address?: string }> {
  const integration = await getTenantIntegrationCredentials(accountId, 'google_places');
  const apiKey = String(integration?.credentials?.apiKey || '').trim();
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
