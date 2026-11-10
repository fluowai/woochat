# INVENTÁRIO TÉCNICO DE FUNCIONALIDADES — SISTEMA WOOTECH

**Classificação Oficial:**
- `IMPLEMENTADA E TESTADA`: Código completo no frontend/backend, tabelas ativas, rotas operacionais e cobertura por testes automatizados.
- `IMPLEMENTADA SEM TESTES`: Funcionalidade com código operacional no frontend/backend, mas sem testes automatizados dedicados.
- `PARCIAL`: Parte do fluxo está desenvolvida, mas faltam etapas críticas para funcionamento autônomo.
- `AUSENTE`: Não existe no código, nas migrations ou na interface.
- `COM ERRO`: Existe, mas quebra em tempo de execução ou possui falha impeditiva.
- `DEPENDENTE DE INTEGRAÇÃO`: Código pronto no sistema, aguardando cadastro de credencial externa pelo usuário.

---

## 1. MÓDULO: ATENDIMENTO, CONVERSAS E INBOX

### 1.1 Caixa de Entrada Unificada (Inbox Realtime)
- **Status:** `IMPLEMENTADA E TESTADA`
- **Arquivos:** `src/app/(dashboard)/inbox/page.tsx`, `src/components/inbox/conversation-list.tsx`, `src/components/inbox/message-bubble.tsx`, `src/lib/inbox/conversations.ts`
- **Endpoints:** `/api/v1/conversations`, `/api/v1/messages`
- **Tabelas:** `public.conversations`, `public.messages`, `public.contacts`
- **Dependências:** Supabase Realtime, MinIO S3
- **Problemas Encontrados:** Falta filtro visual para canais de E-mail (atualmente lista apenas WhatsApp).
- **Correções Necessárias:** Adicionar aba de seleção de canal (Todos, WhatsApp, E-mail) no topo da Inbox.
- **Esforço Estimado:** 8 horas
- **Prioridade:** ALTA

### 1.2 Gravação e Reprodução de Áudio Nativo (Opus OGG / PTT)
- **Status:** `IMPLEMENTADA E TESTADA`
- **Arquivos:** `src/components/inbox/message-composer.tsx`, `src/components/inbox/audio-player.tsx`, `src/lib/audio/opus.ts`
- **Endpoints:** `/api/whatsapp/send`, `/api/media/presign`
- **Tabelas:** `public.messages`
- **Dependências:** `opus-recorder`, microfone do navegador, MinIO S3
- **Problemas Encontrados:** Nenhum no WhatsApp. Áudio não pode ser enviado para canais de e-mail.
- **Correções Necessárias:** Desabilitar botão de microfone quando a conversa selecionada for de canal de E-mail.
- **Esforço Estimado:** 2 horas
- **Prioridade:** BAIXA

### 1.3 Roteamento de Leads e SLA (Round-Robin)
- **Status:** `IMPLEMENTADA E TESTADA`
- **Arquivos:** `src/app/api/account/routing/route.ts`, `src/lib/routing/round-robin.ts`, `src/components/settings/routing-tab.tsx`
- **Endpoints:** `/api/account/routing`
- **Tabelas:** `public.accounts` (`routing_settings`, `last_round_robin_agent_id`), `public.conversations` (`sla_status`, `waiting_since`)
- **Dependências:** Migration `062_round_robin_sla.sql`
- **Problemas Encontrados:** O rodízio considera apenas operadores com `is_online=true` ou todos da conta, mas não possui regras por especialidade/segmento de prospecção.
- **Correções Necessárias:** Adicionar suporte a grupos de roteamento por tags de qualificação (ex: "Leads Tier A" vão para vendedores seniores).
- **Esforço Estimado:** 12 horas
- **Prioridade:** MÉDIA

---

## 2. MÓDULO: CANAIS DE COMUNICAÇÃO

### 2.1 WhatsApp Oficial (Meta Cloud API)
- **Status:** `IMPLEMENTADA E TESTADA`
- **Arquivos:** `src/lib/whatsapp/meta-api.ts`, `src/app/api/whatsapp/webhook/route.ts`, `src/components/settings/whatsapp-tab.tsx`
- **Endpoints:** `/api/whatsapp/webhook`, `/api/whatsapp/send`, `/api/whatsapp/templates`
- **Tabelas:** `public.whatsapp_config`, `public.message_templates`
- **Dependências:** Conta Meta Business Manager, WABA Phone ID, Access Token
- **Problemas Encontrados:** O token da Meta atualmente é gravado na tabela `whatsapp_config`, mas faltava formulário mais acessível e seguro com validação de status de saúde do número em tempo real.
- **Correções Necessárias:** Tela de diagnóstico de saúde do canal com botão "Testar Conexão Oficial".
- **Esforço Estimado:** 6 horas
- **Prioridade:** MÉDIA

