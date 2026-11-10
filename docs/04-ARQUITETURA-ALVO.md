# 04 - ARQUITETURA ALVO (WOOTECH CRM)

## 1. Visão Geral da Arquitetura Alvo

O **Wootech CRM** é projetado como uma plataforma SaaS omnichannel, multi-tenant em três níveis hierárquicos (Mega Admin -> Revenda White Label -> Empresa Cliente), mantendo um **Modular Monolith** no núcleo Next.js/Supabase e integrando sidecars especializados para VoIP/SIP e conectores alternativos de mensageria.

```mermaid
graph TD
    subgraph Frontend [Camada Web & UX]
        UI[Portal Wootech CRM Next.js 16 / React 19]
        SoftphoneDock[Dock de Softphone Persistente]
        WL[Motor de Branding White Label Dinâmico]
    end

    subgraph CoreBackend [Núcleo Modular Monolith Next.js / Node]
        RBAC[Motor de RBAC/ABAC - 5 Papéis]
        TenancyEngine[Isolamento Multi-tenant Hierárquico]
        CRMModule[CRM, Contatos, Kanban e Atividades]
        InboxModule[Inbox Omnichannel & Filas de Atendimento]
        DialerEngine[Motor de Campanhas & Discagem Progressiva]
        AIOrchestrator[Orquestrador de IA, RAG & Tool Calling]
        BillingModule[Gestão de Planos, Quotas & Faturamento]
    end

    subgraph DataStore [Persistência & Cache]
        Postgres[(PostgreSQL Supabase com RLS)]
        VectorDB[(pgvector para RAG)]
        RedisCache[(Redis para Estado de Sessão e Filas)]
        S3Storage[(Storage Compatível S3 para Áudios e Gravações)]
    end

    subgraph Connectors [Adaptadores de Canais & Voz]
        MetaAdapter[Adaptador Oficial Meta Cloud API]
        WhatsmeowSidecar[Sidecar Whatsmeow Go - Conector Alternativo]
        WaCallsSidecar[Sidecar WaCalls Go/WebRTC - WhatsApp Voice 1:1 Experimental]
        SIPGateway[Gateway SIP / PBX Corporativo - WebRTC RFC 3711/7118]
    end

    UI --> TenancyEngine
    SoftphoneDock --> SIPGateway
    SoftphoneDock -.->|Feature Flag| WaCallsSidecar
    TenancyEngine --> RBAC
    RBAC --> Postgres
    InboxModule --> MetaAdapter
    InboxModule --> WhatsmeowSidecar
    DialerEngine --> SoftphoneDock
    AIOrchestrator --> VectorDB
```

---

## 2. Hierarquia Multi-Tenant e Modelo de RBAC

### 2.1. Níveis de Tenancy
1. **Plataforma Global (Mega Admin):** Visão completa de todas as revendas, empresas, infraestrutura e faturamento global.
2. **Revenda White Label (`reseller_id`):** Parceiro comercial com domínio próprio, identidade visual customizada (cores, logos, favicon) e gestão de seus próprios clientes e planos.
3. **Empresa / Tenant (`tenant_id` / `account_id`):** Empresa cliente contratante, isolada com seus próprios contatos, conversas, pipelines e regras de negócio.
4. **Departamento / Fila:** Subdivisões operacionais dentro do tenant (ex: Vendas, Suporte, Financeiro).

### 2.2. Cinco Papéis Funcionais
- **Mega Admin:** Operador geral do SaaS. Acesso às 12 telas `MA-*`.
- **Revenda White Label:** Gestor da rede de clientes. Acesso às 9 telas `RV-*`.
- **Admin da Empresa:** Administrador do tenant corporativo. Acesso às 14 telas `AD-*`.
- **Supervisor:** Líder operacional da equipe de atendimento e televendas. Acesso às 9 telas `SU-*`.
- **Atendente:** Operador final de chat e telefonia. Acesso às 7 telas `AT-*`.

---

## 3. Design System Corporativo Wootech

- **Paleta Primária:**
  - Azul Corporativo: `#1748C8` (ação primária, botões de destaque, links ativos)
  - Fundo Geral da Aplicação: `#F6F8FC` (redução de fadiga visual em turnos longos)
  - Cartões e Superfícies: `#FFFFFF` com bordas sutis `#E4E7EC`
  - Texto Principal: `#101828` (alto contraste, legibilidade WCAG 2.2 AA)
  - Texto Secundário / Muted: `#475467`
  - Sucesso / Positivo: `#12B76A`
  - Alerta / Aviso: `#F79009`
  - Erro / Destrutivo: `#F04438`
- **Tipografia:** Família `Inter`, com suporte a pesos 400 (regular), 500 (medium), 600 (semi-bold) e 700 (bold).
- **Layout:** Barra lateral (sidebar) prioritariamente textual com ícones funcionais discretos, evitando poluição visual.

---

## 4. Arquitetura de Telefonia e Softphone

### 4.1. Camada de Telefonia SIP / PBX (Canal de Alta Disponibilidade)
- Conexão WebRTC com troncos SIP homologados (Asterisk/FreeSWITCH).
- Suporte a URA, ramais virtuais, gravação de áudio, transferência assistida/cega, conferência e classificação de chamada.

### 4.2. Camada WaCalls (WhatsApp Calling 1:1 Experimental)
- Microserviço em Go desacoplado, exposto via API interna autenticada por token criptográfico mútuo.
- Canal de áudio WebRTC capturado no navegador e roteado via Pion/WebRTC para a malha SRTP/MLow do WhatsApp.
- Protegido por feature flag `WHATSAPP_CALLING_ENABLED`.
- Limite estrito de chamadas 1:1, sem garantia de URA ou conferência.

### 4.3. Dock de Softphone Persistente
- Componente global montado na raiz do layout (`src/components/telephony/softphone-dock.tsx`).
- Estado gerenciado via Context API / Zustand com sincronização entre abas (`BroadcastChannel`).
- Não interrompe a chamada quando o operador navega entre Inbox, CRM, Relatórios ou Discadora.

---

## 5. Orquestrador de Agentes de IA
- Suporte a múltiplos provedores (OpenAI, Anthropic, Gemini, modelos locais via Ollama/vLLM).
- RAG multi-tenant com filtragem de documentos no pgvector via `tenant_id`.
- Function Calling / Tool Calling seguro: cada ferramenta executada pelo agente passa pela verificação do motor de permissões do usuário que delegou a ação, com registro obrigatório de auditoria (`audit_events`).

