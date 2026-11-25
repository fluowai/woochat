export interface IbgeMunicipio {
  id: number;
  nome: string;
}

interface CacheEntry {
  expiresAt: number;
  items: Array<{ code: string; name: string; normalized: string }>;
}

const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const ufCache = new Map<string, CacheEntry>();

function normalizeText(value: string): string {
  return (value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function clearIbgeCache(): void {
  ufCache.clear();
}

async function loadMunicipios(ufKey: string): Promise<CacheEntry['items']> {
  const now = Date.now();
  const cached = ufCache.get(ufKey);
  if (cached && cached.expiresAt > now) {
    return cached.items;
  }

  const url =
    ufKey === 'ALL'
      ? 'https://servicodados.ibge.gov.br/api/v1/localidades/municipios'
      : `https://servicodados.ibge.gov.br/api/v1/localidades/estados/${encodeURIComponent(ufKey)}/municipios`;

  const res = await fetch(url, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(6000),
  });

  if (!res.ok) {
    throw new Error(`IBGE retornou HTTP ${res.status}`);
  }

  const raw = (await res.json()) as IbgeMunicipio[];
  if (!Array.isArray(raw)) {
    return [];
  }

  const items = raw
    .filter((m) => m && m.id && m.nome)
    .map((m) => ({
      code: String(m.id),
      name: String(m.nome),
      normalized: normalizeText(String(m.nome)),
    }));

  ufCache.set(ufKey, {
    expiresAt: now + CACHE_TTL_MS,
    items,
  });

  return items;
}

/**
 * Resolve a Brazilian municipality name (with or without accents) into its
 * official 7-digit IBGE code used by Minha Receita (`?municipio=...`).
 * Returns `null` gracefully if IBGE is unreachable or no match is found.
 */
export async function resolveIbgeMunicipalityCode(
  city?: string,
  uf?: string
): Promise<{ code: string; name: string } | null> {
  const target = normalizeText(city || '');
  if (!target) return null;

  const cleanUf = (uf || '').trim().toUpperCase();
  const ufKey = /^[A-Z]{2}$/.test(cleanUf) ? cleanUf : 'ALL';

  try {
    const items = await loadMunicipios(ufKey);
    if (items.length === 0) return null;

    const exact = items.find((m) => m.normalized === target);
    if (exact) return { code: exact.code, name: exact.name };

    const startsWith = items.filter((m) => m.normalized.startsWith(target));
    if (startsWith.length === 1) return { code: startsWith[0].code, name: startsWith[0].name };

    const includes = items.filter((m) => m.normalized.includes(target));
    if (includes.length === 1) return { code: includes[0].code, name: includes[0].name };

    return null;
  } catch {
    return null;
  }
}