### 2.2 WhatsApp Conexão Direta QR Code (Whatsmeow Golang)
- **Status:** `IMPLEMENTADA E TESTADA`
- **Arquivos:** `services/woomeow/*`, `src/lib/whatsapp/providers/whatsmeow-provider.ts`, `src/app/api/whatsapp/webhooks/whatsmeow/route.ts`
- **Endpoints:** `/api/whatsapp/instances`, `/api/whatsapp/instances/messages`, `/api/whatsapp/webhooks/whatsmeow`
- **Tabelas:** `public.whatsapp_channels` (provider = 'whatsmeow'), `services/woomeow/db` (tabelas do Whatsmeow no Postgres)
- **Dependências:** Container `woocrm-whatsmeow`, MinIO S3
- **Problemas Encontrados:** Nenhuma falha detectada; migração concluída do Baileys para Whatsmeow com durabilidade em banco.
- **Correções Necessárias:** Manter monitoramento de reconexão e healthcheck no painel de canais.
- **Esforço Estimado:** 4 horas
- **Prioridade:** BAIXA

### 2.3 Canal de E-mail para Prospecção e Outbound (SMTP / IMAP)
- **Status:** `AUSENTE`
- **Arquivos:** A ser criado em `src/lib/email/outbound-provider.ts`, `src/app/api/email/*`
- **Endpoints:** `/api/email/accounts`, `/api/email/send`, `/api/email/sync`
- **Tabelas:** A ser criada `public.email_accounts`, `public.email_messages`
- **Dependências:** Servidor SMTP/IMAP do cliente (Gmail, Google Workspace, Outlook, Titan, Hostinger)
- **Problemas Encontrados:** O sistema só possui o Resend para e-mails transacionais do sistema (recuperação de senha). Não possui envio pelo e-mail do vendedor.
- **Correções Necessárias:** Desenvolver módulo de integração SMTP/IMAP com criptografia de senha de aplicativo por tenant, fila de envio com limites diários e escuta IMAP para detecção de respostas.
- **Esforço Estimado:** 32 horas
- **Prioridade:** ALTA (Essencial para Cadências Multicanal)

### 2.4 Voz e Telefonia (WooCalls WebRTC)
- **Status:** `PARCIAL`
- **Arquivos:** `src/lib/calls/wacalls-client.ts`, `src/app/api/woocalls/session/route.ts`, `services/wacalls/*`
- **Endpoints:** `/api/woocalls/session`, `/calls/ws`
- **Tabelas:** `public.whatsapp_channels` (`is_voice_allocated`)
- **Dependências:** Container `woocrm-wacalls` (Go)
- **Problemas Encontrados:** A UI simula a chamada com timeout em JavaScript em vez de abrir fluxo real de áudio WebRTC de ponta a ponta.
- **Correções Necessárias:** Conectar o handshake WebRTC SDP/ICE no navegador ao container WooCalls ou integrar com provedor de telefonia SIP/VoIP.
- **Esforço Estimado:** 24 horas
- **Prioridade:** MÉDIA

---

## 3. MÓDULO: CRM E PIPELINE COMERCIAL

### 3.1 Kanban de Negócios e Oportunidades (Pipelines)
- **Status:** `IMPLEMENTADA E TESTADA`
- **Arquivos:** `src/app/(dashboard)/pipelines/page.tsx`, `src/components/pipelines/pipeline-board.tsx`, `src/components/pipelines/deal-form.tsx`
- **Endpoints:** `/api/v1/leads`, consultas Diretas Supabase via RLS
- **Tabelas:** `public.pipelines`, `public.pipeline_stages`, `public.deals`, `public.deal_events`
- **Dependências:** `@dnd-kit/core`, `@dnd-kit/sortable`
- **Problemas Encontrados:** Falta campo de CNPJ e dados corporativos (Razão Social, Porte, CNAE) diretamente vinculados ao card do negócio.
- **Correções Necessárias:** Estender tabela `deals` com chave estrangeira opcional `company_id` e exibição de badges corporativos no Kanban.
- **Esforço Estimado:** 8 horas
- **Prioridade:** ALTA

