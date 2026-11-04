# Relatório de Auditoria Estratégica: Woodesk Comercial (wacrm-main) vs Chatwoot

## 1. Visão Geral do Projeto

**Projeto:** Woodesk Comercial — CRM de atendimento, automação e vendas pelo WhatsApp com IA, operável em SaaS, revenda e white label. Derivado do wacrm (MIT) da Wootech.

**Versão:** 0.8.0 (package.json:3)
**Licença:** MIT
**Stack:** Next.js 16 (App Router), React 19, TypeScript, Tailwind v4, Supabase (Postgres + Auth + Storage + RLS)

**Evidências:** wacrm-main/package.json:1-104, wacrm-main/README.md:1-190

---

## 2. Arquitetura do Sistema

O sistema segue arquitetura monolítica Next.js com:
- **Frontend:** Next.js App Router com React 19, componentes em `src/components/`, rotas em `src/app/(dashboard)/` e `src/app/(auth)/`
- **Backend:** API Routes em `src/app/api/`, server actions, Supabase RLS
- **Banco de dados:** PostgreSQL via Supabase com 60+ migrações SQL em `supabase/migrations/`
- **Multi-tenancy:** Tenant propagation via cookie `woodesk-tenant` (src/lib/tenancy/tenant-propagation.ts)
- **WhatsApp:** Provider abstraction (meta, wa-akg/woohub, evolution stub, wuzapi stub) em src/lib/whatsapp/providers/
- **AI:** BYO key (OpenAI, Anthropic, OpenAI-compatible) em src/lib/ai/providers/
- **Licensing:** Sistema de licenças para stacks self-hosted em src/lib/licensing/

**Evidências:** src/lib/whatsapp/providers/types.ts, src/lib/tenancy/tenant-propagation.ts, supabase/migrations/048_woodesk_saas_platform.sql

---

## 3. Backend e API

**API Routes:** ~70 endpoints em src/app/api/
- `/api/whatsapp/*` — config, send, webhook, templates, broadcast, media, calls, instances
- `/api/v1/*` — public REST API (contacts, conversations, messages, broadcasts, webhooks, leads, me)
- `/api/ai/*` — config, draft, autoreply, knowledge, playground, usage, test
- `/api/automations/*` — CRUD, engine, cron
- `/api/flows/*` — visual flow builder, runs, cron
- `/api/account/*` — members, invitations, transfer-ownership, api-keys
- `/api/platform/*` — licenses, resellers, stacks (mega admin)
- `/api/reseller/*` — companies, infra, license, stack
- `/api/n8n/*` — connection, workflows, executions
- `/api/voice/*` — STT, TTS
- `/api/contacts/*`, `/api/health`, `/api/quick-replies`, `/api/media`

**Core modules em src/lib/:** 30+ diretórios (whatsapp, ai, automations, flows, contacts, conversations, inbox, n8n, licensing, saas, resellers, tenancy, crypto, auth, etc.)

**Evidências:** src/app/api/whatsapp/send/route.ts, src/lib/whatsapp/send-message.ts, docs/public-api.md

---

## 4. Frontend e UX

**Dashboard routes:** admin, agents, automations, broadcasts, calls, channels, contacts, dashboard, flows, inbox, notifications, pipelines, platform, reseller, settings, tasks
**Auth routes:** login, signup, forgot-password, reset-password, callback
**Components:** 30+ diretórios de componentes (inbox, contacts, flows, automations, broadcasts, settings, etc.)
**i18n:** next-intl com 4 idiomas (en, pt, es, ko) em messages/

**Evidências:** src/app/(dashboard)/, src/components/, messages/

---

## 5. Banco de Dados e Migrações

**60+ migrações SQL** em supabase/migrations/ (001-059), cobrindo:
- Schema inicial (001)
- Pipelines (002), broadcasts (003, 005), automations (006, 007), flows (010)
- Account sharing/multi-user (017-020)
- API keys (026), webhooks (028), notifications (027)
- AI reply + knowledge base (029-033)
- Interactive messages (035), conversation dedup (036)
- Inbound media mirror (039), storage scoping (043)
- SaaS platform (048), resellers (049), whitelabel licenses (050)
- Stacks (051), n8n (056-057), tenant hosts (053)
- WhatsApp channels (051, 055)

