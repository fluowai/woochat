# Etapa 1 — Diagnóstico (matriz do estado atual)

Base analisada: fork `wacrm-main` v0.8.0. Fork = repositório real, 46 migrações,
~96 arquivos de teste, 1142 testes. Tudo abaixo foi **confirmado no código**,
não assumido. Caminhos relativos à raiz do projeto.

Legenda de estado: **F** = funcional e reaproveitável · **A** = existe, precisa
adaptação · **C** = construir.

## 1.1 Núcleo, stack e operação

| Recurso | Estado | Evidência | Dependência externa | Risco | Validação |
|---|---|---|---|---|---|
| Next.js 16 / React 19 / TS / Tailwind v4 | F | `package.json:55-64` | Node ≥20 | Turbopack quebra em caminho com acento (`Área`) | `next build --webpack` passa |
| Supabase Postgres/Auth/Storage/RLS | F | `src/lib/supabase/*`, 46 migrations | Projeto Supabase (externo) | Sem DB real não há homologação | `supabase db reset` no CI |
| Multi-tenant por **conta** (`accounts`, `profiles.account_id`) | F | `migrations/017`, `018` | — | É conta única por usuário (não é hierarquia de revenda) | testes de isolamento |
| Papéis owner/admin/agent/viewer | F | `migrations/017:50-55`, `src/lib/auth/roles.ts` | — | NÃO é hierarquia de revenda; não reutilizar nomes para isso | `roles.test`, RLS |
| Middleware de auth (só autenticação, sem papel) | F | `src/middleware.ts` | — | — | `middleware.test.ts` |
| Clientes Supabase service-role (5 definições) | A | 5× `admin-client.ts`, `webhook/route.ts:35` | SERVICE_ROLE_KEY | Superfície privilegiada ampla/duplicada | auditoria + escopo por `account_id` |
| Dockerfile standalone + Compose + healthcheck | F | `Dockerfile`, `docker-compose.yml` | Registry | Build é local (stack não puxa imagem versionada — §13) | `docker compose up --build` |
| Cron `/api/automations/cron` e `/api/flows/cron` | A | rotas + `AUTOMATION_CRON_SECRET` | Scheduler externo | Sem scheduler no repo; 503 sem segredo | curl com header |
| Rate limit | A | `src/lib/rate-limit.ts:49` | — | **Em memória**; não vale para múltiplas réplicas | teste de concorrência |
| i18n pt-BR completo (en/pt/es/ko) | F | `messages/*.json`, `src/lib/i18n` | — | Locale é **build-time**, uma imagem = um idioma | `messages.test.ts` |

## 1.2 Atendimento e WhatsApp

| Recurso | Estado | Evidência | Dependência externa | Risco | Validação |
|---|---|---|---|---|---|
| Caixa compartilhada, atribuição, notas, tags, respostas rápidas, transferência, encerrar/reabrir | F | `src/app/(dashboard)/inbox`, `src/lib/inbox`, `src/lib/conversations` | — | — | testes existentes + uso |
| Mensagens de mídia, reações, indicador de digitação/leitura | F | `src/lib/whatsapp/meta-api.ts` (send*), `interactive.ts` | Meta | — | testes meta-api.* |
| Status de envio (pending→sent→delivered→read→failed) | F | `webhook/route.ts:411-531`, `migrations/042` | Meta | — | webhook tests |
| Templates Meta (submit/sync/edit/delete, dry-run) | F | `src/lib/whatsapp/template-*`, `api/whatsapp/templates` | Meta WABA | — | `template-*` tests |
| **Um número por conta** | A | `migrations/017:319-328` `UNIQUE(account_id)` | — | Regra vaza em todo o envio/webhook | ver §1.6 |
| Integração **hardcoded** na Meta Cloud API | A | `meta-api.ts:17-18` `META_API_VERSION` | Meta | Sem abstração de provedor (§7) | — |
| Verificação HMAC do webhook (global, lista de secrets) | F | `webhook-signature.ts:34-79` | META_APP_SECRET | `META_APP_ID` é global (limita contas com apps distintos) | `webhook-signature.test` |
| Identificação de tenant no webhook por `phone_number_id` | F | `webhook/route.ts:303-340` | — | Assume número único | webhook tests |
| Idempotência de inbound `(conversation_id, message_id)` | F | `migrations/037:63`, upsert `webhook/route.ts:786` | — | — | webhook tests |
| Criptografia de tokens AES-256-GCM (+ legado CBC) | F | `src/lib/whatsapp/encryption.ts` | ENCRYPTION_KEY | Rotação orfana tokens | `encryption.test` |
| Espelho de mídia inbound (bucket `chat-media`) | F | `mirror-inbound-media.ts`, `migrations/039` | Supabase Storage | — | `mirror-inbound-media.test` |
| Broadcasts com retomada e lock | F | `broadcast-core.ts`, `broadcast-resume.ts` | Meta | — | `broadcast-*.test` |

## 1.3 CRM

