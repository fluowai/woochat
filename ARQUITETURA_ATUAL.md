# ARQUITETURA ATUAL DO SISTEMA — WOOTECH (WOOCHAT / WOODESK)

**Data da Análise:** 09 de Novembro de 2026  
**Versão Atual:** v0.8.0  
**Ambiente Ativo:** Localhost (`http://localhost:3002`) & Stack Docker Swarm Portainer  

---

## 1. VISÃO GERAL DA TOPOLOGIA DE COMPONENTES

O sistema é estruturado em uma arquitetura moderna baseada em Next.js 16 (App Router) como monolito modular de alta performance, complementado por microserviços em Golang para comunicação de baixo nível e um cluster de persistência gerenciado em PostgreSQL / Supabase:

```mermaid
flowchart TD
    subgraph "Navegador & Clientes"
        User([Usuários / Navegadores])
        ExtAPI([Aplicações Externas / Webhooks])
    end

    subgraph "Camada de Borda & Proxy"
        Traefik["Traefik Reverse Proxy (SSL / Host Routing)"]
    end

    subgraph "Aplicação Principal Next.js 16"
        App["woocrm-app (:3000)<br>Next.js 16.3.8 + React 19 + TypeScript"]
        AppUI["React UI (Base UI + Tailwind 4 + Lucide)"]
        AppServer["Server Actions & API Route Handlers"]
        AppEngines["Engines: Flows, Automations, AI RAG, Round-Robin"]
    end

    subgraph "Serviços Auxiliares & Microserviços"
        WooMeow["woocrm-whatsmeow (:3001)<br>Golang 1.24 + Whatsmeow + MinIO Driver"]
        WooCalls["woocrm-wacalls (:8080)<br>Golang WebRTC Gateway"]
        Cron["woocrm-cron<br>Crond HTTP Scheduler"]
    end

    subgraph "Camada de Dados & Armazenamento"
        Postgres[("PostgreSQL 15+<br>Supabase RLS + pgvector + FTS")]
        MinIO[("MinIO S3 Storage<br>storage.wootech.com.br/woochat")]
        Redis[("Redis 7 Cache / PubSub")]
    end

    User -->|HTTPS / WSS| Traefik
    ExtAPI -->|Webhooks / REST v1| Traefik

    Traefik -->|Host: crm.*| App
    Traefik -->|PathPrefix: /wa-api| WooMeow
    Traefik -->|PathPrefix: /calls/ws| WooCalls

    AppServer -->|Queries / Mutations com RLS| Postgres
    AppServer -->|Presigned URLs / S3 API| MinIO
    AppServer -->|HTTP REST Client| WooMeow
    AppServer -->|Cache de Sessão| Redis

    WooMeow -->|Persistência Direta sqlstore| Postgres
    WooMeow -->|Upload de Mídias e Avatares| MinIO
    WooMeow -->|Inbound Webhook| AppServer

    Cron -->|GET /api/automations/cron| AppServer
    Cron -->|GET /api/flows/cron| AppServer
    Cron -->|GET /api/stacks/heartbeat| AppServer
```

---

## 2. CAMADAS DA ARQUITETURA ATUAL

### 2.1 Frontend & Camada de Apresentação
- **Framework:** Next.js `16.3.8` (App Router).
- **Interface:** React `19.2.4` em modo cliente (`"use client"`) para páginas interativas de CRM, Inbox e Construtor de Fluxos, e Server Components para rendering inicial otimizado.
- **Design System:** Tailwind CSS `v4`, Base UI (`@base-ui/react`), Lucide React, classes condicionais via `clsx` e `tailwind-merge` (`cn`).
- **Drag & Drop:** `@dnd-kit/core` e `@dnd-kit/sortable` para movimentação de cards de negócios nas colunas do Kanban (`src/components/pipelines/pipeline-board.tsx`).
- **Diagramas de Fluxo:** `@xyflow/react` v12 com `@dagrejs/dagre` para layout hierárquico automático de nós em funis visuais.
- **Internacionalização:** `next-intl` com locale configurável via `NEXT_PUBLIC_APP_LOCALE=pt`.
- **Notificações:** `sonner` para toasts informativos e alertas visuais de erro/sucesso.

