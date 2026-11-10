-- ============================================================
-- 077_plan_prospecting_limits.sql
--
-- Woodesk / WooChat — Limites e Quotas SaaS por Tenant (Prospecção & Outbound)
-- Adiciona colunas não-destrutivas em `plan_limits` para governar
-- cotas mensais de prospecção B2B, cadências ativas, e-mails e Agente SDR.
-- ============================================================

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'plan_limits'
  ) THEN
    ALTER TABLE public.plan_limits
      ADD COLUMN IF NOT EXISTS max_prospecting_leads_month integer NOT NULL DEFAULT 1000,
      ADD COLUMN IF NOT EXISTS max_cadences integer NOT NULL DEFAULT 10,
      ADD COLUMN IF NOT EXISTS max_daily_outbound_emails integer NOT NULL DEFAULT 150,
      ADD COLUMN IF NOT EXISTS allow_ai_sdr boolean NOT NULL DEFAULT true;
  END IF;
END $$;
