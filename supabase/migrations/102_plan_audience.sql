ALTER TABLE public.plans
  ADD COLUMN IF NOT EXISTS audience TEXT NOT NULL DEFAULT 'user'
  CHECK (audience IN ('user', 'reseller'));

CREATE INDEX IF NOT EXISTS idx_plans_audience ON public.plans(audience, is_active);
