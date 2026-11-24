-- ============================================================
-- 104_prospecting_saved_searches_and_dedup.sql
--
-- Prospecção B2B:
--   1. Corrige RLS de INSERT em prospecting_searches (Radar CNPJ).
--   2. Deduplica (account_id, cnpj) não nulos e cria constraint UNIQUE
--      necessária para o upsert em /api/prospecting/import.
--   3. Adiciona metadados de execução em prospecting_lists para
--      pesquisas salvas e índices de consulta.
-- ============================================================

DROP POLICY IF EXISTS prospecting_searches_insert ON public.prospecting_searches;
CREATE POLICY prospecting_searches_insert ON public.prospecting_searches FOR INSERT
  WITH CHECK (is_account_member(account_id) OR (SELECT is_platform_member('mega_admin')));

DO $$
BEGIN
  UPDATE public.prospecting_leads
  SET cnpj = NULL
  WHERE cnpj IS NOT NULL AND btrim(cnpj) = '';

  DELETE FROM public.prospecting_leads p
  USING (
    SELECT id,
           ROW_NUMBER() OVER (
             PARTITION BY account_id, cnpj
             ORDER BY updated_at DESC NULLS LAST, created_at DESC NULLS LAST, id DESC
           ) AS rn
    FROM public.prospecting_leads
    WHERE cnpj IS NOT NULL
  ) dup
  WHERE p.id = dup.id AND dup.rn > 1;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'uq_prospecting_leads_account_cnpj'
      AND conrelid = 'public.prospecting_leads'::regclass
  ) THEN
    ALTER TABLE public.prospecting_leads
      ADD CONSTRAINT uq_prospecting_leads_account_cnpj UNIQUE (account_id, cnpj);
  END IF;
END $$;

ALTER TABLE public.prospecting_lists
  ADD COLUMN IF NOT EXISTS search_type text NOT NULL DEFAULT 'maps',
  ADD COLUMN IF NOT EXISTS provider_used text,
  ADD COLUMN IF NOT EXISTS last_run_at timestamptz;

CREATE INDEX IF NOT EXISTS idx_prospecting_lists_account_created
  ON public.prospecting_lists (account_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_prospecting_leads_account_list
  ON public.prospecting_leads (account_id, list_id);
