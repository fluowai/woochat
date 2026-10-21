# Plano v2: SaaS Multi-Nível com Licença de Stack + Credenciais BYO por Revenda (Supabase/MinIO)

- Task slug: `saas-licenca-multitenant`
- Context snapshot: `.omx/context/saas-licenca-multitenant-20261016T010725Z.md`
- Mode: consensus / deliberate (auth + multi-tenant + security)
- Repo: `wacrm-main/` (Woodesk/WACRM fork, Next.js 16, Supabase)
- Histórico: v1 → v2 incorpora Architect review (verdict REVISE; P0/P1/P2 aplicados — changelog ao final)

---

## RALPLAN-DR Summary

### Principles (3–5)
1. **Fail-closed**: sem licença válida (no modo aplicável) e sem credenciais válidas, nenhum dado de negócio é servido (modo locked; grace é janela assinada, nunca silenciosa).
2. **Segredos cifrados em repouso, nunca no client**: credenciais de revenda (service_role, MinIO secret) em AES-256-GCM com envelope DEK-por-revenda; jamais em `NEXT_PUBLIC_*`, logs ou bundle.
3. **Assinatura assimétrica para licença offline**: segredo de emissão só no control plane; stacks carregam apenas a chave pública (HMAC compartilhado é forjável — é o padrão frágil do validator atual em `src/lib/licensing/validator.ts:5`).
4. **Dados de negócio na infra do revenda; credenciais no vault cifrado** (correção V1: o plano NÃO afirma mais que "nada persiste no nosso servidor" — credenciais BYO persistem cifradas no control plane; dados de CRM/mensagens não).
5. **Um único seam de multi-tenancy (`TenantContext`)**: toda divergência entre modo hosted e self-hosted fica confinada num contrato com contract tests; os ~77 call sites de Supabase (`src/lib/supabase/client.ts:12`, `server.ts:8-9`, `middleware.ts:7-9`) continuam com as mesmas assinaturas de fábrica.

### Decision Drivers (top 3)
1. **Isolamento de dados por revenda** sem lotar a VPS do projetista (app-tier stateless; data-plane no Supabase/MinIO do revenda).
2. **Controle de receita honesto e em 3 camadas**: deny-list online (≤5 min quando há contato), monotonic last-seen + exp+grace (limita offline), e **gate de provisioning/pagamento no control plane** (Requirement real — não mais só alegação do pre-mortem; correção V3).
3. **Custo/complexidade mínima**: estender a base existente (`platform_members` 048, `reseller_members` 049, `licenses` 050) em vez de plataforma nova.

### Viable Options

#### Hosting das stacks de revenda
**Option A — Stack self-hosted (revenda sobe a própria stack na VPS dela)**
- Pros: isolamento total; white-label real; zero compute nosso por revenda; atrai revenda técnica.
- Cons: N versões em produção (drift); exige revenda técnica; licença opera com host adversária (relógio/patch); revogação imediata de dados impossível (ver trilema).

**Option B — App-tier hospedado por nós + data-plane do revenda**
- Pros: um deploy atualiza todos; revenda sem VPS/stack; compute nosso stateless (peso de dados/storage vai para Supabase/MinIO do revenda — objetivo "não lotar servidor"); enforcement em ponto único; grace offline dispensável.
- Cons: app-tier é ponto único (resiliência do nosso lado); tenant resolution é hot path de segurança; revenda que exige sair da nossa VPS precisa do modo A.

**Option C — Híbrido: B padrão, A premium (RECOMENDADO)**
- Pros: cobre revenda não-técnica e técnica com um binário; upgrade comercial; dados sempre na infra do revenda nos dois modos.
- Cons: 2 modos na matriz de testes; runbooks distintos; modo A tem modelo de ameaça hostile (aceito — enforcement de receita concentrado no control plane).

*Rejeitados*: dedicated-stacks-gerenciadas na nossa VPS (única opção que lota nosso servidor com compute alheio — viola driver 1; isolamento de dados idêntico a C); processos dedicados por revenda na mesma VPS (mesmo custo, sem ganho além do data-plane separado); control plane microserviço separado (2 apps/pipelines sem ganho de isolamento real — os segredos do control plane são pequenos e cifrados); HMAC offline (forjável pela host).

