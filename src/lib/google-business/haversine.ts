/**
 * Utilitários geográficos e de cálculo de proximidade para o módulo Google Meu Negócio / Places Near Me.
 * Baseado no padrão do ChatbotX para localização inteligente de filiais e geração de links de rota.
 */

export interface CoordinateLocation {
  id?: string;
  name: string;
  latitude: number;
  longitude: number;
  address?: string | null;
  google_maps_url?: string | null;
}

/**
 * Calcula a distância em quilômetros (km) entre dois pontos geográficos pela fórmula de Haversine.
 */
export function calculateDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371; // Raio médio da Terra em km
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((R * c).toFixed(2));
}

/**
 * Encontra a filial/unidade mais próxima de uma coordenada enviada pelo usuário.
 */
export function findNearestLocation<T extends CoordinateLocation>(
  userLat: number,
  userLng: number,
  locations: T[]
): { location: T; distanceKm: number } | null {
  if (!locations || locations.length === 0) return null;

  let nearest = locations[0];
  let minDistance = calculateDistanceKm(userLat, userLng, nearest.latitude, nearest.longitude);

  for (let i = 1; i < locations.length; i++) {
    const loc = locations[i];
    const dist = calculateDistanceKm(userLat, userLng, loc.latitude, loc.longitude);
    if (dist < minDistance) {
      minDistance = dist;
      nearest = loc;
    }
  }

  return { location: nearest, distanceKm: minDistance };
}

/**
 * Constrói a URL direta de visualização/navegação no Google Maps.
 */
export function buildGoogleMapsPreviewUrl(latitude: number, longitude: number, name?: string): string {
  const query = name
    ? encodeURIComponent(`${name.trim()}, ${latitude},${longitude}`)
    : `${latitude}%2C${longitude}`;
  return `https://www.google.com/maps/search/?api=1&query=${query}`;
}

/**
 * Constrói o link oficial de avaliação direta no Google Meu Negócio (Google Reviews).
 */
export function buildGoogleReviewUrl(placeId: string): string {
  if (!placeId) return '';
  const trimmed = placeId.trim();
  // Suporta Place ID oficial (ex: ChIJ...) ou link curto g.page
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return trimmed;
  }
  return `https://search.google.com/local/writereview?placeid=${encodeURIComponent(trimmed)}`;
}

/**
 * Faz o parse seguro de uma string "lat, lng" colada ou enviada por mensagem do WhatsApp.
 */
export function parseCoordinates(input: string): { latitude: number; longitude: number } | null {
  if (!input || typeof input !== 'string') return null;

  const parts = input.split(/[,;\s]+/).filter(Boolean);
  if (parts.length < 2) return null;

  const lat = parseFloat(parts[0]);
  const lng = parseFloat(parts[1]);

  if (isNaN(lat) || isNaN(lng)) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;

  return { latitude: lat, longitude: lng };
}
