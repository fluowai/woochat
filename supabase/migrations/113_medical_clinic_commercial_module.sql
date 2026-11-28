-- Módulo comercial para clínicas. A ativação por conta é deliberadamente
-- manual e deve ser feita somente por Mega Admin ou Super Admin.
INSERT INTO public.modules (code, name, description, category, is_active, is_core, sort_order)
VALUES (
  'medical_clinic_commercial',
  'Clínica Comercial IA',
  'Agenda de pacientes, confirmação, pagamento de sinal e reativação comercial.',
  'vertical', TRUE, FALSE, 215
)
ON CONFLICT (code) DO UPDATE SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  category = EXCLUDED.category,
  is_active = EXCLUDED.is_active,
  sort_order = EXCLUDED.sort_order,
  updated_at = NOW();

-- O módulo não é liberado automaticamente por nenhum plano.
INSERT INTO public.plan_modules (plan_id, module_id, enabled)
SELECT p.id, m.id, FALSE
FROM public.plans p
JOIN public.modules m ON m.code = 'medical_clinic_commercial'
ON CONFLICT (plan_id, module_id) DO UPDATE SET enabled = FALSE;