#### Formato de licença
**L1 — JSON/JOSE assinado Ed25519 via WebCrypto (RECOMENDADO)**: `globalThis.crypto.subtle` (Ed25519 disponível em Node 20+ e runtimes edge modernos) — sem `node:crypto` no middleware (furo #6). Payload: reseller_id, installation_id, jti, mode, features, exp, grace; validação inclui deny-list + `now >= last_seen` monotônico.
**L2 — HMAC-SHA256 (padrão atual)**: rejeitado — segredo vive na stack, revenda forja licença vitalícia.

---

## Requirements Summary

**R1 — Três níveis de usuário** (formalização dos existentes):
- **Mega Admin** — `platform_members.role='mega_admin'` (support: `support`): emite/revoque licenças, vê stacks/revendados, auditoria. Autentica no Supabase do **control plane** (host da plataforma).
- **Super Admin** — `reseller_members.role='super_admin'` (support: `support`): cadastra credenciais Supabase/MinIO próprias, gerencia accounts dos seus clientes, vê status de licença/stacks. Também autentica no **control plane** (portal `/reseller` roda só no host da plataforma).
- **Usuário normal** — membros de `accounts` (`owner|admin|agent|viewer`, 017): opera o CRM no host do revenda, autenticado no **projeto Supabase do revenda**.

**R2 — Matriz de dados tabela→projeto** (correção furo #3): tabelas de controle (`platform_members`, `resellers`, `reseller_members`, `stack_licenses`, `license_denials`, `stacks`, `reseller_data_sources`, `tenant_hosts`, `plans`, `subscriptions`, `usage_counters`, `audit_log`, `brand_settings` de plataforma) existem **somente no DB do control plane**. O projeto Supabase do revenda contém **só dados de CRM** (contacts, messages, conversations, flows, broadcasts…). **Regra**: o servidor nunca infere role/limite/estado de revenda lendo DB do tenant; decisões de controle sempre no control plane (o `service_role` do revenda é onipotente no projeto dele — 048/049 não rodam lá).

**R3 — Licença de stack (Mega Admin → Super Admin)**: sem licença válida no modo aplicável, a instância do revenda opera em locked para dados de negócio. Validação em 3 camadas: (a) assinatura Ed25519 + exp + grace + deny-list por jti (online, TTL 5 min); (b) `last_seen` monotônico em disco (limita rollback de relógio); (c) **gate de provisioning/pagamento no control plane** (R7).

**R4 — Credenciais BYO do revenda (modo B)**: Supabase (URL, anon, service_role) e MinIO (endpoint, região, bucket, access/secret) cadastradas pelo Super Admin no control plane, cifradas (envelope DEK-por-revenda), "Testar conexão" com proteção SSRF. **Modo A**: o revenda fornece as próprias credenciais via env da stack dele — o vault do control plane não guarda cópia (furo #10).

**R5 — `TenantContext` + bootstrap runtime** (correção furos #1/#2): contrato único `{host, resellerId, mode, supabaseUrl, anonKey, storageProvider, license}`; middleware resolve **antes** de `createServerClient`/`createBrowserClient`; fábricas mantêm assinatura e leem o contexto (headers de request no server; config por origin injetada no HTML/RSC para o browser — nunca `NEXT_PUBLIC_*` de tenant no build). Contract tests modo A × modo B.

**R6 — Storage adapter por tenant**: `storage_provider ∈ {supabase, minio}`; URLs estáveis (bucket `chat-media`/`flow-media` público-por-path `account-*` como hoje no Supabase, ou proxy de mídia próprio — **não** presigned URL para leitura histórica; furo #14).

**R7 — Gate de provisioning (Requirement — correção V3)**: criar conta/instalação/stack nova para um revenda exige licença ativa + assinatura de pagamento (quando houver) validadas no control plane. É este gate que protege receita no modo A.

**R8 — Modos hosted e self-hosted** sobre o mesmo código, com **bootstrap e drift de schema por projeto de revenda** (migrações 000–050 + buckets/RLS aplicáveis por `--url`; healthcheck compara `_woodesk_migrations` vs versão esperada; modo B fail-closed se schema behind; modo A runbook + drift-check no heartbeat; furo #5).

---

## Architecture Target (síntese v2)

```
[Control Plane = WACRM modo platform]  (nossa VPS; Supabase próprio = fonte de truth de controle)
  /platform (Mega Admin) e /reseller (Super Admin) — só neste host
  APIs: api/platform/licenses/*, api/reseller/infra/*, api/stacks/* (heartbeat/verify)
  Tabelas de controle (única cópia) + vault cifrado (envelope DEK-por-revenda)
                │  licença Ed25519 (WebCrypto) + deny-list (TTL 5min) + gate de provisioning (R7)
                ▼
[App-tier do revenda]
  modo B (hosted): instância compartilhada na nossa VPS; middleware resolve Host → TenantContext
                   → deny-list por reseller (nunca estado global — furo #4)
  modo A (self-hosted): stack Docker na VPS do revenda; verify local c/ chave pública +
                   last_seen monotônico + heartbeat lazy ao control plane
                │  credenciais: B = vault decifrado server-side por request; A = env do próprio revenda
                ▼
[Data-plane do revenda]  projeto Supabase próprio (só CRM + Auth de usuários finais) + MinIO próprio
```

- Middleware: runtime **nodejs** se suportado no Next 16; fallback: verify via WebCrypto + cache por processo, estado de licença em header/env/arquivo legível por ambos os grafos (decisão registrada no ADR; furo #6).
- Heartbeat: **lazy por request** (revalidação do deny-list com TTL 5 min) + `last_seen` monotônico no disco/registro `stacks`; cron externo só como suplemento (furo #7).
- Locked × webhooks: quando locked, `POST /api/whatsapp/webhook` responde **503** (Meta faz retry → mensagens atrasadas, não perdidas) — comportamento intencional documentado (furo #11).
- Mock-auth (`woodesk-mock-auth`, `middleware.ts:45`) desativado em produção na Fase 0 (furo #17); liveness (`/`) separado de license-status (`/api/health`) no compose.

---

## Acceptance Criteria (testáveis)

1. **AC-lic-1**: `mega_admin` emite licença em `/platform` → `license_key` assinada Ed25519; verificação com chave pública retorna claims corretos (reseller_id, jti, exp, grace, mode).
2. **AC-lic-2**: exp vencido dentro do grace → aceita com `grace:true` + audit; fora do grace → rejeita. Rollback de relógio (`now < last_seen`) → rejeita (furo #8).
3. **AC-lic-3**: revogar no control plane → deny-list propaga: instância alvo locked em ≤ 5 min **quando há contato online**; sem contato, `last_seen > exp+grace` → locked no próximo boot/revalidação; **provisioning do revenda bloqueado imediatamente (R7)** — esta é a âncora de receita, não a janela de 5 min.
4. **AC-lic-4**: sem licença/chave forjada → boot locked: `/api/health` 503 `license: invalid`; rotas de dados 403 `LICENSE_REQUIRED`; **webhooks WhatsApp 503** (retry do Meta); login/health respondem.
5. **AC-lic-5 (R7)**: criar conta nova para revenda sem licença ativa → API de provisioning 403 `LICENSE_REQUIRED`; com licença revogada → 403 `LICENSE_REVOKED` mesmo que a stack local ainda esteja em grace.
6. **AC-lic-6**: modo B — revogar revenda X não afeta revenda Y no mesmo host (gate per-reseller; furo #4).
7. **AC-cred-1**: Super Admin salva credenciais → tabela guarda somente ciphertext + DEK envelopada (grep plaintext = falha); API de leitura retorna mascarado (`sk_***1234`).
8. **AC-cred-2**: "Testar conexão" válida → 200 `supabase: ok, minio: ok`; secret trocado → 422 por provider; URL apontando para IP privado/metadata (169.254.169.254, RFC1918) → 422 `SSRF_BLOCKED` (DNS resolve + IP check + redirect manual + portas {443,80,9000} + timeout ≤5 s); tudo auditado.
9. **AC-cred-3**: corromper `CREDENTIALS_MASTER_KEY` → leitura falha explícito (sem fallback plaintext); rotação de DEK de um revenda reencifra sem downtime.
10. **AC-ten-1**: request autenticado no host do revenda R usa o Supabase de R (log estruturado `reseller_id` + hash da URL); browser do tenant recebe URL/anon do revenda via bootstrap por origin — bundle não contém `NEXT_PUBLIC_SUPABASE_URL` de tenant (verificado no build, furo #1).
11. **AC-ten-2**: host desconhecido/sem credenciais → fail-closed (403/503; nunca fallback ao Supabase da plataforma).
12. **AC-ten-3**: fábricas `createBrowserClient`/`createServerClient` com assinatura inalterada passam os contract tests modo A × modo B (TenantContext plumbing, ~77 call sites sem mudança de chamada; furos #1/#2).
13. **AC-schema-1 (R8)**: projeto de revenda com migrações atrás → healthcheck indica `schema_drift: behind` e modo B não serve dados (fail-closed); `npm run db:migrate -- --url <tenant>` sincroniza 000→050 + buckets e healthcheck vira `ok`.
14. **AC-stor-1**: `storage_provider='minio'` → upload no inbox vai ao bucket do revenda e a **URL estável** (pública-por-path ou proxy) abre após relogin/reload; `'supabase'` = regressão zero do comportamento atual.
15. **AC-gap-1**: estourar limite de plano (contatos/usuários/broadcasts) → rota API 403 `PLAN_LIMIT` (libs de `src/lib/saas/` plugadas; hoje são gap).
16. **AC-niv-1**: `agent` não acessa `/platform` nem `/reseller`; platform `support` não emite licença; reseller `support` não altera credenciais; usuário final não acessa hosts de controle.
17. **AC-breakglass-1**: break-glass = licença assinada, escopo-instância, exp ≤24 h, audit obrigatório — **não existe** env `LICENSE_ENFORCEMENT=off` (correção V4; fail-closed preservado).
18. **AC-matriz-1 (R2 — polish critic)**: teste automatizado inspeciona o schema provisionado ao projeto de revenda e afirma que tabelas de controle (`stack_licenses`, `reseller_data_sources`, `platform_members`, `resellers`, `license_denials`) **não existem** lá; e o servidor, em request no host do revenda, nunca abre query para essas tabelas no DB do tenant (spy no client).
19. **AC-test**: lint+typecheck+test+build verdes; cobertura ≥80% de linhas nos módulos críticos novos (`stack-license`, `secrets`, `tenant-resolver`, `storage/minio`) — métrica por módulo, não "arquivos novos" (correção V5).

---

## Implementation Steps (fases adaptativas)

### Fase 0 — Higiene de segurança (IMEDIATO)
- 0.1 Rotacionar credenciais expostas (`.env.local`, `DEV/HANDOFF.md:25`, `DEV/WORKLOG.md:30`); scrub dos docs; verificar `.gitignore`.
- 0.2 Remover/desabilitar cookie `woodesk-mock-auth` em produção (furo #17); separar liveness vs license-status no healthcheck do compose.

### Fase 1 — Schema + criptografia (migrações 051–053)
- 1.1 `051_stack_licenses.sql`: `stack_licenses` (reseller_id, installation_id, jti UNIQUE, license_key, mode, valid_until, grace_period_days, features JSONB, status, issued_by), `license_denials` (jti, revoked_at, reason), `stacks` (installation_id PK, reseller_id, mode, app_version, host, last_seen (monotônico), status, license_id). RLS: só service-role + `is_platform_member()`.
- 1.2 `052_reseller_data_sources.sql`: `reseller_data_sources` (reseller_id UNIQUE, supabase_url, supabase_anon_key_enc, supabase_service_role_key_enc, dek_wrapped, storage_provider, minio_endpoint, minio_region, minio_bucket, minio_access_key_enc, minio_secret_key_enc, status, last_tested_at, last_test_result, updated_by). Escrita só `super_admin` do próprio reseller; ciphertext leitura só service-role.
- 1.3 `053_tenant_hosts.sql`: `tenant_hosts` (host PK, reseller_id, kind `platform|reseller`, UNIQUE).
- 1.4 `src/lib/crypto/secrets.ts`: AES-256-GCM com AAD (tabela+coluna+id) + envelope DEK-por-revenda (chave-mestra `CREDENTIALS_MASTER_KEY` nunca sai do control plane; furo #10). `Secret<T>` sem `toString` vaza-nulo.

### Fase 2 — Licença (Ed25519/WebCrypto) + control plane
- 2.1 `src/lib/licensing/stack-license.ts`: `issueStackLicense`/`verifyStackLicense` via WebCrypto Ed25519; deny-list por jti; `last_seen` monotônico (arquivo/registro `stacks`); dual-runtime (node + edge) testado.
- 2.2 APIs `src/app/api/platform/licenses/{route.ts,verify.ts,revoke.ts}`: emitir/revoar/listar (mega_admin only); `verify` pública com **rate limit por IP** — mecanismo: janela deslizante em memória por processo (in-process, simples) **+ registro de tentativas em `audit_log`** para agregação cross-instância e alerta; exigência de jti+key completos (furo #16). Se no futuro houver N instâncias do control plane, migrar para rate limit em Postgres/Upstash.
- 2.3 Gate por-reseller no modo B (furo #4): no middleware do host compartilhado, checagem = deny-list do control plane por reseller_id, cache TTL 5 min — **sem `licenseState` global**.
- 2.4 Modo A: verify local + `last_seen` + heartbeat lazy (`/api/stacks/heartbeat` consumido no revalidate); boot instrumentation marca estado da instância.
- 2.5 **R7 — gate de provisioning**: helper `requireResellerLicense(reseller_id)` em `src/lib/saas/provisioning.ts`, plugado nas rotas de criação de conta/instalação; audit `provisioning.blocked`.

### Fase 3 — Vault de credenciais + test (SSRF) + storage MinIO
- 3.1 `src/lib/resellers/data-source.ts`: CRUD cifrado + `maskSecret` + audit.
- 3.2 APIs `src/app/api/reseller/infra/{route.ts,test.ts}` + `src/lib/net/ssrf-guard.ts` (resolve DNS → rejeita RFC1918/link-local/metadata/CGNAT; `redirect:'manual'`; portas {443,80,9000}; timeout 5 s — furo #9).
- 3.3 `src/lib/storage/`: interface `StorageProvider`; `supabase-storage.ts` (atual) + `minio-storage.ts` (`@aws-sdk/client-s3`, path-style); URLs estáveis por-path/proxy (R6, furo #14); deps `@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner` (presign só para upload se necessário).

### Fase 4 — TenantContext + bootstrap runtime + schema por tenant
- 4.1 `src/lib/tenancy/tenant-context.ts` (contrato) + `tenant-resolver.ts` (host → data-source; valida https; SSRF; cache por processo TTL 60s em runtime node; fail-closed).
- 4.2 Middleware: resolve host **antes** das fábricas; injeta contexto (headers internos/RSC) — assinaturas de `createBrowserClient`/`createServerClient` inalteradas (furos #1/#2; AC-ten-3).
- 4.3 Bootstrap browser por origin (meta/RSC payload) + Realtime na mesma origem do contexto (furo #12).
- 4.4 `scripts/migrate.mjs --url <tenant>` + drift-check no healthcheck (R8, furo #5) + doc de pré-requisitos do projeto do revenda (buckets + RLS mínima).

### Fase 5 — UIs (i18n pt/en/es/ko)
- 5.1 `/platform`: aba "Licenças & Stacks" (emitir/revoar/listar; stacks com last_seen/versão/modo; deny-list).
- 5.2 `/reseller`: aba "Infraestrutura" (credenciais mascaradas, testar conexão com toast por provider, status licença/heartbeat, stacks próprias).
- 5.3 Guards por roles existentes (AC-niv-1).

### Fase 6 — Enforcement gap + auditoria
- 6.1 Plug de `checkResourceLimit`/`getAccountSubscription` em rotas críticas (contato, broadcast, envio WhatsApp, usuário) — helper `requireSubscription`.
- 6.2 `audit_log` canônico: `license.issued|revoked|verify_failed|breakglass_used`, `datasource.updated|test_ok|test_fail|ssrf_blocked`, `provisioning.blocked`, `schema.drift`, `plan.limit_hit`.

### Fase 7 — Testes, docs, release
- 7.1 Unit: secrets/envelope/DEK, stack-license (issue/verify/exp/grace/deny/forjada/clock-rollback), resolver (ambíguo/ausente), SSRF guard, maskSecret.
- 7.2 Integration: APIs licenses/infra/provisioning × matriz de roles; deny-list propagando; drift-check.
- 7.3 E2E: sem licença→locked→emitir→opera; credencial MinIO→upload→URL estável; revogar→provisioning blocked + ≤5 min locked (com contato); dois revendos paralelos (media isolada).
- 7.4 Docs: `docs/stack-licensing.md`, `docs/self-hosted-stack.md`, `DEV/` (HANDOFF/WORKLOG/VERIFY/SPECS).
- 7.5 CI: lint+typecheck+test+build + migrações em Postgres efêmero (`migrations.yml`).

---

## Risks and Mitigations

| Risco | Mitigação |
|---|---|
| Vazamento de credenciais de revenda | envelope DEK + AAD + `Secret<T>` sem toString, masking, nunca NEXT_PUBLIC, rotação, Fase 0 |
| Forjar/burlar licença no modo A | Ed25519 (nada a extrair valida emissão), deny-list, last_seen, **gate de provisioning R7** (bypass inútil sem servidor) |
| Cross-tenant (credencial errada) | TenantContext único + assert `reseller_id` antes de criar client + fail-closed + e2e 2 revendas |
| Relógio/rollback no modo A | last_seen monotônico em disco + exp+grace + provisioning gate |
| Latência/SSRF em URL BYO | ssrf-guard (DNS+IP+redirect+portas+timeout) |
| Schema drift no projeto do revenda | migrate --url + healthcheck drift fail-closed (modo B) |
| Locked derruba webhooks | 503 com retry do Meta (atraso, não perda); break-glass assinado ≤24 h auditado |
| Runtime do middleware (nodejs vs edge) no Next 16 pode não suportar WebCrypto Ed25519 no isolate | Decisão spike na Fase 2.1 (teste de viabilidade antes do schema); fallback: verify só no node runtime com estado propagado ao middleware via header/env/arquivo; risco aceito e documentado no ADR |
| Escopo grande | fases independentes; Fase 0+1+2 já entregam controle de receita |

---

## Pre-mortem (deliberate)

1. **Revenda contorna a licença (modo A)**: patch em `verify` local não ajuda — sem deny-list a stack serve dados existentes, mas **conta/instalação nova é barrada pelo R7 no control plane** e `last_seen` expira a janela offline. Mitigação: enforcement de receita no servidor + heartbeat; aceitar publicamente que corte imediato de dados no modo A é impossível (trilema).
2. **Vazamento das credenciais de revenda**: log com segredo decifrado ou dump DB+chave-mestra. Mitigação: `Secret<T>` (sem toString/log), AAD, envelope DEK (rotação por revenda sem downtime), auditoria, Fase 0.
3. **Tenant A escreve no banco do Tenant B**: bug de cache/plumbing do TenantContext. Mitigação: assert por request (`claims.reseller_id === dataSource.reseller_id`), e2e com 2 revendas, fail-closed, alerta `tenant_mismatch`.

---

## Expanded Test Plan (deliberate)

- **Unit**: crypto (envelope/DEK/tamper), stack-license (matriz completa incl. clock-rollback), resolver, SSRF guard, maskSecret, storage selection.
- **Integration**: APIs × roles (mega_admin, platform support, super_admin, reseller support, agent, anônimo); provisioning gate (AC-lic-5); deny-list propagation; drift-check.
- **E2E**: locked→emit→opera; MinIO upload→URL estável; revogar→≤5 min + provisioning blocked; 2 revendos isolados; schema behind→fail-closed.
- **Observability**: contadores `verify_failed`, `heartbeat_miss`, `ssrf_blocked`, `schema.drift`, `plan.limit_hit`; alerta se >5% `verify_failed`/15 min; audit retenção 90 d; log estruturado sem segredos.
- **Segurança**: bundle sem credenciais de tenant; dump de `reseller_data_sources` sem plaintext; SSRF metadata IP; rate limit do `verify`.

---

## Verification Steps

1. `npm run lint && npm run typecheck && npm test && npm run build` (em `wacrm-main/`; `--webpack` onde Turbopack falhar no caminho com acento).
2. Migrações 051–053 em Postgres efêmero via workflow existente `.github/workflows/migrations.yml` (ajustar para incluir as novas) + `supabase/ci/verify-schema.sql`.
3. Smoke na ordem: AC-lic-4 → AC-lic-5 → AC-lic-3 → AC-cred-2 → AC-stor-1 → AC-ten-1 → AC-schema-1.
4. Segurança: middleware fail-closed; `Secret<T>` não vaza; RLS das tabelas novas testada (`service_role` vs `authenticated`).

---

## ADR

- **Decision**: Híbrido (C) com control plane estendido no WACRM (X) + licença Ed25519/WebCrypto (L1) + vault AES-256-GCM envelope DEK + `TenantContext` único + adapter MinIO com URLs estáveis + **R7 provisioning gate**.
- **Drivers**: isolamento sem lotar a VPS; receita protegida em 3 camadas (deny-list online / last_seen offline / provisioning gate); complexidade mínima reaproveitando 048/049/050.
- **Alternatives considered**: A only, B only, dedicated-stacks na nossa VPS (lota servidor), processos por revenda na mesma VPS, control plane separado, HMAC offline (forjável).
- **Why chosen**: C cobre revenda técnica e não-técnica com um código; dados sempre no revenda; o único controle que sobrevive a host adversária é o provisioning gate (R7), por isso virou Requirement.
- **Consequences (trilema pago — revogação × offline × relógio)**: **revogação online ≤5 min apenas com contato; sem contato, corte efetivo = provisioning/pagamento, não corte imediato de dados**; modo A usa env próprio (sem vault remoto); dois modos na matriz de testes; middleware precisa de runtime confirmado (nodejs preferido, WebCrypto fallback).
- **Follow-ups**: gateways stripe/asaas reais; SSO white-label do revenda; KMS-managed keys quando o volume justificar; dashboard de uso por revenda; re-encrypt job.

---

## Changelog
- v1 (20261016T010725Z): rascunho inicial do Planner.
- v2 (20261016T010725Z): Architect review REVISE aplicada — P0: TenantContext + bootstrap runtime (#1/#2), matriz tabela→projeto (R2/#3), gate per-reseller modo B + runtime middleware (#4/#6), R7 provisioning (V3), schema drift (R8/#5). P1: claims honestas do ADR (V1/V2), break-glass assinado (V4), last_seen monotônico (#8), webhook-503 (#11), heartbeat lazy (#7). P2: SSRF concreto (#9), DEK envelope/modo A env (#10), URL estável MinIO (#14), rate limit verify (#16), mock cookie/healthcheck (#17), cobertura por módulo (V5).
- v2.1 (final, Critic verdict **APPROVE** com polish): AC-matriz-1 adicionado (R2 com AC dedicado); numeração de migrações corrigida (051–053); texto corrompido do pre-mortem 1 corrigido; mecanismo de rate limit do `verify` especificado (in-process + audit_log, com path de evolução multi-instância); risco de runtime do middleware promovido para a tabela de riscos; verificação ajustada ao workflow `migrations.yml` existente.
