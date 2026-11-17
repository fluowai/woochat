-- ==============================================================================
-- 064_email_verification_tokens.sql
-- Tabela para tokens de verificação de e-mail personalizados via Resend.
-- Substitui os e-mails padrão do Supabase por e-mails transacionais
-- personalizados enviados pelo Resend.
-- ==============================================================================

CREATE TABLE IF NOT EXISTS email_verification_tokens (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  email TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  full_name TEXT,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_email_verification_tokens_email
  ON email_verification_tokens(email);

CREATE INDEX IF NOT EXISTS idx_email_verification_tokens_expires
  ON email_verification_tokens(expires_at)
  WHERE used_at IS NULL;

ALTER TABLE email_verification_tokens ENABLE ROW LEVEL SECURITY;

-- Apenas service_role pode acessar esta tabela
DROP POLICY IF EXISTS email_verification_tokens_service_only ON email_verification_tokens;
CREATE POLICY email_verification_tokens_service_only
  ON email_verification_tokens FOR ALL
  USING (false)
  WITH CHECK (false);

-- Tabela para tokens de recuperação de senha
CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_password_reset_tokens_user
  ON password_reset_tokens(user_id);

CREATE INDEX IF NOT EXISTS idx_password_reset_tokens_expires
  ON password_reset_tokens(expires_at)
  WHERE used_at IS NULL;

ALTER TABLE password_reset_tokens ENABLE ROW LEVEL SECURITY;

-- Apenas service_role pode acessar esta tabela
DROP POLICY IF EXISTS password_reset_tokens_service_only ON password_reset_tokens;
CREATE POLICY password_reset_tokens_service_only
  ON password_reset_tokens FOR ALL
  USING (false)
  WITH CHECK (false);