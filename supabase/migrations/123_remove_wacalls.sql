-- 123_remove_wacalls
-- Remove o módulo legado de chamadas/Wacalls da superfície comercial.
-- Migrações históricas não são reescritas; esta limpeza é idempotente.

UPDATE public.account_modules
SET enabled = FALSE,
    updated_at = NOW()
WHERE module_code = 'calls';

UPDATE public.plan_modules pm
SET enabled = FALSE,
    updated_at = NOW()
FROM public.modules m
WHERE pm.module_id = m.id
  AND m.code = 'calls';

UPDATE public.modules
SET is_active = FALSE,
    updated_at = NOW()
WHERE code = 'calls';

