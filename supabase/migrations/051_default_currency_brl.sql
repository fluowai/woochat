-- ============================================================
-- 051_default_currency_brl
--
-- Atualiza a moeda padrão da plataforma e do pipeline para Real (BRL / R$).
-- ============================================================

ALTER TABLE accounts
  ALTER COLUMN default_currency SET DEFAULT 'BRL';

UPDATE accounts
  SET default_currency = 'BRL'
  WHERE default_currency = 'USD' OR default_currency IS NULL;