**Migration runner:** scripts/migrate.mjs (executa via pg, gera SQL consolidado 000_FULL_DATABASE_SETUP.sql)
**CI verification:** supabase/ci/verify-schema.sql

**Evidências:** supabase/migrations/001_initial_schema.sql, supabase/migrations/048_woodesk_saas_platform.sql, scripts/migrate.mjs

---

## 6. Integrações Externas

- **WhatsApp:** Meta Cloud API (oficial), WA-AKG/Baileys (QR), stubs Evolution/WuzAPI
- **AI:** OpenAI, Anthropic, OpenAI-compatible endpoints
- **Storage:** AWS S3 (presigned URLs), Supabase Storage
- **n8n:** Workflows, executions, connection test
- **Voice:** STT/TTS endpoints
- **MCP:** Model Context Protocol server (mcp-server/) publicado como wacrm-mcp no npm
- **Public API:** /api/v1 com API keys scoped, rate limiting, webhooks outbound

**Evidências:** src/lib/whatsapp/providers/, src/lib/ai/providers/, src/lib/n8n/, docs/mcp.md, docs/public-api.md

---

## 7. Testes e Qualidade

**Framework:** Vitest (vitest.config.ts)
**Testes:** ~80 arquivos *.test.ts em src/
- WhatsApp: meta-api, send-message, webhook-signature, templates, encryption, providers registry
- AI: usage, query, qualification, providers (openai-compatible)
- Auth: routing, roles, invitations, callback, api-context, account
- Automations: validate, templates, engine, builder-tree
- Contacts: tags, parse-csv, dedupe
- n8n: store, host-guard, header, dispatch, client
- Licensing: verify-request, validator, stack-license, reseller-license, license-status, license-gate, boot-gate
- Saas: schema-drift, saas, provisioning
- Webhooks: ssrf, sign, events, endpoints, deliver
- CI: GitHub Actions (.github/workflows/ci.yml) com lint, typecheck, build

**Evidências:** vitest.config.ts, src/lib/whatsapp/providers/registry.test.ts, .github/workflows/ci.yml

---

## 8. Comparação com Chatwoot

| Dimensão | Woodesk Comercial | Chatwoot |
|---|---|---|
| **Canal primário** | WhatsApp (Meta Cloud API + Baileys) | Multi-canal (WhatsApp, email, Instagram, Telegram, web chat, etc.) |
| **Arquitetura** | Next.js monolito + Supabase | Rails + Vue + PostgreSQL/Redis |
| **Multi-tenancy** | Account-scoped com RLS Supabase | Multi-tenant com account_id |
| **AI** | BYO key (OpenAI/Anthropic/OpenAI-compat), knowledge base RAG | AI agents, bots, automations |
| **Automação** | Visual flow builder, no-code automations | Automation rules, bots, macros |
| **CRM/Vendas** | Pipelines Kanban, deals, contacts, tasks, segments | Contatos, conversas, labels, custom attributes |
| **Broadcasts** | Meta templates, delivery/read tracking | Broadcast campaigns |
| **API pública** | /api/v1 com scoped keys, webhooks | REST API + webhooks |
| **MCP** | wacrm-mcp (npm) | Não verificado (não verificado) |
| **Licensing/Reseller** | Sistema completo de licenças, resellers, stacks | SaaS/enterprise editions |
| **Self-host** | Docker + Supabase self-host | Docker + Rails |
| **i18n** | 4 idiomas (en, pt, es, ko) | Muitos idiomas |
| **Voice** | STT/TTS, chamadas WhatsApp | Não verificado |

**Forças do Woodesk vs Chatwoot:** Foco profundo em WhatsApp, BYO AI keys, visual flow builder, sistema de licenciamento/reseller, MCP integration.
**Gaps vs Chatwoot:** Multi-canal limitado (primariamente WhatsApp), sem suporte a email/Instagram/Telegram nativo, sem macros/automação de regras complexas como Chatwoot.

**Evidências:** README.md, docs/public-api.md, docs/mcp.md

---

## 9. Pontos Fortes (5)

