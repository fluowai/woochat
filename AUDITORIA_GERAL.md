# AUDITORIA GERAL DO SISTEMA WOOTECH (WOOCHAT / WOODESK COMERCIAL)

**Data da Auditoria:** 09 de Novembro de 2026  
**Versão Atual:** v0.8.0  
**Perfil da Auditoria:** Arquiteto de Software Sênior & Especialista em SaaS B2B, CRM, Automação Comercial e IA  
**Status do Sistema:** Operacional em Localhost (`http://localhost:3002`), com testes passando (100% dos 1.570 testes unitários/integração no Vitest).

---

## 1. RESUMO EXECUTIVO DO SISTEMA EXISTENTE

O sistema **WooChat** (também denominado comercialmente **Woodesk Comercial**) é uma plataforma madura, robusta e escalável desenvolvida pela **Wootech**. O software foi projetado originalmente como um CRM multicanal focado em atendimento humanizado e automatizado via WhatsApp, suportado por inteligência artificial híbrida (RAG com embeddings vetoriais pgvector e busca textual FTS), motor visual de fluxos interativos (`@xyflow/react`), motor de automações orientadas a eventos e arquitetura multi-tenant com licenciamento White-Label.

### 1.1 Stack Tecnológico Auditado

| Camada | Tecnologia Principal | Versão / Detalhes | Status |
| :--- | :--- | :--- | :--- |
| **Frontend Framework** | Next.js (App Router, Server Components e Server Actions) | `16.3.8` (Webpack dev/build) | ✅ Operacional |
| **UI Library** | React & React DOM | `19.2.4` | ✅ Operacional |
| **Linguagem & Tipagem** | TypeScript | `6.x` com tipagem estrita | ✅ Operacional |
| **Design System** | Tailwind CSS v4, Base UI, Lucide Icons, CVA, tw-animate | `@tailwindcss/postcss` 4.x, `@base-ui/react` 1.8 | ✅ Operacional |
| **Visual Flow Builder** | React Flow / XYFlow | `@xyflow/react` 12.11.3 + Dagre | ✅ Operacional |
| **Banco de Dados** | PostgreSQL com Supabase RLS | Postgres 15+, pgvector, Row-Level Security | ✅ Operacional |
| **Autenticação** | Supabase Auth (GoTrue) com tokens SSR | `@supabase/ssr` 0.12.0, `@supabase/supabase-js` 2.109.0 | ✅ Operacional |
| **Armazenamento de Objetos** | S3 / MinIO S3 compatível | `@aws-sdk/client-s3` 3.700.0 + Presigner | ✅ Operacional |
| **Motor WhatsApp Não-Oficial** | Whatsmeow (Golang) com persistência Postgres | Go 1.24 + `sqlstore` + MinIO nativo | ✅ Operacional |
| **Motor WhatsApp Oficial** | Meta Cloud API (WhatsApp Business Platform) | Graph API v21.0, HMAC SHA-256 webhooks | ✅ Operacional |
| **Gateway de Voz WhatsApp** | WooCalls (Golang WebRTC / WebSocket) | Sinalização e alocação de linhas virtuais | 🟡 Parcial |
| **Testes Automatizados** | Vitest | `4.1.11` (143 arquivos, 1.570 testes, 100% passing) | ✅ Operacional |
| **Containers & Deploy** | Docker, Docker Compose e Portainer Swarm | Rede overlay `woo-network`, Traefik reverse proxy | ✅ Operacional |

---

## 2. AUDITORIA DOS MÓDULOS EXISTENTES

### 2.1 Multi-tenancy, White-Label e Hierarquia de Acesso (4 Níveis)

A estrutura de permissionamento do sistema é uma das mais avançadas do ecossistema, implementando 4 níveis reais de governança:

1. **MEGA ADMIN (`platform_members.role = 'mega_admin'`):**
   - Controle total sobre a plataforma SaaS, emissão e revogação de licenças criptográficas assinadas com Ed25519 (`stack_licenses`), cadastro de parceiros revendedores (`resellers`), auditoria de ações cross-tenant (`audit_log`) e gestão de stacks dedicadas (`stacks`).
   - Rotas auditadas: `/platform`, `/platform/licenses`, `/platform/resellers`, `/platform/audit`, `/platform/plans`.

2. **SUPER ADMIN / REVENDEDOR (`reseller_members.role = 'super_admin'`):**
   - Gestão de subcontas corporativas (`reseller_companies`), configuração de identidade visual customizada (Logomarca, cores CSS dinâmicas em `reseller_branding`), provisionamento de infraestrutura própria (Supabase/MinIO do parceiro em `reseller_infra`).
   - Rotas auditadas: `/reseller`, `/reseller/onboarding`, `/api/reseller/*`.

