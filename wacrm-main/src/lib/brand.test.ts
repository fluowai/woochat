import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe('brand', () => {
  it('defaults to Woodesk Comercial by Wootech', async () => {
    vi.resetModules();
    const { BRAND, BRAND_TITLE, BRAND_TITLE_TEMPLATE } = await import('./brand');
    expect(BRAND.name).toBe('Woodesk Comercial');
    expect(BRAND.shortName).toBe('Woodesk');
    expect(BRAND.org).toBe('Wootech');
    expect(BRAND_TITLE).toBe('Woodesk Comercial');
    expect(BRAND_TITLE_TEMPLATE).toBe('%s — Woodesk Comercial');
  });

  it('honours env overrides for white-label builds', async () => {
    vi.resetModules();
    vi.stubEnv('NEXT_PUBLIC_BRAND_NAME', 'Imob CRM');
    vi.stubEnv('NEXT_PUBLIC_BRAND_SHORT', 'Imob');
    vi.stubEnv('NEXT_PUBLIC_BRAND_ORG', 'Reseller Co');
    const { BRAND, BRAND_TITLE_TEMPLATE } = await import('./brand');
    expect(BRAND.name).toBe('Imob CRM');
    expect(BRAND.shortName).toBe('Imob');
    expect(BRAND.org).toBe('Reseller Co');
    expect(BRAND_TITLE_TEMPLATE).toBe('%s — Imob CRM');
  });

  it('ignores blank overrides', async () => {
    vi.resetModules();
    vi.stubEnv('NEXT_PUBLIC_BRAND_NAME', '   ');
    const { BRAND } = await import('./brand');
    expect(BRAND.name).toBe('Woodesk Comercial');
  });
});
