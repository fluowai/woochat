-- 091_vertical_modules
-- Adds the first vertical modules without changing existing account data.

INSERT INTO modules (code, name, description, category, is_active, is_core, sort_order)
VALUES
  ('legal_services', 'Módulo jurídico', 'Triagem de demandas, consultas, prazos e contratação para escritórios.', 'vertical', TRUE, FALSE, 240),
  ('automotive', 'Módulo automotivo', 'Clientes, veículos, orçamentos, serviços e revisões.', 'vertical', TRUE, FALSE, 250)
ON CONFLICT (code) DO UPDATE SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  category = EXCLUDED.category,
  is_active = EXCLUDED.is_active,
  sort_order = EXCLUDED.sort_order,
  updated_at = NOW();

INSERT INTO plan_modules (plan_id, module_id, enabled)
SELECT p.id, m.id, (p.code <> 'starter')
FROM plans p
JOIN modules m ON m.code IN ('legal_services', 'automotive')
ON CONFLICT (plan_id, module_id) DO NOTHING;
