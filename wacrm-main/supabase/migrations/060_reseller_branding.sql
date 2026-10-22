-- ============================================================
-- 060_reseller_branding.sql
-- White-label visual identity, custom branding & onboarding status
-- ============================================================

ALTER TABLE resellers
  ADD COLUMN IF NOT EXISTS branding JSONB DEFAULT '{
    "brand_name": null,
    "brand_short": null,
    "tagline": null,
    "logo_url": null,
    "logo_dark_url": null,
    "favicon_url": null,
    "primary_color": null,
    "theme_preset": null,
    "support_url": null,
    "terms_url": null,
    "onboarding_completed": false
  }'::jsonb;

COMMENT ON COLUMN resellers.branding IS 'Custom white-label branding, logos, theme colors, and onboarding state.';