1. **Provider abstraction para WhatsApp** — Interface `WhatsAppProvider` com capabilities explícitas (meta, wa-akg, stubs evolution/wuzapi). Evidência: src/lib/whatsapp/providers/types.ts, registry.ts
2. **BYO AI keys com RAG** — Suporte a OpenAI, Anthropic, OpenAI-compatible + knowledge base com retrieval híbrido (full-text + pgvector). Evidência: src/lib/ai/providers/, src/lib/ai/defaults.ts
3. **Sistema de licenciamento/reseller completo** — Platform members, plans, subscriptions, usage counters, audit log, resellers, stacks, whitelabel. Evidência: supabase/migrations/048-059, src/lib/licensing/
4. **API pública robusta** — /api/v1 com scoped keys, rate limiting, webhooks outbound com HMAC, paginação keyset. Evidência: docs/public-api.md, src/app/api/v1/
5. **Visual flow builder + automations** — No-code automations com triggers, branches, waits, webhooks; visual flow builder com xyflow. Evidência: src/lib/flows/, src/lib/automations/, src/components/flows/

---

## 10. Lacunas (5)

1. **Multi-canal limitado** — Apenas WhatsApp (Meta + Baileys). Sem email, Instagram, Telegram, web chat nativos. Evidência: src/lib/whatsapp/providers/ (apenas meta, wa-akg, stubs)
2. **Rate limiting in-memory per-process** — Não compartilhado entre instâncias. Evidência: docs/public-api.md (seção Rate limits)
3. **Webhooks best-effort sem retry durable** — Sem fila de entrega com backoff. Evidência: docs/public-api.md (Delivery semantics)
4. **CSP em Report-Only** — Não enforce ainda. Evidência: next.config.ts:39 (Content-Security-Policy-Report-Only)
5. **Testes E2E/integration limitados** — Apenas unit tests (vitest node). Sem testes de integração com Supabase/Meta reais. Evidência: vitest.config.ts (environment: node)

---

## 11. Oportunidades (5)

1. **Implementar Evolution/WuzAPI providers** — Stubs já declarados, falta implementação para QR connect não-Meta. Evidência: src/lib/whatsapp/providers/registry.ts (evolution, wuzapi stubs)
2. **Adicionar canais além de WhatsApp** — Email, Instagram, Telegram via abstração de provider. Evidência: src/lib/whatsapp/providers/types.ts (interface genérica)
3. **Fila de webhooks durável** — Retry com backoff para delivery confiável. Evidência: docs/public-api.md (roadmap)
4. **Multi-tenant Supabase por tenant** — Tenant propagation já existe, mas cada tenant usa mesmo Supabase. Evidência: src/lib/tenancy/tenant-propagation.ts
5. **Expansão de API pública** — Deals/pipelines, templates, flows (listados no roadmap). Evidência: docs/public-api.md (Roadmap)

---

## 12. Recomendações de Arquitetura (3)

1. **Extrair serviço de WhatsApp para microserviço** — O provider abstraction já existe; isolar envio/recebimento em serviço dedicado para escalar independentemente. Evidência: src/lib/whatsapp/providers/
2. **Implementar fila de mensagens (Redis/BullMQ)** — Para broadcasts grandes e webhooks, substituir in-memory por fila durável. Evidência: docs/public-api.md (rate limiting per-process)
3. **Adicionar camada de cache (Redis)** — Para sessões, rate limiting compartilhado e cache de queries frequentes. Evidência: src/lib/rate-limit.ts (nota sobre Redis/Upstash)

---

## 13. Iniciativas (10)

1. Implementar Evolution API provider (QR connect)
2. Implementar WuzAPI provider
3. Adicionar canal de email (SMTP/IMAP)
4. Adicionar canal Instagram (Meta Graph API)
5. Implementar fila de webhooks com retry/backoff
6. Migrar rate limiting para Redis compartilhado
7. Adicionar testes E2E com Playwright
8. Implementar CSP enforcement (remover Report-Only)
9. Expandir API pública (deals, templates, flows)
10. Adicionar suporte a múltiplos idiomas de knowledge base

---

## 14. Dúvidas e Pontos Não Verificados

