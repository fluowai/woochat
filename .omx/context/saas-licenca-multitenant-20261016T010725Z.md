# Context Snapshot — SaaS Multi-Nível com Licença de Stack e Credenciais BYO (Supabase/MinIO)

- Slug: `saas-licenca-multitenant`
- Timestamp: 20261016T010725Z
- Mode: consensus (ralplan), deliberate (auth/security + multi-tenant)

## Task statement
Planejar (e depois criar) a evolução do WACRM/Woodesk para SaaS com 3 níveis (Mega Admin, Super Admin, usuário normal), onde:
1. Mega Admin controla licenças que validam o direito de "subir uma stack"; sem licença válida a stack não sobe/funciona.
2. Cada Super Admin (revenda) cadastra as próprias credenciais de Supabase e MinIO.
3. Analisar/decidir o modelo de hospedagem das stacks dos Super Admin: (a) o revenda gera/sobe a própria stack, ou (b) hospedamos na nossa VPS (app compartilhada) mas dados/armazenamento ficam no Supabase/MinIO do próprio revenda — para não lotar nosso servidor.

## Desired outcome
Plano aprovado (consenso Planner→Architect→Critic) com ADR, arquitetura, modelo de licenciamento, modelo de credenciais, análise das opções de hosting com recomendação, passos de implementação testáveis, riscos e verificação.

## Known facts/evidence (codebase)
- Produto: fork `woodesk-comercial` v0.8.0, Next.js 16.3.8 App Router (`wacrm-main/`), React 19, TS ~6, Tailwind v4, Vitest 4; sem ORM (SQL puro + migrações em `supabase/migrations/` 000–050).
- Auth: Supabase Auth + `@supabase/ssr`; middleware protege rotas (`wacrm-main/src/middleware.ts:78`).
- Hierarquia existente (aditiva):
  - `platform_members(role: mega_admin|support)` → `is_platform_member()` — migração `048_woodesk_saas_platform.sql:21-44`.
  - `reseller_members(role: super_admin|support)` → `is_reseller_member()` — migração `049_woodesk_resellers.sql:44`.
  - Conta/equipe: `owner|admin|agent|viewer` (`017_account_sharing.sql:62`, `src/lib/auth/roles.ts:19`).
- SaaS/billing: `plans`, `plan_limits`, `subscriptions`, `usage_counters`, `audit_log` (048); libs `src/lib/saas/*`; gateway apenas sandbox (`gateway.ts:45`).
- Licenciamento white-label offline: tabela `licenses` + validador HMAC-SHA256 com grace period (`src/lib/licensing/validator.ts:5,32`; migração `050_woodesk_whitelabel_licenses.sql:16`).
- Revenda: `resellers`, `reseller_members`, `accounts.reseller_id` (049); UI `/reseller` (`src/app/(dashboard)/reseller/page.tsx`); Mega Admin UI `/platform` (`.../platform/page.tsx`).
- Storage: apenas Supabase Storage (buckets avatars/flow-media/chat-media; helper `src/lib/storage/upload-media.ts:7`); ZERO código MinIO/S3 (grep negativo `minio|S3Client|@aws-sdk`).
- Padrão BYO-key criptografada AES-256-GCM já existe para IA (`ai_configs`, migração 046, `src/lib/ai/*`).
- Docker: `Dockerfile` standalone multi-stage, `docker-compose.yml` app única, docs `docs/docker.md` e `docs/deployment-portainer.md` (stacks Swarm) — termo "stack" já é vocabulário do projeto.
- GAP CRÍTICO: `checkResourceLimit`, `getAccountSubscription`, `assignPlanToAccount`, `evaluateLicenseValidity`, `resolveBrandIdentity` só são referenciados por testes — enforcement não está plugado nas rotas `src/app/api/**`.
- SEGURANÇA: credenciais Supabase reais em texto plano em `.env.local`, `DEV/HANDOFF.md:25`, `DEV/WORKLOG.md:30`.
- Migrações: `npm run db:migrate` → `scripts/migrate.mjs` (pg + DATABASE_URL, idempotente, registra em `_woodesk_migrations`).
- Turbopack panica em caminho com acento/`Á` → usar `--webpack` (DEV/CONTEXT.md).

## Constraints
- Não lotar a VPS do projetista com dados dos revendidos (dados/armazenamento devem ficar na infra do revenda quando possível).
- Licença deve ser validável mesmo com stack fora do nosso controle (revenda auto-hospedada) → validação online + grace offline assinada (padrão já existente no validator).
- Credenciais do revenda (service_role, MinIO secret) são extremamente sensíveis → cifrar em repouso, nunca em NEXT_PUBLIC, nunca em logs.
- Stack do app: Next.js standalone via Docker; Supabase externo.
- Manter compatibilidade com migrações existentes (aditivas/idempotentes).
- i18n pt/en/es/ko obrigatório para novas telas.

## Unknowns / open questions
- Decisão do usuário sobre modelo de hosting (A self-hosted / B hosted compartilhado com data-plane do revenda / C híbrido) — análise e recomendação pedidas.
- Se "subir a stack" = deploy Docker (compose/swarm) do app white-label pelo revenda, ou provisionamento gerenciado pela plataforma. Evidência (docs Portainer + contexto) sugere deploy Docker.
- Quantos revendidos simultâneos esperados (afeta se shared-app-tier multi-tenant por host resolve).
- Meio de pagamento real para licenças (gateways stripe/asaas ainda não implementados).

## Likely touchpoints
- `supabase/migrations/051+` (novas tabelas: licenças de stack, credenciais de infra do revenda, hosts/tenants)
- `src/lib/licensing/*` (extensão do validator), `src/lib/saas/*`, `src/lib/resellers/*`
- `src/lib/storage/*` (adaptador MinIO/S3), `src/lib/supabase/*` (clients)
- `src/middleware.ts` (resolução tenant + gate de licença)
- `src/app/(dashboard)/platform/*`, `src/app/(dashboard)/reseller/*`, rotas `api/platform/*`, `api/reseller/*`
- `Dockerfile`/`docker-compose.yml` (env por tenant, health/license gate no boot)