### 3.2 Gestão de Tarefas e Agendamentos
- **Status:** `IMPLEMENTADA E TESTADA`
- **Arquivos:** `src/app/(dashboard)/tasks/page.tsx`, `src/lib/tasks/tasks.ts`
- **Endpoints:** Supabase Client via RLS
- **Tabelas:** `public.tasks`
- **Dependências:** Nenhuma externa
- **Problemas Encontrados:** Tarefas ficam isoladas na página de tarefas; falta alerta no inbox e sincronização com Google Calendar.
- **Correções Necessárias:** Adicionar aba de tarefas dentro da conversa na Inbox e criar integração de calendário.
- **Esforço Estimado:** 16 horas
- **Prioridade:** MÉDIA

---

## 4. MÓDULO: PROSPECÇÃO ATIVA B2B (CADENCEFLOW PARITY)

### 4.1 Pesquisa de Empresas por Google Maps e Google Search
- **Status:** `AUSENTE`
- **Arquivos:** A ser criado em `src/lib/prospecting/google-maps.ts`, `src/app/api/prospecting/search/route.ts`
- **Endpoints:** `/api/prospecting/search/maps`, `/api/prospecting/search/web`
- **Tabelas:** A ser criada `public.prospecting_searches`, `public.prospecting_leads`
- **Dependências:** Google Places API ou serviço scraper local/headless com proxy
- **Problemas Encontrados:** Recurso inexistente na base atual.
- **Correções Necessárias:** Criar motor de busca com formulário por termo (ex: "Clínicas Odontológicas"), cidade, estado e raio em km, com captura de Nome, Endereço, Telefone, Website, Avaliações e Horário de Funcionamento.
- **Esforço Estimado:** 28 horas
- **Prioridade:** CRÍTICA (Pilar central do novo produto)

### 4.2 Enriquecimento e Validação de CNPJ (Receita Federal / QSA)
- **Status:** `AUSENTE`
- **Arquivos:** A ser criado em `src/lib/prospecting/cnpj-service.ts`, `src/app/api/prospecting/cnpj/[cnpj]/route.ts`
- **Endpoints:** `/api/prospecting/cnpj/:cnpj`
- **Tabelas:** A ser criada `public.companies`, `public.company_officers`
- **Dependências:** APIs autorizadas (BrasilAPI / Minha Receita / ReceitaWS / CNPJ.ws)
- **Problemas Encontrados:** Não existe tabela nem serviço para dados cadastrais de pessoa jurídica.
- **Correções Necessárias:** Desenvolver cliente unificado com cache local em PostgreSQL (evitando requisições repetidas para o mesmo CNPJ), extraindo Razão Social, CNAE principal/secundários, Porte, Capital Social, Data de Abertura, Situação Cadastral e Sócios/Administradores (QSA).
- **Esforço Estimado:** 20 horas
- **Prioridade:** CRÍTICA

### 4.3 Importação de Contatos em Planilhas Excel (.XLSX)
- **Status:** `PARCIAL` (Atualmente só importa .CSV)
- **Arquivos:** `src/components/contacts/import-modal.tsx`, `src/lib/contacts/parse-contact-csv.ts`
- **Endpoints:** Supabase Client via RLS
- **Tabelas:** `public.contacts`, `public.tags`
- **Dependências:** Parser de planilha
- **Problemas Encontrados:** O modal rejeita arquivos `.xlsx`.
- **Correções Necessárias:** Adicionar biblioteca de leitura de planilhas (`xlsx` ou `exceljs`) no `import-modal.tsx` mapeando colunas automaticamente.
- **Esforço Estimado:** 6 horas
- **Prioridade:** ALTA

---

## 5. MÓDULO: ICP, PERSONA E QUALIFICAÇÃO COM IA

