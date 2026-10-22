// ============================================================
// Product brand — single source of truth for the name shown in
// metadata, UI strings, and outbound webhooks.
//
// Values are build-time constants (NEXT_PUBLIC_* are inlined) so a
// white-label reseller builds one image with their own name, exactly
// like the UI locale (NEXT_PUBLIC_APP_LOCALE). Defaults are the
// Woodesk Comercial product by Wootech.
//
// NOTE: this only controls the *string* brand. Per-tenant visual
// identity (logo, colours, custom domain) is a later white-label
// milestone and is NOT implied by these env vars.
// ============================================================

function read(value: string | undefined, fallback: string): string {
  const v = (value ?? '').trim();
  return v.length > 0 ? v : fallback;
}

export const BRAND = {
  /** Full commercial name, e.g. "Woodesk Comercial". */
  name: read(process.env.NEXT_PUBLIC_BRAND_NAME, 'Woodesk Comercial'),
  /** Short name for tight spaces (sidebar, browser tab), e.g. "Woodesk". */
  shortName: read(process.env.NEXT_PUBLIC_BRAND_SHORT, 'Woodesk'),
  /** Owning organisation, e.g. "Wootech". */
  org: read(process.env.NEXT_PUBLIC_BRAND_ORG, 'Wootech'),
  /** Canonical product URL (metadata / support links). */
  url: read(process.env.NEXT_PUBLIC_BRAND_URL, ''),
  /** Product strap-line. */
  tagline: 'CRM de atendimento, automação e vendas pelo WhatsApp com inteligência artificial.',
} as const;

/** `<title>` default. */
export const BRAND_TITLE = BRAND.name;

/** `<title>` template for child pages: "Inbox — Woodesk Comercial". */
export const BRAND_TITLE_TEMPLATE = `%s — ${BRAND.name}`;

/** Product strap-line used in metadata description fallback. */
export const BRAND_TAGLINE =
  'CRM de atendimento, automação e vendas pelo WhatsApp com inteligência artificial.';