- Chatwoot: não foi possível acessar código-fonte do Chatwoot para comparação detalhada. A comparação foi feita com base em conhecimento geral do produto. Marcar como "não verificado" onde aplicável.
- WA-AKG provider: implementação parcial (falta sendInteractiveButtons, sendInteractiveList com fallback para texto). Evidência: src/lib/whatsapp/providers/wa-akg-provider.ts:163-187
- Evolução/WuzAPI: declarados como stubs, não implementados. Evidência: src/lib/whatsapp/providers/registry.ts:58-85
- Multi-tenant Supabase: tenant propagation existe, mas não foi verificado se cada tenant tem Supabase próprio ou compartilhado. Evidência: src/lib/tenancy/tenant-propagation.ts
- Voice/calls: funcionalidade presente mas não verificada em profundidade. Evidência: src/lib/whatsapp/calls/, src/components/calls/
- n8n integration: presente mas não verificada em profundidade. Evidência: src/lib/n8n/

---

## 15. Evidências e Fontes

- wacrm-main/package.json — dependências, scripts
- wacrm-main/README.md — descrição do produto, stack, features
- wacrm-main/next.config.ts — segurança, CSP, headers
- wacrm-main/vitest.config.ts — configuração de testes
- wacrm-main/supabase/migrations/ — 60+ migrações SQL
- wacrm-main/scripts/migrate.mjs — migration runner
- wacrm-main/src/lib/whatsapp/providers/ — provider abstraction
- wacrm-main/src/lib/ai/providers/ — AI providers
- wacrm-main/src/lib/tenancy/ — multi-tenancy
- wacrm-main/src/lib/licensing/ — licensing system
- wacrm-main/src/lib/n8n/ — n8n integration
- wacrm-main/docs/public-api.md — public API docs
- wacrm-main/docs/mcp.md — MCP server docs
- wacrm-main/docs/multi-waba.md — multi-WABA setup
- wacrm-main/CHANGELOG.md — histórico de versões
- wacrm-main/.github/workflows/ci.yml — CI pipeline

---

## 16. Resumo Executivo

O Woodesk Comercial é um CRM de atendimento WhatsApp auto-hospedável derivado do wacrm, com foco profundo em WhatsApp (Meta Cloud API + Baileys), AI BYO-key com RAG, visual flow builder, sistema completo de licenciamento/reseller/whitelabel, API pública robusta e MCP integration. Comparado ao Chatwoot, destaca-se pelo foco em WhatsApp, sistema de licenciamento e MCP, mas apresenta gaps em multi-canal (apenas WhatsApp), rate limiting in-memory, webhooks best-effort e testes E2E. As principais oportunidades são implementar providers Evolution/WuzAPI, adicionar canais (email, Instagram), implementar fila de webhooks durável e expandir a API pública.

---

### Resumo Final

**5 Strengths:**
1. Provider abstraction para WhatsApp com capabilities explícitas
2. BYO AI keys com RAG (OpenAI, Anthropic, OpenAI-compat)
3. Sistema de licenciamento/reseller/whitelabel completo
4. API pública robusta com scoped keys, rate limiting, webhooks
5. Visual flow builder + no-code automations

**5 Gaps:**
1. Multi-canal limitado (apenas WhatsApp)
2. Rate limiting in-memory per-process
3. Webhooks best-effort sem retry durable
4. CSP em Report-Only (não enforce)
5. Testes E2E/integration limitados

**5 Opportunities:**
1. Implementar Evolution/WuzAPI providers (QR connect)
2. Adicionar canais além de WhatsApp (email, Instagram, Telegram)
3. Fila de webhooks durável com retry/backoff
4. Multi-tenant Supabase por tenant
5. Expansão de API pública (deals, templates, flows)

**3 Architecture Recommendations:**
1. Extrair serviço de WhatsApp para microserviço
2. Implementar fila de mensagens (Redis/BullMQ)
3. Adicionar camada de cache (Redis)

**10 Initiatives:**
1. Implementar Evolution API provider
2. Implementar WuzAPI provider
3. Adicionar canal de email (SMTP/IMAP)
4. Adicionar canal Instagram (Meta Graph API)
5. Implementar fila de webhooks com retry/backoff
6. Migrar rate limiting para Redis compartilhado
7. Adicionar testes E2E com Playwright
8. Implementar CSP enforcement
9. Expandir API pública (deals, templates, flows)
10. Adicionar suporte a múltiplos idiomas de knowledge base

**Dúvidas:**
- Chatwoot: comparação baseada em conhecimento geral, não em código-fonte verificado
- WA-AKG provider: implementação parcial
- Multi-tenant Supabase: não verificado se cada tenant tem Supabase próprio
- Voice/calls e n8n: funcionalidades presentes mas não verificadas em profundidade