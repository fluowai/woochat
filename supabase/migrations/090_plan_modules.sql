-- 090_plan_modules
-- Additive, idempotent feature entitlements for SaaS plans.

CREATE TABLE IF NOT EXISTS modules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT,
  category TEXT NOT NULL DEFAULT 'core',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  is_core BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS plan_modules (
  plan_id UUID NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
  module_id UUID NOT NULL REFERENCES modules(id) ON DELETE CASCADE,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  config JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (plan_id, module_id)
);

CREATE INDEX IF NOT EXISTS idx_plan_modules_module ON plan_modules(module_id);

ALTER TABLE modules ENABLE ROW LEVEL SECURITY;
ALTER TABLE plan_modules ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS modules_select ON modules;
DROP POLICY IF EXISTS modules_admin ON modules;
CREATE POLICY modules_select ON modules FOR SELECT USING (TRUE);
CREATE POLICY modules_admin ON modules FOR ALL USING (is_platform_member('mega_admin'));

DROP POLICY IF EXISTS plan_modules_select ON plan_modules;
DROP POLICY IF EXISTS plan_modules_admin ON plan_modules;
CREATE POLICY plan_modules_select ON plan_modules FOR SELECT USING (TRUE);
CREATE POLICY plan_modules_admin ON plan_modules FOR ALL USING (is_platform_member('mega_admin'));

INSERT INTO modules (code, name, description, category, is_active, is_core, sort_order)
VALUES
  ('crm', 'CRM e contatos', 'Contatos, negócios e pipeline comercial.', 'core', TRUE, TRUE, 10),
  ('inbox', 'Inbox WhatsApp', 'Central de conversas e atendimento.', 'core', TRUE, TRUE, 20),
  ('automations', 'Automações', 'Automações orientadas a eventos.', 'engagement', TRUE, FALSE, 30),
  ('flows', 'Funis e fluxos', 'Construtor visual de funis e formulários.', 'engagement', TRUE, FALSE, 40),
  ('ai_agents', 'Agentes de IA', 'Agentes, autoatendimento e ações autônomas.', 'ai', TRUE, FALSE, 50),
  ('knowledge_base', 'Base de conhecimento', 'RAG e respostas baseadas em documentos.', 'ai', TRUE, FALSE, 60),
  ('broadcasts', 'Campanhas', 'Disparos e campanhas segmentadas.', 'engagement', TRUE, FALSE, 70),
  ('prospecting', 'Prospecção', 'Busca e importação de novos leads.', 'sales', TRUE, FALSE, 80),
  ('cadences', 'Cadências', 'Sequências comerciais multietapas.', 'sales', TRUE, FALSE, 90),
  ('radar_cnpj', 'Radar CNPJ', 'Prospecção por empresas e dados cadastrais.', 'sales', TRUE, FALSE, 100),
  ('reports_advanced', 'Relatórios avançados', 'Indicadores e análises avançadas.', 'analytics', TRUE, FALSE, 110),
  ('api_access', 'Acesso à API', 'Integrações por API pública.', 'platform', TRUE, FALSE, 120),
  ('whatsapp_meta', 'WhatsApp Meta', 'Conexão oficial com a Meta Cloud API.', 'channels', TRUE, FALSE, 130),
  ('whatsapp_qr', 'WhatsApp QR', 'Conexão por QR Code/WAHA.', 'channels', TRUE, FALSE, 140),
  ('white_label', 'White label', 'Marca e stack personalizadas.', 'platform', TRUE, FALSE, 150),
  ('real_estate', 'Módulo imobiliário', 'Recursos e configuração para imobiliárias.', 'vertical', TRUE, FALSE, 200),
  ('medical_clinic', 'Módulo de clínicas', 'Recursos e configuração para clínicas médicas.', 'vertical', TRUE, FALSE, 210),
  ('construction_store', 'Módulo de materiais', 'Recursos para lojas de materiais de construção.', 'vertical', TRUE, FALSE, 220),
  ('barbershop', 'Módulo de barbearias', 'Recursos para barbearias e estética.', 'vertical', TRUE, FALSE, 230)
ON CONFLICT (code) DO NOTHING;

-- Existing plans remain fully compatible: core capabilities are enabled for all
-- plans, while premium capabilities are progressively enabled by tier.
INSERT INTO plan_modules (plan_id, module_id, enabled)
SELECT p.id, m.id,
  CASE
    WHEN m.is_core THEN TRUE
    WHEN p.code = 'starter' THEN m.code IN ('automations', 'whatsapp_meta')
    WHEN p.code = 'pro' THEN m.code NOT IN ('white_label')
    ELSE TRUE
  END
FROM plans p CROSS JOIN modules m
ON CONFLICT (plan_id, module_id) DO NOTHING;
