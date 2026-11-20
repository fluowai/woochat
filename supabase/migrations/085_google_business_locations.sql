-- Migration 085: Google Meu Negócio & Locais Próximos (Places Near Me)
-- Suporte a filiais, busca geográfica por raio/proximidade (Haversine), link de rotas do Google Maps e avaliações.

CREATE TABLE IF NOT EXISTS place_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  rank INT NOT NULL DEFAULT 10,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT place_categories_account_name_key UNIQUE (account_id, name)
);

CREATE TABLE IF NOT EXISTS place_locations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  category_id UUID REFERENCES place_categories(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  address TEXT,
  phone TEXT,
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  google_place_id TEXT,
  google_maps_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT place_locations_latitude_check CHECK (latitude BETWEEN -90 AND 90),
  CONSTRAINT place_locations_longitude_check CHECK (longitude BETWEEN -180 AND 180)
);

CREATE TABLE IF NOT EXISTS google_business_configs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE UNIQUE,
  business_name TEXT,
  main_place_id TEXT,
  review_link TEXT,
  auto_review_request BOOLEAN NOT NULL DEFAULT FALSE,
  min_satisfaction_score INT NOT NULL DEFAULT 4,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_place_locations_account ON place_locations(account_id);
CREATE INDEX IF NOT EXISTS idx_place_locations_category ON place_locations(category_id);
CREATE INDEX IF NOT EXISTS idx_place_categories_account ON place_categories(account_id);

ALTER TABLE place_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE place_locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE google_business_configs ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  CREATE POLICY "Membros acessam categorias da conta" ON place_categories
    FOR ALL USING (account_id IN (SELECT account_id FROM account_members WHERE user_id = auth.uid()));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE POLICY "Membros acessam locais da conta" ON place_locations
    FOR ALL USING (account_id IN (SELECT account_id FROM account_members WHERE user_id = auth.uid()));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE POLICY "Membros acessam config google da conta" ON google_business_configs
    FOR ALL USING (account_id IN (SELECT account_id FROM account_members WHERE user_id = auth.uid()));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
