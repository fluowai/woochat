ALTER TABLE public.plans ADD COLUMN IF NOT EXISTS reseller_id UUID REFERENCES public.resellers(id) ON DELETE CASCADE;
ALTER TABLE public.plans DROP CONSTRAINT IF EXISTS plans_code_key;
CREATE UNIQUE INDEX IF NOT EXISTS plans_global_code_key ON public.plans (code) WHERE reseller_id IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS plans_reseller_code_key ON public.plans (reseller_id, code) WHERE reseller_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_plans_reseller_id ON public.plans(reseller_id);
