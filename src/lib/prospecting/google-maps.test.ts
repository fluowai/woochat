import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  parseGosomCsv,
  searchViaSerper,
  searchViaOpenStreetMap,
  searchViaScraperKit,
  searchPlacesForTenant,
} from './google-maps';
import { ProspectingError } from './errors';

vi.mock('@/lib/integrations/tenant-integrations', () => ({
  getTenantIntegrationCredentials: vi.fn().mockResolvedValue(null),
}));

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
  delete process.env.GOSOM_SCRAPER_URL;
  delete process.env.SERPER_API_KEY;
  delete process.env.OVERPASS_URL;
});

describe('Prospecting Maps Service (gosom, Serper, OpenStreetMap)', () => {
  it('parses gosom CSV output with quoted commas and extracts fields', () => {
    const csv = [
      'input_id,link,title,category,address,open_hours,popular_times,website,phone,plus_code,review_count,review_rating,emails',
      '1,https://maps.google.com/?cid=1,"Padaria Pão Quente, Ltda",Padaria,"Rua Central, 100 - São José, SC",,,https://paoquente.com.br,+55 48 99999-0000,,120,4.8,"contato@paoquente.com.br, vendas@paoquente.com.br"',
    ].join('\n');

    const rows = parseGosomCsv(csv);
    expect(rows).toHaveLength(1);
    expect(rows[0].title).toBe('Padaria Pão Quente, Ltda');
    expect(rows[0].phone).toBe('+55 48 99999-0000');
    expect(rows[0].website).toBe('https://paoquente.com.br');
  });

  it('searches via Serper.dev and maps phoneNumber and website', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        places: [
          {
            cid: '998877',
            title: 'Padaria Modelo',
            address: 'Av. Brasil, 200 - São José, SC',
            phoneNumber: '+55 48 3333-1111',
            website: 'https://padariamodelo.com.br',
            rating: 4.9,
            ratingCount: 85,
            category: 'Padaria',
            latitude: -27.6,
            longitude: -48.6,
          },
        ],
      }),
    } as unknown as Response);

    const res = await searchViaSerper(
      { query: 'padaria', city: 'sao jose', state: 'SC' },
      'test-serper-key'
    );

    expect(res.providerUsed).toBe('serper');
    expect(res.places).toHaveLength(1);
    expect(res.places[0]).toMatchObject({
      name: 'Padaria Modelo',
      phone: '+55 48 3333-1111',
      website: 'https://padariamodelo.com.br',
      rating: 4.9,
      source: 'serper',
    });
  });

  it('throws ProspectingError (not 500) when Serper returns 401', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 401,
      json: async () => ({ message: 'Unauthorized' }),
    } as unknown as Response);

    await expect(
      searchViaSerper({ query: 'padaria' }, 'bad-key')
    ).rejects.toMatchObject({
      name: 'ProspectingError',
      status: 422,
    } satisfies Partial<ProspectingError>);
  });

  it('searches via OpenStreetMap Nominatim and prioritizes places with phone/website', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => [
        {
          osm_type: 'node',
          osm_id: 1,
          lat: '-27.6',
          lon: '-48.6',
          name: 'Padaria Sem Telefone',
          display_name: 'Padaria Sem Telefone, São José, SC',
          extratags: {},
        },
        {
          osm_type: 'node',
          osm_id: 2,
          lat: '-27.61',
          lon: '-48.61',
          name: 'Padaria Com Telefone',
          display_name: 'Padaria Com Telefone, São José, SC',
          extratags: {
            phone: '+55 48 3241-0000',
            website: 'https://padariacomtel.com.br',
          },
        },
      ],
    } as unknown as Response);

    globalThis.fetch = fetchMock;

    const res = await searchViaOpenStreetMap({
      query: 'padaria',
      city: 'sao jose',
      state: 'SC',
    });

    expect(res.providerUsed).toBe('openstreetmap');
    expect(res.places).toHaveLength(2);
    expect(res.places[0].name).toBe('Padaria Com Telefone');
    expect(res.places[0].phone).toBe('+55 48 3241-0000');
    expect(res.places[0].website).toBe('https://padariacomtel.com.br');
  });

  it('rejects OSM results outside the selected city/state and unrelated categories', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => [
        {
          osm_type: 'node', osm_id: 20, lat: '-27.6', lon: '-48.6',
          name: 'Restaurante Qualquer',
          display_name: 'Restaurante Qualquer, São José, Santa Catarina, Brasil',
          address: { city: 'São José', state: 'Santa Catarina', state_code: 'SC' },
          extratags: { amenity: 'restaurant' },
        },
        {
          osm_type: 'node', osm_id: 21, lat: '-27.5', lon: '-48.5',
          name: 'Pizzaria Fora da Cidade',
          display_name: 'Pizzaria Fora da Cidade, Florianópolis, Santa Catarina, Brasil',
          address: { city: 'Florianópolis', state: 'Santa Catarina', state_code: 'SC' },
          extratags: { amenity: 'restaurant' },
        },
        {
          osm_type: 'node', osm_id: 22, lat: '-27.6', lon: '-48.6',
          name: 'Pizzaria São José',
          display_name: 'Pizzaria São José, São José, Santa Catarina, Brasil',
          address: { city: 'São José', state: 'Santa Catarina', state_code: 'SC' },
          extratags: { amenity: 'restaurant', cuisine: 'pizza' },
        },
      ],
    } as unknown as Response);

    const res = await searchViaOpenStreetMap({
      query: 'pizzaria', city: 'São José', state: 'SC',
    });

    expect(res.places.map((place) => place.name)).toEqual(['Pizzaria São José']);
  });

  it('falls back to free OpenStreetMap automatically when no integration key is configured', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => [
        {
          osm_type: 'node',
          osm_id: 10,
          lat: '-27.6',
          lon: '-48.6',
          name: 'Padaria Central',
          display_name: 'Padaria Central, São José, SC, Brasil',
          extratags: { phone: '+55 48 9999-1234' },
        },
      ],
    } as unknown as Response);

    const res = await searchPlacesForTenant('acc-1', { query: 'padaria' });
    expect(res.providerUsed).toBe('openstreetmap');
    expect(res.places[0].name).toBe('Padaria Central');
  });

  it('searches via Scraper Kit and extracts enriched fields', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ id: 'job-123', status: 'created' }),
      } as unknown as Response)
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          id: 'job-123',
          status: 'completed',
          results: [
            {
              title: 'Oficina Central',
              address: 'Rua das Oficinas, 400',
              phone: '+55 11 98888-7777',
              email: 'contato@oficinacentral.com.br',
              website: 'https://oficinacentral.com.br',
              rating: 4.7,
              latitude: -23.55,
              longitude: -46.63,
            },
          ],
        }),
      } as unknown as Response);

    globalThis.fetch = fetchMock;

    const res = await searchViaScraperKit(
      { query: 'oficina', city: 'Sao Paulo', state: 'SP' },
      { baseUrl: 'http://localhost:8080' }
    );

    expect(res.providerUsed).toBe('scraper_kit');
    expect(res.places).toHaveLength(1);
    expect(res.places[0].name).toBe('Oficina Central');
    expect(res.places[0].email).toBe('contato@oficinacentral.com.br');
    expect(res.places[0].source).toBe('scraper_kit');
  });

  it('uses OVERPASS_URL for pet shop queries without matching unrelated "shop" names', async () => {
    process.env.OVERPASS_URL = 'http://woocrm-overpass/api/interpreter';
    const fetchMock = vi
      .fn()
      // 1. Nominatim POI search returns empty
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => [],
      } as unknown as Response)
      // 2. Nominatim relation lookup for São José, SC
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => [
          {
            osm_type: 'relation',
            osm_id: 296597,
            display_name: 'São José, Santa Catarina, Brasil',
            address: { city: 'São José', state: 'Santa Catarina', state_code: 'SC' },
            boundingbox: ['-27.65', '-27.52', '-48.75', '-48.58'],
          },
        ],
      } as unknown as Response)
      // 3. Overpass response from OVERPASS_URL
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          elements: [
            {
              type: 'node',
              id: 101,
              lat: -27.59,
              lon: -48.61,
              tags: {
                name: 'AuQmia Pet Shop',
                shop: 'pet',
                'addr:street': 'Av. Presidente Kennedy',
                'addr:housenumber': '500',
                'addr:suburb': 'Campinas',
                'addr:city': 'São José',
                'addr:state': 'SC',
                phone: '+55 48 3241-1010',
                website: 'https://auqmiapet.com.br',
                opening_hours: 'Mo-Sa 08:30-19:00',
              },
            },
          ],
        }),
      } as unknown as Response);

    globalThis.fetch = fetchMock;

    const res = await searchViaOpenStreetMap({
      query: 'pet shop',
      city: 'São José',
      state: 'SC',
    });

    expect(res.providerUsed).toBe('openstreetmap');
    expect(res.places).toHaveLength(1);
    expect(res.places[0]).toMatchObject({
      name: 'AuQmia Pet Shop',
      phone: '+55 48 3241-1010',
      website: 'https://auqmiapet.com.br',
      openingHours: 'Mo-Sa 08:30-19:00',
    });
    expect(res.overpassQuery).toContain('area(3600296597)->.searchArea');
    expect(res.overpassQuery).not.toContain('["name"~"pet|shop",i]');
    expect(fetchMock.mock.calls[2][0]).toBe('http://woocrm-overpass/api/interpreter');
  });

  it('falls back to OpenStreetMap in auto mode when GOSOM_SCRAPER_URL is offline', async () => {
    process.env.GOSOM_SCRAPER_URL = 'http://woocrm-gmaps-scraper:8080';
    globalThis.fetch = vi
      .fn()
      // 1. Gosom fails (container offline)
      .mockRejectedValueOnce(new Error('ECONNREFUSED'))
      // 2. Nominatim fallback succeeds
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => [
          {
            osm_type: 'node',
            osm_id: 55,
            lat: '-27.6',
            lon: '-48.6',
            name: 'Pet Shop Kobrasol',
            display_name: 'Pet Shop Kobrasol, São José, Santa Catarina, Brasil',
            address: { city: 'São José', state: 'Santa Catarina', state_code: 'SC' },
            extratags: { phone: '+55 48 99999-1111', shop: 'pet' },
          },
        ],
      } as unknown as Response);

    const res = await searchPlacesForTenant('acc-1', {
      query: 'pet shop',
      city: 'São José',
      state: 'SC',
    });

    expect(res.providerUsed).toBe('openstreetmap');
    expect(res.places[0].name).toBe('Pet Shop Kobrasol');
    expect(res.notice).toMatch(/fallback|automaticamente/i);
  });

  it('rejects Padaria São José in Lages SC when searching for city sao jose SC', async () => {
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('nominatim.openstreetmap.org/search?q=')) {
        return new Response(
          JSON.stringify([
            {
              osm_type: 'node',
              osm_id: 9001,
              lat: '-27.816',
              lon: '-50.326',
              name: 'Padaria São José',
              type: 'bakery',
              display_name:
                'Padaria São José, Rua Marechal Cândido Rondon, Conta Dinheiro, Lages, Santa Catarina, Região Sul, 88508-640, Brasil',
              address: {
                bakery: 'Padaria São José',
                road: 'Rua Marechal Cândido Rondon',
                suburb: 'Conta Dinheiro',
                city: 'Lages',
                state: 'Santa Catarina',
                'ISO3166-2-lvl4': 'BR-SC',
              },
              extratags: {},
            },
          ]),
          { status: 200 }
        );
      }
      if (url.includes('nominatim.openstreetmap.org/search?format=jsonv2')) {
        return new Response(
          JSON.stringify([
            {
              osm_type: 'relation',
              osm_id: 296626,
              display_name: 'São José, Santa Catarina, Brasil',
              address: { city: 'São José', state: 'Santa Catarina' },
              boundingbox: ['-27.66', '-27.51', '-48.74', '-48.56'],
            },
          ]),
          { status: 200 }
        );
      }
      if (url.includes('photon.komoot.io')) {
        return new Response(
          JSON.stringify({
            features: [
              {
                geometry: { coordinates: [-48.61, -27.59] },
                properties: {
                  osm_type: 'N',
                  osm_id: 777,
                  name: 'Padaria Blumenau',
                  osm_key: 'shop',
                  osm_value: 'bakery',
                  street: 'Rua Heronildes José da Silva',
                  city: 'São José',
                  state: 'Santa Catarina',
                },
              },
            ],
          }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify({}), { status: 502 });
    }) as unknown as typeof fetch;

    const res = await searchViaOpenStreetMap({
      query: 'padaria',
      city: 'sao jose',
      state: 'SC',
    });

    expect(res.places.map((p) => p.name)).toEqual(['Padaria Blumenau']);
    expect(res.places.some((p) => p.address.includes('Lages'))).toBe(false);
  });
});