### 5.1 Motor de Definição de ICP e Scoring 0-100
- **Status:** `AUSENTE`
- **Arquivos:** A ser criado em `src/lib/icp/scoring-engine.ts`, `src/app/api/icp/evaluate/route.ts`
- **Endpoints:** `/api/icp/profiles`, `/api/icp/evaluate`
- **Tabelas:** A ser criada `public.icp_definitions`, `public.lead_qualifications`
- **Dependências:** LLM (OpenAI / Gemini / Groq configurável pelo tenant)
- **Problemas Encontrados:** O sistema possui apenas um avaliador em `src/lib/ai/qualification.ts` hardcoded para conversas de compradores de imóveis.
- **Correções Necessárias:** Criar entidade de ICP no banco e algoritmo que pondera CNAE (peso), Porte (peso), Localização (peso), Presença Digital (peso) e gera score 0-100, Tier A/B/C e justificativa textual transparente.
- **Esforço Estimado:** 24 horas
- **Prioridade:** CRÍTICA

### 5.2 Leitura de Site e Presença Digital da Empresa por IA
- **Status:** `AUSENTE`
- **Arquivos:** A ser criado em `src/lib/prospecting/site-crawler.ts`
- **Endpoints:** `/api/prospecting/enrich/website`
- **Tabelas:** `public.prospecting_leads` (`website_summary`, `technologies_detected`)
- **Dependências:** Fetcher com timeout seguro e parser HTML leve
- **Problemas Encontrados:** Inexistente.
- **Correções Necessárias:** Implementar leitor de home/sobre/contato do site corporativo, extraindo proposta de valor e identificando se a empresa encaixa nas dores do cliente.
- **Esforço Estimado:** 16 horas
- **Prioridade:** ALTA

---

## 6. MÓDULO: MOTOR DE CADÊNCIAS MULTICANAL

### 6.1 Sequenciador de Abordagens de Vendas (Sales Cadences)
- **Status:** `AUSENTE`
- **Arquivos:** A ser criado em `src/lib/cadences/engine.ts`, `src/app/(dashboard)/cadences/*`, `src/app/api/cadences/*`
- **Endpoints:** `/api/cadences`, `/api/cadences/:id/enroll`, `/api/cadences/cron`
- **Tabelas:** A ser criada `public.cadences`, `public.cadence_steps`, `public.cadence_enrollments`, `public.cadence_logs`
- **Dependências:** Cron job, Canais de E-mail, WhatsApp e Tarefas
- **Problemas Encontrados:** Existem `flows` (chatbots reativos para clientes que iniciam conversa) e `automations` (regras pontuais if-then), mas não há sequenciador temporal contínuo para prospecção fria multicanal com parada por resposta.
- **Correções Necessárias:** Implementar motor de cadências dedicado, garantindo "Stop on Reply", janelas de envio (horário comercial) e limites diários anti-spam.
- **Esforço Estimado:** 40 horas
- **Prioridade:** CRÍTICA

---

## 7. MÓDULO: AGENTE SDR E AGENDAMENTO DE REUNIÕES

### 7.1 Agente SDR BANT com Quebra de Objeções
- **Status:** `PARCIAL`
- **Arquivos:** `src/lib/ai/auto-reply.ts`, `src/components/agents/ai-config.tsx`
- **Endpoints:** `/api/ai/autoreply`, `/api/ai/config`
- **Tabelas:** `public.ai_config`, `public.ai_knowledge`
- **Dependências:** LLM multi-provider
- **Problemas Encontrados:** O agente atual atua como FAQ assistente (tira dúvidas a partir de PDFs). Ele não conduz a conversa proativamente para agendar reunião nem qualifica BANT (Budget, Authority, Need, Timing).
- **Correções Necessárias:** Adicionar perfil funcional "SDR / Pré-vendedor Ativo", com instruções de condução comercial, identificação de tomador de decisão e transição para agendamento.
- **Esforço Estimado:** 18 horas
- **Prioridade:** ALTA

### 7.2 Agendamento de Reuniões Integrado com Calendário
- **Status:** `AUSENTE`
- **Arquivos:** A ser criado em `src/lib/calendar/booking.ts`, `src/app/api/calendar/*`
- **Endpoints:** `/api/calendar/slots`, `/api/calendar/book`
- **Tabelas:** A ser criada `public.calendar_integrations`, `public.meetings`
- **Dependências:** Cal.com API, Google Calendar API ou links de agenda personalizados por vendedor
- **Problemas Encontrados:** O robô não possui ferramenta de agendamento automático de compromissos com checagem de horários vagos.
- **Correções Necessárias:** Desenvolver integração para envio de links de agendamento dinâmicos e registro do compromisso no CRM.
- **Esforço Estimado:** 20 horas
- **Prioridade:** ALTA