3. **ADMIN / EMPRESA (`profiles.account_role = 'owner' | 'admin'`):**
   - Gestão completa da conta da empresa: usuários e agentes (`account_members`), canais de comunicação, templates de WhatsApp, funis de vendas, automações, fluxos e chaves de API.
   - Rotas auditadas: `/settings`, `/admin`, `/channels`, `/pipelines`, `/agents`.

4. **USUÁRIO / OPERADOR (`profiles.account_role = 'agent'`):**
   - Operação de atendimento na caixa de entrada unificada (`/inbox`), visualização e movimentação de seus leads no pipeline comercial (`/pipelines`), execução de tarefas diárias (`/tasks`) e gestão de contatos (`/contacts`).
   - Visibilidade restrita via RLS (`059_conversation_assignment_visibility.sql`): operadores visualizam apenas as conversas atribuídas a eles ou não atribuídas da sua conta.

### 2.2 Atendimento e Central de Conversas (Inbox Unificada)
- **Status:** **IMPLEMENTADA E TESTADA**
- **Arquivos:** `src/app/(dashboard)/inbox/page.tsx`, `src/components/inbox/*`, `src/lib/inbox/*`.
- **Recursos Validados:**
  - Lista de conversas com sincronização em tempo real via Supabase Realtime (INSERT/UPDATE/DELETE em `messages` e `conversations`).
  - Gravador de áudio nativo no navegador gerando arquivos de voz Opus OGG (`opus-recorder`) compatíveis com PTT do WhatsApp.
  - Visualizador de mídias (imagens, vídeos, áudios, documentos e figurinhas) com suporte a presigned URLs no S3/MinIO.
  - Painel lateral do contato com edição de dados, notas internas, tags coloridas e histórico de negócios.
  - Respostas rápidas acessíveis via atalho `/` com interpolação de variáveis dinâmicas (`{{name}}`, `{{phone}}`).
  - Distribuição automática de leads por **Round-Robin** (`062_round_robin_sla.sql`) e cálculo de temporizador de **SLA de Primeira Resposta** (`sla_status: 'ok' | 'warning' | 'breached'`).

### 2.3 CRM e Gestão de Oportunidades (Pipelines & Deals)
- **Status:** **IMPLEMENTADA E TESTADA**
- **Arquivos:** `src/app/(dashboard)/pipelines/page.tsx`, `src/components/pipelines/*`, `src/lib/deals/*`.
- **Recursos Validados:**
  - Quadro Kanban interativo com drag-and-drop (`@dnd-kit/core`).
  - Estágios customizáveis com cores, posições e limites.
  - Registro imutável de histórico de estágios (`deal_events`) gravando tempo de permanência, autor da troca e alterações de valor.
  - Analytics de funil calculando valor total em aberto, negócios ganhos/perdidos e ticket médio.
  - Associação bidirecional com contatos e conversas.

### 2.4 Motores de WhatsApp (Oficial e Não-Oficial)
- **Status:** **IMPLEMENTADA E TESTADA**
- **Arquivos:** `src/lib/whatsapp/*`, `src/app/api/whatsapp/*`, `services/woomeow/*`.
- **Recursos Validados:**
  - **Meta Cloud API (Oficial):** Envio e recebimento via Graph API, templates HSM aprovados pela Meta com componentes dinâmicos e botões interativos (Quick Reply e Call to Action).
  - **Whatsmeow Golang (Não-Oficial):** Microserviço dedicado em Go 1.24 conectado ao banco Postgres (`sqlstore`) e MinIO S3. Suporta pareamento estável por QR Code, reconexão automática, download decifrado de mídia na memória, upload no MinIO e sincronização de avatares dos contatos (`avatar.go`).
  - **Deduplicação de Contatos:** Resolução canônica de números de telefone e nono dígito brasileiro via trigger e checagem remota `client.IsOnWhatsApp`.

### 2.5 Inteligência Artificial e Agentes SDR
- **Status:** **IMPLEMENTADA (PARCIAL PARA SDR OUTBOUND)**
- **Arquivos:** `src/lib/ai/*`, `src/app/api/ai/*`, `src/components/agents/*`.
- **Recursos Validados:**
  - Base de conhecimento RAG híbrida: chunking semântico de documentos, embeddings vetoriais de 1536 dimensões via `pgvector` e busca de texto completo (FTS) com re-ranking.
  - Auto-reply inteligente com controle de concorrência e detecção de intenção de handoff para atendimento humano.
  - Playground de testes integrado na UI para simular conversas com os agentes.
  - Qualificador de leads básico (`qualification.ts`) voltado a conversas receptivas de imobiliárias.
  - Monitoramento de custos e consumo de tokens por conta (`ai_usage`).
