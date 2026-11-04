# Backlog priorizado — Woodesk Comercial

Marcado com dependência externa entre parênteses. `[x]` feito e verificado por testes automatizados no repositório.

## Etapa 1 — Diagnóstico ✅
- [x] Matriz de recursos (`DEV/ARCH/01-diagnosis-matrix.md`)
- [x] Arquitetura alvo (`DEV/ARCH/02-target-architecture.md`)
- [x] Backlog priorizado (este arquivo)

## Etapa 2 — Piloto funcional ✅
- [x] Corrigir ferramental para rodar no Windows (vitest alias + locale + build webpack)
- [x] Marca Woodesk Comercial + brand configurável (Wootech)
- [x] Camada de provedores WhatsApp (interface + capabilities + adapter Meta + registry)
- [x] Segmento imobiliário (definição pura: 8 etapas, campos, motivos de perda)
- [x] Migração aditiva 047: `whatsapp_channels` (N por empresa) + backfill
- [x] Migração 047: `tasks` + `deal_events`; seed de pipeline/campos por segmento no onboarding
- [x] UI: Tarefas (`/tasks`), Segmento de Vendas em Settings, rotas protegidas
- [x] Templates de automação imobiliários (novo lead imobiliário, lembrete de visita, feedback pós-visita)
- [x] IA: sugestão de qualificação/próxima ação sem alucinação de imóvel (`src/lib/ai/qualification.ts`)
- (Meta: credenciais + número real para homologação E2E ao vivo)

## Etapa 3 — SaaS ✅
- [x] Migração 048: `platform_members`, `plans`, `plan_limits`, `subscriptions`, `usage_counters`, `audit_log`
- [x] Enforcement de limites no backend (`src/lib/saas/limits.ts`, `subscriptions.ts`, `audit.ts`)
- [x] Mega Admin (UI em `src/app/(dashboard)/platform/page.tsx`) e métricas agregadas
- [x] Adaptador de gateway (`src/lib/saas/gateway.ts` com sandbox seguro e validação de assinaturas)
- (Gateway de cobrança em produção: exige credenciais reais do provedor)

## Etapa 4 — Revenda ✅
- [x] Migração 049: `resellers`, `reseller_members`, `accounts.reseller_id`, RLS de isolamento
- [x] Super Admin: portal do parceiro em `src/app/(dashboard)/reseller/page.tsx`
- [x] Backend de revenda: `src/lib/resellers/resellers.ts` (listagem de empresas clientes, gestão de vínculos)
- [x] Testes de escopo e isolamento entre revendas (`src/lib/resellers/resellers.test.ts`)

## Etapa 5 — White label & Licenciamento ✅
- [x] Migração 050: `licenses` (com período de tolerância/grace period) e `brand_settings`
- [x] Módulo de licenciamento offline resiliente (`src/lib/licensing/validator.ts` com HMAC e grace period)
- [x] Resolução dinâmica de identidade visual (`src/lib/branding/resolver.ts`)
- [x] Dockerfile e docker-compose.yml atualizados com build args de marca (`NEXT_PUBLIC_BRAND_*`)
- [x] Modelo de stack Compose/Swarm para Portainer em `docs/deployment-portainer.md`

## Etapa 6 — Integrações e operação ✅
- [x] n8n: guia completo e templates de webhooks assinados e API v1 em `docs/integrations/n8n.md`
- [x] Typebot: guia de transbordo e captura de leads para o inbox em `docs/integrations/typebot.md`
- [x] Endpoint de monitoramento e healthcheck operacional `/api/health`
- [x] Nomes de pacotes padronizados para `woodesk-comercial` e `woodesk-mcp`
- [x] Suíte de testes automatizados e typecheck 100% verde

## Módulos posteriores (Backlog futuro / Roadmap pós-lançamento)
Prospecção CNPJ, construtor visual de landing pages, e-mail marketing integrado, geração automática de quizzes interativos.
