CREATE TABLE IF NOT EXISTS public.prospecting_searches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  provider_internal text NOT NULL,
  result_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_prospecting_searches_account_created
  ON public.prospecting_searches(account_id, created_at);

ALTER TABLE public.prospecting_searches ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS prospecting_searches_select ON public.prospecting_searches;
CREATE POLICY prospecting_searches_select ON public.prospecting_searches FOR SELECT
  USING (is_account_member(account_id, 'viewer'));

ALTER TABLE public.plan_limits
  ADD COLUMN IF NOT EXISTS max_prospecting_queries_month integer NOT NULL DEFAULT 100;
