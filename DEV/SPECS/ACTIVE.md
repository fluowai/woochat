# SPEC ATIVA — Woodesk Comercial

Status: **Todas as 6 Etapas do Roadmap codificadas, testadas e integradas.**
Atualizado: 2026-10-12.

## Objetivo

Transformar o fork `wacrm-main` no produto comercial **Woodesk Comercial** (Wootech):
CRM de atendimento, automação e vendas por WhatsApp com IA, operável em três
modalidades independentes — **SaaS direto**, **revenda normal** e **revenda
white label** — preservando a licença MIT e os avisos de copyright.

Primeiro segmento vertical: **imobiliárias** (8 etapas de funil comercial).

## Status de Execução por Etapa

1. **Diagnóstico**: Matriz do estado atual + arquitetura alvo + backlog priorizado. ✅
2. **Piloto funcional**: Marca Woodesk, provedor Meta Live, multi-canais, tarefas, segmento imobiliário, templates de automação (`real_estate_lead`, `real_estate_visit_reminder`, `real_estate_feedback`), IA de qualificação sem alucinação de imóvel (`qualification.ts`). ✅
3. **SaaS**: Migração 048 (`platform_members`, `plans`, `plan_limits`, `subscriptions`, `usage_counters`, `audit_log`), enforcement de limites no backend (`src/lib/saas/limits.ts`, `subscriptions.ts`, `audit.ts`), Mega Admin (`src/app/(dashboard)/platform/page.tsx`), adaptador de gateway sandbox. ✅
4. **Revenda**: Migração 049 (`resellers`, `reseller_members`, `accounts.reseller_id`), isolamento estrito via RLS, backend de revenda (`src/lib/resellers/resellers.ts`), Super Admin Portal (`src/app/(dashboard)/reseller/page.tsx`). ✅
5. **White label & Licenciamento**: Migração 050 (`licenses`, `brand_settings`), validador criptográfico de licenças offline com tolerância/grace period (`src/lib/licensing/validator.ts`), resolução dinâmica de marca (`src/lib/branding/resolver.ts`), Dockerfile e compose parametrizados com `NEXT_PUBLIC_BRAND_*`, template de stack Portainer (`docs/deployment-portainer.md`). ✅
6. **Integrações e Operação**: Guias de integração com n8n (`docs/integrations/n8n.md`) e Typebot (`docs/integrations/typebot.md`), healthcheck de produção (`/api/health`), padronização de pacotes para `woodesk-comercial`. ✅

## Critérios de aceite (globais)

- Build, typecheck, lint e testes passam (100% verde). ✅
- Empresas e revendas isoladas via RLS; limites aplicados no servidor. ✅
- Ações administrativas bloqueadas sem permissão adequada. ✅
- Automações não duplicam envios; falha de IA ou licensing não interrompe atendimento humano. ✅
- Dockerfile, compose e Portainer documentados. ✅
