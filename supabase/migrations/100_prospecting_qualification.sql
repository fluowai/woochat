-- Prospecção: filtros cadastrais e qualificação manual de Google/LinkedIn.
-- Aditiva e idempotente; não altera nem remove leads existentes.

ALTER TABLE public.prospecting_leads
  ADD COLUMN IF NOT EXISTS cnae_principal text,
  ADD COLUMN IF NOT EXISTS cnaes_secundarios jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS registration_status text,
  ADD COLUMN IF NOT EXISTS branch_type text,
  ADD COLUMN IF NOT EXISTS source_competence text,
  ADD COLUMN IF NOT EXISTS google_diagnostic_status text NOT NULL DEFAULT 'nao_verificado',
  ADD COLUMN IF NOT EXISTS google_maps_url text,
  ADD COLUMN IF NOT EXISTS google_diagnostic_at timestamptz,
  ADD COLUMN IF NOT EXISTS google_notes text,
  ADD COLUMN IF NOT EXISTS linkedin_company_url text,
  ADD COLUMN IF NOT EXISTS decision_maker_name text,
  ADD COLUMN IF NOT EXISTS decision_maker_title text,
  ADD COLUMN IF NOT EXISTS decision_maker_url text,
  ADD COLUMN IF NOT EXISTS decision_maker_source text,
  ADD COLUMN IF NOT EXISTS decision_maker_verified_at timestamptz,
  ADD COLUMN IF NOT EXISTS commercial_focus text[] NOT NULL DEFAULT '{}'::text[],
  ADD COLUMN IF NOT EXISTS priority_reason text,
  ADD COLUMN IF NOT EXISTS converted_contact_id uuid REFERENCES public.contacts(id) ON DELETE SET NULL;

ALTER TABLE public.prospecting_leads DROP CONSTRAINT IF EXISTS prospecting_leads_source_check;
ALTER TABLE public.prospecting_leads ADD CONSTRAINT prospecting_leads_source_check
  CHECK (source IN ('google_places', 'google_search', 'cnpj_lookup', 'csv_import', 'xlsx_import', 'manual', 'radar_receita_federal', 'openstreetmap'));

ALTER TABLE public.prospecting_leads DROP CONSTRAINT IF EXISTS prospecting_leads_google_diagnostic_status_check;
ALTER TABLE public.prospecting_leads ADD CONSTRAINT prospecting_leads_google_diagnostic_status_check
  CHECK (google_diagnostic_status IN ('nao_verificado', 'confirmado', 'perfil_nao_confirmado'));

CREATE INDEX IF NOT EXISTS idx_prospecting_leads_account_cnae
  ON public.prospecting_leads (account_id, cnae_principal);
CREATE INDEX IF NOT EXISTS idx_prospecting_leads_account_google_status
  ON public.prospecting_leads (account_id, google_diagnostic_status);
