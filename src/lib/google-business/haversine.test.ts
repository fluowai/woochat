import { describe, it, expect } from 'vitest';
import {
  calculateDistanceKm,
  findNearestLocation,
  buildGoogleMapsPreviewUrl,
  buildGoogleReviewUrl,
  parseCoordinates,
} from './haversine';

describe('Google Business / Haversine Utils', () => {
  it('calculates correct distance between São Paulo and Rio de Janeiro (~357 km)', () => {
    // SP: -23.5505, -46.6333
    // RJ: -22.9068, -43.1729
    const dist = calculateDistanceKm(-23.5505, -46.6333, -22.9068, -43.1729);
    expect(dist).toBeGreaterThan(350);
    expect(dist).toBeLessThan(370);
  });

  it('finds nearest location among multiple branches', () => {
    const branches = [
      { id: '1', name: 'Filial Paulista', latitude: -23.5615, longitude: -46.6559 },
      { id: '2', name: 'Filial Campinas', latitude: -22.9099, longitude: -47.0626 },
      { id: '3', name: 'Filial Santos', latitude: -23.9608, longitude: -46.3331 },
    ];

    // Usuário no Jardins / SP (-23.5670, -46.6600) -> Mais perto da Paulista
    const result = findNearestLocation(-23.5670, -46.6600, branches);
    expect(result).not.toBeNull();
    expect(result?.location.id).toBe('1');
    expect(result?.location.name).toBe('Filial Paulista');
    expect(result?.distanceKm).toBeLessThan(2);
  });

  it('returns null if locations list is empty', () => {
    const result = findNearestLocation(-23.5670, -46.6600, []);
    expect(result).toBeNull();
  });

  it('builds valid Google Maps search URL', () => {
    const url = buildGoogleMapsPreviewUrl(-23.5615, -46.6559, 'Filial Paulista');
    expect(url).toContain('https://www.google.com/maps/search/?api=1&query=');
    expect(url).toContain('Filial%20Paulista');
  });

  it('builds official Google Review URL from Place ID', () => {
    const url = buildGoogleReviewUrl('ChIJN1t_tDeuEmsRUsoyG83frY4');
    expect(url).toBe('https://search.google.com/local/writereview?placeid=ChIJN1t_tDeuEmsRUsoyG83frY4');
  });

  it('parses pasted coordinates correctly', () => {
    const parsed1 = parseCoordinates('-23.5615, -46.6559');
    expect(parsed1).toEqual({ latitude: -23.5615, longitude: -46.6559 });

    const parsed2 = parseCoordinates('-23.5615 -46.6559');
    expect(parsed2).toEqual({ latitude: -23.5615, longitude: -46.6559 });

    const invalid = parseCoordinates('invalid-text');
    expect(invalid).toBeNull();
  });
});
