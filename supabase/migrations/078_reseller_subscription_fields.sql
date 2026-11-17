-- ============================================================
-- 078_reseller_subscription_fields.sql
--
-- Plano e vigência comercial da própria revenda parceira.
-- A migração é aditiva e segura para reexecução.
-- ============================================================

ALTER TABLE public.resellers
  ADD COLUMN IF NOT EXISTS plan_id UUID REFERENCES public.plans(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS subscription_status TEXT NOT NULL DEFAULT 'active'
    CHECK (subscription_status IN ('active', 'trial', 'past_due', 'suspended', 'canceled')),
  ADD COLUMN IF NOT EXISTS subscription_ends_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS notes TEXT;

CREATE INDEX IF NOT EXISTS idx_resellers_plan_id ON public.resellers(plan_id);
CREATE INDEX IF NOT EXISTS idx_resellers_subscription_ends_at ON public.resellers(subscription_ends_at);
