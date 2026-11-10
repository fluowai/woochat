# ARQUITETURA PROPOSTA — PLATAFORMA INTEGRADA WOOTECH
## (Prospecção B2B, Inteligência Comercial, Cadências Multicanal & CRM)

**Data da Proposta:** 09 de Novembro de 2026  
**Diretriz Fundamental:** **Evolução Não-Destrutiva**. Nenhuma funcionalidade, banco de dados ou integração estável do sistema atual será reconstruída do zero ou removida.

---

## 1. VISÃO GERAL DA ARQUITETURA ALVO

A arquitetura proposta expande modularmente o ecossistema existente, integrando 4 novos subsistemas estratégicos construídos sobre a mesma base tecnológica (Next.js 16 + PostgreSQL/Supabase RLS + Docker Swarm):

```mermaid
flowchart TD
    subgraph "1. Prospecção Ativa B2B"
        GMaps["Google Maps & Web Scraper"]
        CNPJ["Consulta CNPJ / Receita Federal"]
        Crawler["Crawler de Sites & Metadados"]
        ImportXLSX["Importador CSV / XLSX"]
    end

    subgraph "2. Inteligência Comercial & ICP"
        ICPDef["Definição de ICP & Persona"]
        AIJudge["Avaliador de ICP & Scoring IA (0-100)"]
        EnrichStore["Repositório de Empresas & Decisores"]
    end

    subgraph "3. Motor de Cadências Multicanal"
        CadenceEngine["Sequenciador de Cadências (Passos/Janelas)"]
        StopOnReply["Middleware 'Stop on Reply'"]
        ChannelEmail["Canal E-mail (SMTP/IMAP do Usuário)"]
        ChannelWA["Canal WhatsApp (Whatsmeow / Meta WABA)"]
        ChannelTasks["Tarefas Manuais (LinkedIn / Ligações)"]
    end

    subgraph "4. Atendimento, CRM & SDR"
        UnifiedInbox["Inbox Unificado (WhatsApp + E-mail)"]
        SDRBot["Agente SDR IA (BANT + Objeções)"]
        BookingEngine["Agendador de Reuniões (Calendário)"]
        KanbanCRM["Kanban CRM & Round-Robin Leads"]
    end

    subgraph "5. Base de Dados & Multi-Tenant"
        Postgres[("PostgreSQL 15+ (RLS + pgvector)")]
        Tenants[("Configurações & Chaves por Tenant (AES-256)")]
    end

    GMaps --> EnrichStore
    CNPJ --> EnrichStore
    Crawler --> EnrichStore
    ImportXLSX --> EnrichStore

    EnrichStore --> AIJudge
    ICPDef --> AIJudge
    AIJudge -->|Leads Qualificados Tier A/B| CadenceEngine

    CadenceEngine --> ChannelEmail
    CadenceEngine --> ChannelWA
    CadenceEngine --> ChannelTasks

    ChannelEmail -->|Resposta do Lead| StopOnReply
    ChannelWA -->|Resposta do Lead| StopOnReply
    StopOnReply -->|Transfere para| UnifiedInbox
    StopOnReply -->|Dispara| SDRBot

    SDRBot -->|Qualifica & Envia Link| BookingEngine
    BookingEngine -->|Reunião Agendada| KanbanCRM

    EnrichStore --> Postgres
    CadenceEngine --> Postgres
    Tenants --> Postgres
```

---

## 2. NOVOS SUBSISTEMAS E EXPANSÕES ARQUITETURAIS

### 2.1 Subsistema 1: Geração de Leads e Enriquecimento B2B
- **Objetivo:** Permitir ao usuário prospectar empresas por segmento e localidade, consultar dados cadastrais oficiais e identificar sócios/decisores.
- **Componentes:**
  1. `src/lib/prospecting/google-maps.ts`: Motor de busca de pontos comerciais locais via Google Places API / Web Search com captura de Nome Fantasia, Telefone, Endereço, Website e Classificação.
  2. `src/lib/prospecting/cnpj-service.ts`: Cliente unificado para APIs de CNPJ (BrasilAPI / Minha Receita / ReceitaWS / CNPJ.ws) com cache relacional no PostgreSQL, capturando Razão Social, CNAE Primário/Secundários, Porte, Capital Social, Data de Fundação, Situação Cadastral e Sócios (QSA).
  3. `src/lib/prospecting/site-crawler.ts`: Fetcher seguro com timeout e parser HTML leve para ler as páginas institucionais da empresa e extrair palavras-chave e dores de mercado.
  4. `src/components/contacts/import-modal.tsx`: Atualização do modal para aceitar planilhas Excel `.xlsx` via biblioteca `xlsx`, com mapeamento visual interativo de colunas.

### 2.2 Subsistema 2: Mecanismo de ICP e Qualificação com IA (Scoring 0-100)
- **Objetivo:** Filtrar leads frios antes do disparo, garantindo que apenas empresas alinhadas ao Perfil de Cliente Ideal recebam abordagens comerciais.
- **Componentes:**
  1. `src/lib/icp/scoring-engine.ts`: Algoritmo híbrido que combina:
     - **Regras Determinísticas (Hard Filters):** CNAE incompatível, empresa com situação baixada ou capital social fora da faixa causam descarte imediato.
     - **Avaliação Semântica por IA (LLM via chave do tenant):** Compara a proposta da empresa no site com as dores resolvidas pelo cliente, gerando nota de 0 a 100, classificação A (80-100), B (50-79) ou C (0-49) e **justificativa textual transparente**.
  2. `src/app/(dashboard)/icp/page.tsx`: Tela de configuração visual do ICP com pesos por critério, dores e exclusões.