| Recurso | Estado | Evidência | Dependência | Risco | Validação |
|---|---|---|---|---|---|
| Contatos + tags + campos personalizados + importação CSV + dedup | F | `src/lib/contacts`, `components/contacts`, `migrations/022,025` | — | — | testes contatos |
| Pipelines Kanban (pipeline/stage/deal) | F | `pipelines` tables, `components/pipelines` | — | Genérico, sem funil imobiliário pronto | — |
| Negócios ligados a contato e conversa | F | `deals.conversation_id`, `migrations/001,002` | — | — | — |
| **Funil imobiliário (8 etapas) + campos do segmento** | C | — | — | Regra de segmento não pode ir ao núcleo | testes de config |
| **Tarefas e lembretes** | C | — | — | Precisa tabela + UI + cron | testes + UI |
| Alertas de oportunidade sem retorno, conversão por etapa/responsável/origem | C/A | base em `deals`/`dashboard` | — | — | — |

## 1.4 IA

| Recurso | Estado | Evidência | Dependência | Risco | Validação |
|---|---|---|---|---|---|
| Providers OpenAI / Anthropic / OpenAI-compatible | F | `src/lib/ai/providers/*` | Chave do cliente | Compatibilidade FreeLLM NÃO presumida | `openai-compatible.test` |
| Config por conta (provedor, baseUrl, chave cifrada, modelo, prompt) | F | `ai_configs`, `migrations/029,046`, `ai/config.ts` | — | — | `config` |
| Base de conhecimento (FTS + pgvector; embeddings) | F | `ai/knowledge.ts`, `embeddings.ts`, `migrations/030` | Chave de embeddings | pgvector precisa extensão | `knowledge/embeddings.test` |
| Sugestão de resposta (draft) | F | `api/ai/draft` | Provider | — | `draft` |
| Auto-resposta com cap e handoff humano | F | `auto-reply.ts`, `handoff.ts`, `claim_ai_reply_slot` | Provider | — | `auto-reply.test` |
| Consumo + falhas (`ai_usage_log`) | F | `ai/usage.ts`, `migrations/033` | — | — | `usage.test` |
| Sugestões de qualificação/próxima ação/intenção; resumo | C/A | parcial (handoff summary) | Provider | IA não pode inventar imóvel | testes + prompt |

## 1.5 Automações e integrações

| Recurso | Estado | Evidência | Dependência | Risco | Validação |
|---|---|---|---|---|---|
| Motor de automações (gatilhos, condições, waits, wait-for-reply) | F | `lib/automations/engine.ts`, `migrations/006,045` | Cron externo | Concorrência via claim `pending→running` | `engine.test` |
| Fluxos visuais (nodes, fallback, timeout) | F | `lib/flows/*`, `migrations/010,012` | Cron externo | — | `flows/*.test` |
| Templates de automação (welcome, OOO, lead, follow-up) | A | `lib/automations/templates.ts` | — | Faltam templates imobiliários | — |
| API pública v1 com scopes + chaves | F | `lib/api/v1`, `api-keys`, `migrations/026` | — | — | `api-keys/*.test` |
| Webhooks de saída assinados + SSRF guard | F | `lib/webhooks/*`, `migrations/028` | — | — | `webhooks/*.test` |
| Servidor MCP (stdio; read/write/broadcast opt-in) | F | `mcp-server/src` | API key | — | build próprio |
| **n8n / Typebot / Hermes / formulários** | C | — | Cada serviço | Não apresentar como pronto | integração real |
| HTTP genérico (send_webhook em automação) | F | `SendWebhookStepConfig` | — | base para n8n/Typebot | — |

## 1.6 Hierarquia, multi-canal, SaaS, revenda, white label

| Recurso | Estado | Evidência | Dependência | Risco | Validação |
|---|---|---|---|---|---|
| Mega Admin (plataforma) | C | **inexistente** (busca vazia) | — | — | testes de escopo |
| Super Admin (revendedor) | C | inexistente | — | — | — |
| Revendedores / empresas / assinaturas / planos / limites | C | inexistente | Gateway | Não fixar preço em código | testes de limite |
| Licenças / instalações / licenciador central | C | inexistente | Serviço central | Autonomia offline + tolerância | testes de licença |
| Identidade visual configurável / domínios / white label | C | "Woodesk" hardcoded em `layout.tsx:33` | DNS/TLS | — | — |
| Auditoria administrativa | C | inexistente (há `automation_logs`) | — | — | — |
| Tickets/suporte | C | inexistente | — | — | — |
| Multi-canal WhatsApp (N por empresa) | C | hoje `UNIQUE(account_id)` | Meta | Vaza em envio/webhook | testes por canal |
| Consumo de recursos (medição) | C | parcial (`ai_usage_log`) | — | — | — |
| Cobrança / gateway | C | inexistente | Gateway real | Não simular aprovação | sandbox |

## Conclusões de risco

1. **Reaproveitar, não reescrever**: inbox, CRM, IA, automações, API/MCP e
   segurança de tokens são maduros. O trabalho é de **camada** (multi-canal,
   provedores, hierarquia, limites), não de reimplementação.
2. **O maior risco de regressão** é trocar a cardinalidade de canal
   (`whatsapp_config`) e o envio/webhook dependentes. Fazer por adição.
3. **Dependências externas que travam etapas**: projeto Supabase real (todas),
   credenciais Meta + número (validação ponta a ponta), scheduler (cron),
   gateway de cobrança (etapa 3), registry/DNS (etapas 3–5), serviço de
   licenciamento (etapa 5).
4. **Nada de etapas futuras pode aparecer como pronto** (n8n, Typebot, Hermes,
   CNPJ, e-mail marketing, quizzes).
