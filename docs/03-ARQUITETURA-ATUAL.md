# 03 - ARQUITETURA ATUAL (WACRM v0.8.0)

## 1. Visão Geral
O WACRM v0.8.0 é estruturado como uma aplicação Next.js (App Router) monolítica suportada pelo backend-as-a-service Supabase (PostgreSQL + Auth + Storage + Realtime).

```mermaid
graph TD
    Client[Navegador Web / Mobile] -->|HTTP / React 19| NextJS[Next.js 16.3.8 App Router]
    Client -->|WebSocket Realtime| SupabaseRealtime[Supabase Realtime]
    NextJS -->|Rotas SSR & Client Components| UI[Dashboard, Inbox, Contacts, Pipelines]
    NextJS -->|API Routes| API[API Endpoints /api/*]
    API -->|Supabase Client com RLS| Postgres[(PostgreSQL Database)]
    API -->|Embeddings & Chat| OpenAI[OpenAI API / LLM]
    API -->|Graph API v21+| Meta[Meta WhatsApp Cloud API]
    Meta -->|Webhooks com Assinatura| API
    Postgres -->|pgvector| VectorStore[Base Vetorial de Conhecimento]
```

## 2. Componentes Arquiteturais

### 2.1. Camada de Apresentação
- **Framework:** Next.js 16.3.8 com App Router.
- **Roteamento:** Grupos de rotas `(auth)` para autenticação e `(dashboard)` para o painel de controle.
- **Estilo:** Tailwind CSS v4 com `globals.css` definindo variáveis de cores para temas claro/escuro e sotaques cromáticos.
- **Internacionalização:** `next-intl` com mensagens JSON em `messages/` (`pt.json`, `en.json`, `es.json`, `ko.json`).

### 2.2. Camada de Dados e Segurança
- **PostgreSQL com RLS:** 59 migrações aplicadas.
- **Modelo de Tenancy:** Suporte a `accounts` introduzido na migração `017_account_sharing.sql`. Cada recurso possui coluna `account_id` e políticas de segurança RLS baseadas na função `is_account_member(account_id, min_role)`.
- **Autenticação:** Supabase Auth integrado com cookies HTTP-only via `@supabase/ssr`.

### 2.3. Motores de Negócio
- **Inbox & Chat:** Comunicação bidirecional com a Meta WhatsApp Cloud API. Webhook com validação criptográfica HMAC-SHA256 (`src/lib/whatsapp/webhook-signature.ts`).
- **Automações:** Árvores lógicas acionadas por gatilhos de mensagens recebidas ou mudanças de status (`src/lib/automations/engine.ts`).
- **Agentes de IA:** Resposta automática assistida por RAG (`src/lib/ai/knowledge.ts`) com busca por similaridade de cosseno em pgvector.