### 2.3 Subsistema 3: Motor de Cadências Comerciais Multicanal
- **Objetivo:** Automatizar sequências coordenadas de abordagens com intervalo em dias/horas, controle de horários úteis e interrupção imediata após resposta.
- **Componentes:**
  1. `src/lib/cadences/engine.ts`: Sequenciador assíncrono executado via Cron que avalia os contatos inscritos em cada etapa da cadência.
  2. `src/lib/cadences/stop-on-reply.ts`: Middleware acionado pelos webhooks do WhatsApp e do E-mail. Ao detectar qualquer mensagem inbound recebida de um lead cadastrado em cadência ativa, o status da inscrição é alterado para `responded` e todas as mensagens programadas futuras são imediatamente abortadas.
  3. `src/lib/email/outbound-provider.ts`: Cliente SMTP/IMAP para disparo pelo e-mail próprio do vendedor (Google Workspace, Outlook, Titan, etc.) com criptografia das credenciais no banco por tenant.
  4. **Controle de Cadência e Anti-Spam:**
     - Janelas de envio: Segunda a Sexta, das 09:00 às 18:00 (respeitando o DDD/fuso do lead).
     - Throttling: Intervalo aleatório de 30 a 90 segundos entre disparos de WhatsApp e limites diários por caixa postal para prevenir bloqueios.

### 2.4 Subsistema 4: Agente SDR Ativo e Agendamento Integrado
- **Objetivo:** Converter respostas de prospecção em reuniões agendadas na agenda do vendedor.
- **Componentes:**
  1. `src/lib/ai/sdr-agent.ts`: Evolução do prompt de sistema e motor de decisão da IA. O agente utiliza a base de conhecimento RAG para responder dúvidas, aplica a metodologia BANT (Budget, Authority, Need, Timing), contorna objeções e faz a transição ativa: *"Faz sentido conversarmos 15 minutos na terça às 10h ou às 15h?"*.
  2. `src/lib/calendar/booking-service.ts`: Geração e envio de links de agendamento (Cal.com / Google Calendar) e registro do compromisso no CRM como oportunidade ganha ou etapa "Reunião Agendada".

### 2.5 Subsistema 5: Gestão de Credenciais por Tenant no Frontend (Mandatório)
- **Objetivo:** Atender à regra estrita do usuário: cada empresa cadastra suas próprias variáveis e chaves de API pela interface do sistema.
- **Componentes:**
  1. Tabela `public.tenant_integrations` com criptografia simétrica AES-256 no banco de dados.
  2. Tela em `src/app/(dashboard)/settings/integrations/page.tsx` permitindo ao Administrador da empresa cadastrar individualmente:
     - Chave da Google Places / Maps API.
     - Chave do Provedor de CNPJ (se utilizar provedor pago) ou seleção do provedor gratuito (BrasilAPI / Minha Receita).
     - Provedor de IA da empresa (OpenAI, Anthropic, Gemini, Groq ou endpoint local compatível).
     - Servidor SMTP e IMAP da empresa (Host, Porta, Usuário, Senha de Aplicativo).
     - Link de Agendamento do Calendário da equipe comercial.

---

## 3. MODELO DE DADOS PROPOSTO (NOVAS TABELAS & MIGRATIONS)

As seguintes migrations complementares serão criadas, seguindo a numeração sequencial do projeto a partir de `071_`:

1. `071_tenant_integrations.sql`: Tabela de credenciais encriptadas por tenant (`account_id`, `provider_type`, `credentials_encrypted`, `is_active`).
2. `072_companies_and_prospecting.sql`: Tabelas `companies` (Razão Social, CNPJ, CNAE, Porte, QSA) e `prospecting_leads` (origem, website, telefone, status de enriquecimento).
3. `073_icp_definitions_and_scoring.sql`: Tabelas `icp_definitions` (critérios positivos, negativos, CNAEs aceitos) e `lead_qualifications` (score 0-100, classificação A/B/C, resumo da IA).
4. `074_cadences_and_sequences.sql`: Tabelas `cadences`, `cadence_steps` (canal, delay, template), `cadence_enrollments` (lead_id, status: active, responded, finished, paused) e `cadence_logs`.
5. `075_email_accounts_and_outbound.sql`: Tabelas `email_accounts` (conexão SMTP/IMAP do vendedor) e `email_messages` (histórico de e-mails de prospecção).
6. `076_calendar_and_meetings.sql`: Tabela `meetings` para registro de reuniões agendadas pelo SDR vinculadas a deals e contatos.

---

## 4. IMPACTO ARQUITETURAL E COMPATIBILIDADE
- **Zero Quebra de Contratos:** Todas as tabelas existentes (`contacts`, `conversations`, `deals`, `pipelines`, `accounts`) continuam funcionando com suas chaves estrangeiras preservadas.
- **Docker e Portainer:** Nenhum contêiner novo é obrigatório. O Next.js (`woocrm-app`) absorve os novos módulos e o cron existente (`woocrm-cron`) orquestra o agendador de cadências via chamada HTTP.
- **Isolamento de Segurança:** Todas as novas tabelas utilizam RLS estrito baseado em `account_id = auth.jwt()->>'account_id'`.

