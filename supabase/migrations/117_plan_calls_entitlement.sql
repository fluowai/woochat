-- 117_plan_calls_entitlement
-- Libera chamadas, Discadora e Voice SDR em todos os planos comerciais.
-- A migração é aditiva e corrige contas existentes provisionadas antes dessa
-- funcionalidade ser incluída no catálogo de módulos.

UPDATE plan_modules pm
SET enabled = TRUE,
    updated_at = NOW()
FROM modules m
WHERE pm.module_id = m.id
  AND m.code = 'calls';

-- Preserva uma escolha manual explícita do administrador.
UPDATE account_modules
SET enabled = TRUE,
    updated_at = NOW()
WHERE module_code = 'calls'
  AND source = 'preset';

-- Novas contas de qualquer segmento já recebem chamadas no preset.
CREATE OR REPLACE FUNCTION public.apply_niche_module_preset(
  p_account_id UUID,
  p_segment TEXT,
  p_preserve_manual BOOLEAN DEFAULT FALSE
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_segment TEXT;
  v_enabled_codes TEXT[];
BEGIN
  v_segment := CASE LOWER(BTRIM(COALESCE(p_segment, '')))
    WHEN 'imobiliarias' THEN 'imobiliarias'
    WHEN 'clinicas' THEN 'clinicas'
    WHEN 'advocacia' THEN 'advocacia'
    WHEN 'automotivo' THEN 'automotivo'
    WHEN 'barbearia' THEN 'barbearia'
    WHEN 'home_care' THEN 'home_care'
    WHEN 'vendas_b2b' THEN 'vendas_b2b'
    WHEN 'servicos' THEN 'servicos'
    WHEN 'infoprodutos' THEN 'infoprodutos'
    WHEN 'comercio_local' THEN 'comercio_local'
    ELSE 'generico'
  END;

  -- Chamadas ficam disponíveis em todos os segmentos; os demais módulos
  -- continuam seguindo o posicionamento específico de cada nicho.
  v_enabled_codes := ARRAY['crm', 'inbox', 'tasks', 'calls'];

  CASE v_segment
    WHEN 'imobiliarias' THEN v_enabled_codes := v_enabled_codes || ARRAY['ai_agents','automations','broadcasts','real_estate','whatsapp_meta','whatsapp_qr'];
    WHEN 'clinicas' THEN v_enabled_codes := v_enabled_codes || ARRAY['ai_agents','automations','broadcasts','medical_clinic','whatsapp_meta','whatsapp_qr'];
    WHEN 'advocacia' THEN v_enabled_codes := v_enabled_codes || ARRAY['ai_agents','automations','legal_services','whatsapp_meta','whatsapp_qr'];
    WHEN 'automotivo' THEN v_enabled_codes := v_enabled_codes || ARRAY['automations','broadcasts','automotive','whatsapp_meta','whatsapp_qr'];
    WHEN 'barbearia' THEN v_enabled_codes := v_enabled_codes || ARRAY['ai_agents','automations','broadcasts','barbershop','whatsapp_meta','whatsapp_qr'];
    WHEN 'home_care' THEN v_enabled_codes := v_enabled_codes || ARRAY['ai_agents','automations','whatsapp_meta','whatsapp_qr'];
    WHEN 'vendas_b2b' THEN v_enabled_codes := v_enabled_codes || ARRAY['prospecting','cadences','radar_cnpj','ai_agents','automations','flows','whatsapp_meta','whatsapp_qr'];
    WHEN 'servicos' THEN v_enabled_codes := v_enabled_codes || ARRAY['ai_agents','automations','broadcasts','whatsapp_meta','whatsapp_qr'];
    WHEN 'infoprodutos' THEN v_enabled_codes := v_enabled_codes || ARRAY['flows','broadcasts','automations','ai_agents','whatsapp_meta','whatsapp_qr'];
    WHEN 'comercio_local' THEN v_enabled_codes := v_enabled_codes || ARRAY['ai_agents','automations','broadcasts','whatsapp_meta','whatsapp_qr'];
    ELSE v_enabled_codes := v_enabled_codes || ARRAY['ai_agents','automations','whatsapp_meta','whatsapp_qr'];
  END CASE;

  INSERT INTO public.account_modules (account_id, module_code, enabled, source)
  SELECT p_account_id, m.code, (m.is_core OR m.code = ANY(v_enabled_codes)), 'preset'
  FROM public.modules m
  WHERE m.is_active = TRUE
  ON CONFLICT (account_id, module_code) DO UPDATE
    SET enabled = EXCLUDED.enabled,
        source = 'preset',
        updated_at = NOW()
    WHERE NOT (p_preserve_manual AND account_modules.source = 'manual');
END;
$$;

ALTER FUNCTION public.apply_niche_module_preset(UUID, TEXT, BOOLEAN) OWNER TO postgres;