- **Lacuna Técnica:** Falta especialização para **Agente SDR Ativo Outbound** (qualificação BANT estruturada com scoring 0-100 A/B/C, quebra ativa de objeções corporativas e agendamento de reuniões com calendário).

### 2.6 Motores de Automações e Fluxos Visuais
- **Status:** **IMPLEMENTADA E TESTADA**
- **Arquivos:** `src/lib/flows/*`, `src/lib/automations/*`, `src/components/flows/*`.
- **Recursos Validados:**
  - Construtor visual de fluxos baseado em nós e arestas com `@xyflow/react`.
  - Motor de execução com nós de mensagem, condição (if/else), espera temporizada (wait), transição de estágio e atribuição de tag.
  - Motor de automações lineares acionado por webhooks, triggers de banco e cron job (`woocrm-cron` disparando a cada 1 minuto).

---

## 3. O QUE ESTÁ QUEBRADO OU PRECISA DE CORREÇÃO IMEDIATA

1. **Persistência de Credenciais por Tenant no Frontend (Requisito Mandatório do Usuário):**
   - *Problema:* Algumas integrações ainda dependem de chaves globais no `.env.local` da máquina/servidor.
   - *Correção Necessária:* Implementar tabela com encriptação AES-256 e telas de cadastro individual no frontend (`/settings/integrations`) para que cada empresa cadastre sua própria chave de API (OpenAI/Groq/Gemini, Google Places API, Provedor CNPJ, SMTP/IMAP).
2. **Gateway WooCalls (Softphone no Navegador):**
   - *Problema:* O cliente `wacalls-client.ts` está com simulação de chamada no navegador; a troca de pacotes SDP WebRTC entre o browser e o container `woocrm-wacalls` precisa ser finalizada para chamadas telefônicas ativas e receptivas reais.
3. **Importação Apenas em CSV:**
   - *Problema:* O sistema atualmente aceita apenas arquivos `.csv`. Planilhas `.xlsx` do Excel falham no modal de importação.
   - *Correção:* Adicionar parser binário de Excel (`xlsx`/`exceljs`) leve e sem vazamento de memória.

---

## 4. O QUE ESTÁ AUSENTE (LACUNAS PARA PARIDADE COM CADENCEFLOW)

1. **Módulo de Prospecção Ativa B2B (Geração de Leads):**
   - Pesquisa de empresas via Google Maps (Places API / Places Search).
   - Pesquisa corporativa por Google Search / Web scraping ético.
   - Consulta enriquecida de CNPJ (Receita Federal / BrasilAPI / Minha Receita): Razão Social, Nome Fantasia, CNAE Primário e Secundários, Natureza Jurídica, Data de Abertura, Situação Cadastral, Capital Social, Endereço completo, Quadro de Sócios e Administradores (QSA) e Decisores.
   - Filtros dinâmicos por estado (UF), município, porte e atividade econômica.
2. **Mecanismo de ICP & Qualificação por IA com Score 0-100:**
   - Cadastro flexível de Perfil de Cliente Ideal (ICP) por empresa (Segmentos, Porte, Faturamento estimado, Dores, Tecnologias, Critérios Positivos, Critérios Negativos e Critérios de Exclusão).
   - Avaliação por IA do site da empresa e dos dados cadastrais com pontuação de 0 a 100, classificação A/B/C, status (Qualificado / Em Análise / Desqualificado) e **justificativa textual transparente**.
3. **Motor de Cadências Multicanal (Outbound Sales Sequences):**
   - Criação de sequências comerciais multietapas: E-mail de Prospecção -> WhatsApp -> Tarefa de Contato no LinkedIn -> Ligação telefônica.
   - Interrupção automática imediata assim que o lead responder (Stop on Reply) ou agendar reunião.
   - Janelas de disparo (ex: dias úteis, 08:30 às 17:30 no fuso do lead) e limites diários anti-bloqueio.
4. **Canais E-mail para Prospecção e Inbox Unificada:**
   - Conexão de caixas postais do vendedor (SMTP/IMAP) para envio de cadências frias e recebimento de respostas no mesmo Inbox.
5. **Agendamento de Reuniões Integrado ao Agente SDR:**
   - Integração com Google Calendar / Cal.com para o robô de IA enviar horários livres e confirmar reuniões diretamente na agenda do vendedor.