### 2.2 Backend & Roteamento de APIs
- **Next.js Route Handlers (`src/app/api/`):**
  - `/api/v1/*`: API Pública autenticada por API Keys (Bearer Token) para criação de leads, contatos, conversas, mensagens e webhooks externos.
  - `/api/whatsapp/*`: Endpoints para conexão com Meta Cloud API e despacho de mensagens oficiais.
  - `/api/whatsapp/instances/*`: Gerenciamento de sessões e QR Codes do microserviço Whatsmeow.
  - `/api/ai/*`: Gerenciador de RAG híbrido (`/knowledge`), auto-reply em conversas, playground de testes e medição de tokens (`/usage`).
  - `/api/flows/*` e `/api/automations/*`: Processamento de nós e passos de funil.
  - `/api/platform/*`: Endpoints exclusivos do **Mega Admin** (gestão de licenças, revendas, tenants e auditoria global).
  - `/api/reseller/*`: Endpoints do **Super Admin** parceiro para branding, domínios e gestão de subcontas.
  - `/api/account/routing`: Configuração de Round-Robin e limites de SLA de primeiro atendimento.

### 2.3 Camada de Banco de Dados e Isolamento Multi-tenant (PostgreSQL + RLS)
- O sistema opera com **Row-Level Security (RLS)** estrito em todas as tabelas do banco de dados, garantindo isolamento absoluto entre tenants:
  - Cada registro corporativo pertence a uma `account_id UUID REFERENCES accounts(id)`.
  - Funções de segurança PostgreSQL em PL/pgSQL:
    - `is_account_member(target_account_id)`: Valida se o usuário autenticado (`auth.uid()`) é membro da empresa.
    - `is_platform_member(required_role)`: Valida se o usuário autenticado possui papel de `mega_admin` ou `support` em `platform_members`.
    - `is_reseller_member(required_role)`: Valida se o usuário pertence à governança de revenda em `reseller_members`.
  - Índices compostos de alta performance criados para aceleração de buscas: `(account_id, created_at DESC)`, `(account_id, phone)`, `(account_id, status)`.

### 2.4 Armazenamento de Mídias e Arquivos (S3 / MinIO)
- **Bucket Principal:** `woochat` (hospedado em `storage.wootech.com.br` ou MinIO local).
- **Estrutura de Pastas:**
  - `avatars/{phone}.jpg`: Fotos de perfil de leads capturadas pelo Whatsmeow.
  - `media/{hash}_{filename}`: Imagens, áudios, vídeos e documentos anexados no chat.
  - `knowledge/{account_id}/{hash}.pdf`: Arquivos de documentos para a base de conhecimento de IA.
- **Segurança de Acesso:** Geração de URLs assinadas (`@aws-sdk/s3-request-presigner`) com tempo de expiração curto para evitar exposição pública de links diretos.

### 2.5 Tarefas Agendadas e Processamento Assíncrono (Cron)
- O contêiner `woocrm-cron` executa requisições HTTP seguras a cada minuto autenticadas pelo header `Authorization: Bearer <AUTOMATION_CRON_SECRET>`:
  - `GET /api/automations/cron`: Processa nós de espera temporizada (`wait_for_reply`, pausas de minutos/horas).
  - `GET /api/flows/cron`: Executa nós temporizados de fluxos ativos.
  - `GET /api/stacks/heartbeat`: Atualiza status de vivacidade das stacks dedicadas no control plane.

---

## 3. PONTOS FORTES DA ARQUITETURA EXISTENTE
1. **Zero Degradação em Testes:** Cobertura de 1.570 testes unitários e de integração no Vitest passando com 100% de sucesso.
2. **Motor Whatsmeow em Golang Nativo:** Conexão socket pura com WhatsApp, 10x mais leve e resistente a memory leaks do que implementações Node.js Baileys.
3. **Multi-tenancy Pronto de Fábrica:** Modelo de 4 camadas (Mega Admin, Super Admin, Admin, Operador) com auditoria imutável (`audit_log`) e suporte nativo a Whitelabel.
4. **Interface Reativa em Tempo Real:** Atualização instantânea da lista de conversas e mensagens via canais Postgres CDC (Change Data Capture) do Supabase Realtime.

