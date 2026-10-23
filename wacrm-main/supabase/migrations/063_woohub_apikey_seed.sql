-- ==============================================================================
-- 063_woohub_apikey_seed.sql
-- Garante que o usuário Super Admin no schema isolado woohub possua a apiKey
-- 'wootech-akg-secret-key-123' para autenticação mútua com o container woocrm-app.
-- ==============================================================================

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables 
    WHERE table_schema = 'woohub' AND table_name = 'User'
  ) THEN
    UPDATE woohub."User"
    SET "apiKey" = 'wootech-akg-secret-key-123',
        "updatedAt" = NOW()
    WHERE "apiKey" IS NULL AND (email = 'admin@wootech.com.br' OR role = 'SUPERADMIN');
  END IF;
END $$;
