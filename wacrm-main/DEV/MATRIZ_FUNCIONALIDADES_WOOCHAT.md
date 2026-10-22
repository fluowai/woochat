# MATRIZ DE FUNCIONALIDADES DO WOOCHAT — ECOSSISTEMA WOOTECH

**Documento:** Matriz de Rastreabilidade Funcional, Validação e Lacunas Técnicas  
**Versão:** 1.0 (Auditada com evidências de código-fonte, rotas e banco de dados)  
**Critério de Classificação:**
- **[CONCLUÍDO] Implementado e Validado:** Código completo no frontend e backend, tabelas criadas no banco, rotas ativas e testes aprovados.
- **[PARCIAL] Parcialmente Implementado:** Funcionalidade em desenvolvimento; partes do fluxo estão prontas, mas há lacunas críticas de execução ou dependências inativas.
- **[UI ONLY] Apenas Interface:** Telas, formulários ou botões visíveis para o usuário, mas conectados a mocks ou sem persistência/ação real no backend.
- **[BACKEND ONLY] Apenas Backend:** Migrations, tabelas ou endpoints criados, porém sem telas ou controles disponíveis na interface do usuário.
- **[AUSENTE] Não Localizado / Ausente:** Recurso não existe no código, nas migrations ou na infraestrutura Docker.
- **[INCONCLUSIVO] Inconclusivo:** Evidências contraditórias ou dependente de homologação com chaves externas em produção.

---

## ÁREA A: ATENDIMENTO E CAIXA DE ENTRADA (INBOX)

| Funcionalidade | Arquivos & Componentes | Endpoints, Tabelas & Migrations | Status | Evidência Técnica | Riscos & Limitações Identificadas |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Caixa de Entrada Compartilhada** | `src/app/(dashboard)/inbox/page.tsx`, `src/components/inbox/conversation-list.tsx` | Tabelas: `conversations`, `messages`, `contacts`. Migrations: `001`, `017` | **[CONCLUÍDO]** | Interface reativa com lista de conversas, filtros (abertas, resolvidas, todas) e sincronização via Supabase Realtime. | Alto volume de mensagens simultâneas exige paginação virtualizada para evitar travamento de DOM. |
| **Atribuição a Atendentes** | `src/components/inbox/conversation-list.tsx`, `src/lib/inbox/conversations.ts` | Coluna: `conversations.assigned_agent_id`. Migrations: `017`, `059` | **[CONCLUÍDO]** | Seletor de membros da equipe no topo do chat; RLS da migração 059 restringe visão de operadores quando ativada. | Atribuição manual; não há fila inteligente ou distribuição automática no recebimento. |
| **Transferência entre Atendentes** | `src/components/inbox/conversation-list.tsx` | RPC/Update: `conversations.assigned_agent_id` | **[CONCLUÍDO]** | Dropdown permite alterar o atendente responsável imediatamente. | Não grava nota de transferência ou motivo da troca no histórico da conversa. |
| **Respostas Rápidas (Snippets)** | `src/components/inbox/quick-reply-picker.tsx`, `src/app/api/quick-replies/` | Tabela: `quick_replies`. Migration: `000` (linhas 4836+) | **[CONCLUÍDO]** | Gatilho por caractere `/` no input; pré-visualização, atalhos de teclado e substituição de variáveis (`{{name}}`). | Respostas rápidas são limitadas a texto; não suportam mídia pré-anexada diretamente. |
| **Contatos, Tags e Notas** | `src/components/inbox/contact-sidebar.tsx`, `src/components/contacts/` | Tabelas: `contacts`, `tags`, `contact_tags`, `contact_notes`. Migrations: `001`, `025` | **[CONCLUÍDO]** | Painel lateral direito no chat com edição em tempo real de nome, e-mail, tags e bloco de notas internas. | Notas são apenas texto simples; sem suporte a menções de usuários (`@atendente`). |
| **Mensagens de Áudio (Gravador Opus)** | `src/components/inbox/message-composer.tsx` | Lib: `opus-recorder`. Bucket: `chat-media`. Migration: `023` | **[CONCLUÍDO]** | Gravador de voz embutido no navegador gerando arquivo `.ogg` em codec Opus nativo para WhatsApp PTT. | Depende de autorização do microfone pelo navegador do usuário. |
| **Anexos e Documentos** | `src/components/inbox/message-media.tsx`, `src/components/inbox/media-lightbox.tsx` | Bucket: `chat-media`. Rota: `/api/media/upload`. Migrations: `023`, `043` | **[CONCLUÍDO]** | Upload de imagens, vídeos e PDFs com pré-visualização em lightbox e espelhamento no storage local. | Limite estrito de 16MB por anexo imposto pela política da Meta e pelo bucket Supabase. |
| **Indicadores de Entrega e Leitura** | `src/components/inbox/message-bubble.tsx` | Tabela: `messages` (colunas `status`, `error_code`, `error_details`). Migration: `042` | **[CONCLUÍDO]** | Exibição de ticks (enviando, enviado, entregue, lido) e badge de erro com tooltip explicativo decodificado. | Ticks azuis dependem de confirmação de leitura habilitada pelo cliente em seu WhatsApp pessoal. |
| **Mensagens Interativas (Botões e Listas)** | `src/components/interactive/`, `src/lib/whatsapp/interactive.ts` | Migration: `035_interactive_messages.sql` | **[CONCLUÍDO]** | Builder de botões de resposta rápida e menus de seleção vertical com validação de payload Meta. | Suportado exclusivamente via canal Meta Cloud API oficial (não funciona no canal QR Code Baileys). |
| **SLA & Horários de Atendimento** | *Não localizado* | Sem tabelas ou jobs | **[AUSENTE]** | Não foram encontradas regras de cálculo de tempo de primeira resposta, horário comercial ou alertas de estouro. | Risco de perda de leads por demora no atendimento sem sinalização aos gestores. |
| **Filas e Departamentos Automáticos** | *Não localizado* | Sem tabelas de departamentos | **[AUSENTE]** | O sistema opera com times planos (`accounts` -> `account_members`); não há entidades de Departamentos/Sacas. | Clientes corporativos maiores não conseguem segregar fila de Suporte da fila de Vendas nativamente. |

---

## ÁREA B: CANAIS DE COMUNICAÇÃO

| Canal | Arquivos & Componentes | Endpoints, Tabelas & Migrations | Status | Evidência Técnica | Riscos & Limitações Identificadas |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **WhatsApp Meta Cloud API (Oficial)** | `src/lib/whatsapp/meta-api.ts`, `src/components/settings/whatsapp-tab.tsx` | Tabela: `whatsapp_config`. Rota: `/api/whatsapp/webhook`. Migrations: `001`, `013`, `054` | **[CONCLUÍDO]** | Conexão WABA oficial, envio de templates HSM aprovados, webhooks autenticados por HMAC SHA-256 e typing indicator. | Janela de 24 horas para mensagens livres; após a janela exige templates utilitários tarifados pela Meta. |
| **WhatsApp Direct QR Code (WooHub / WA-AKG)** | `src/components/settings/wa-akg-connect-modal.tsx`, `src/app/api/whatsapp/channels/` | Tabela: `whatsapp_channels`. Serviço: `woocrm-wa-akg:3001`. Migrations: `047`, `051`, `055` | **[CONCLUÍDO]** | Pareamento via QR Code Baileys persistido em banco isolado `woohub`. Envio de texto, mídia e recebimento de webhooks. | Risco contínuo de desconexão e bloqueio de chips caso utilizado para disparos em massa agressivos. |
| **WhatsApp Voice Gateway (WooCalls)** | `src/lib/calls/wacalls-client.ts`, `src/app/api/woocalls/session/route.ts` | Tabela: `whatsapp_channels` (`is_voice_allocated`). Serviço: `woocrm-wacalls:8080`. Migration: `061` | **[PARCIAL]** | Rota de sessão, status do daemon, alocação de linha caller ID e sinalização WebSocket implementados. | O softphone no browser (`wacalls-client.ts`) usa simulação temporizada; falta áudio WebRTC ponto a ponto real. |
| **WhatsApp Business Calling Oficial** | *Não localizado* | Sem credenciais de SIP / WebRTC da Meta | **[AUSENTE]** | Não utiliza a nova API de Calling da Meta Cloud API lançada recentemente. | Perda de oportunidade de receber chamadas de voz diretamente dentro do chat oficial do WhatsApp. |
| **Telefonia VoIP / PSTN Externa** | *Não localizado* | Sem credenciais Twilio / Telnyx / SIP | **[AUSENTE]** | Não há código para discagem em linhas telefônicas convencionais (fixo/móvel). | Não atende clientes que necessitam de discador comercial tradicional para ligações normais. |
| **Instagram Direct** | `src/lib/segments/catalog.ts` (apenas tag) | Sem endpoints ou webhooks | **[AUSENTE]** | Apenas citado como rótulo de origem de lead no seed de imobiliárias; nenhum código de integração presente. | Clientes com forte presença de vendas no Instagram precisam alternar entre plataformas. |
| **Facebook Messenger** | *Não localizado* | Sem endpoints | **[AUSENTE]** | Ausência total no frontend e backend. | Limitação no atendimento omnichannel. |
| **Telegram** | *Não localizado* | Sem endpoints | **[AUSENTE]** | Ausência total de bots ou webhooks do Telegram. | Inexistência de redundância caso o WhatsApp enfrente instabilidades globais. |
| **E-mail (Atendimento)** | *Não localizado* | Sem clientes IMAP / SMTP | **[AUSENTE]** | O único uso de e-mail é transacional para login/recuperação de senha via Supabase Auth GoTrue. | Não opera como central de tickets de suporte por e-mail. |
| **Chat ao Vivo (Web Widget)** | *Não localizado* | Sem script embutível | **[AUSENTE]** | Não existe widget JavaScript para inserção em sites institucionais ou landing pages. | Dependência de links "Clique para o WhatsApp" para capturar visitantes do site. |
| **SMS** | *Não localizado* | Sem provedor SMS | **[AUSENTE]** | Ausente de ponta a ponta. | Impossibilidade de notificações de emergência via SMS. |

---

## ÁREA C: CRM E OPERAÇÃO COMERCIAL

| Funcionalidade | Arquivos & Componentes | Endpoints, Tabelas & Migrations | Status | Evidência Técnica | Riscos & Limitações Identificadas |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Kanban de Oportunidades (Deals)** | `src/app/(dashboard)/pipelines/page.tsx`, `src/components/pipelines/pipeline-board.tsx` | Tabelas: `pipelines`, `pipeline_stages`, `deals`. Migrations: `001`, `002` | **[CONCLUÍDO]** | Interface visual completa com arrastar e soltar (`@dnd-kit`), cálculo de valor total por etapa e filtros. | Em bases com milhares de negócios abertos, a renderização direta pode degradar a performance. |
| **Histórico de Estágios (Deal Events)** | `src/lib/deals/deal-events.ts` | Tabela: `deal_events`. Migration: `047` | **[CONCLUÍDO]** | Toda troca de coluna no Kanban registra automaticamente evento com timestamps, valor e autor da mudança. | Relatórios analíticos avançados de tempo médio por etapa (SLA de vendas) ainda não possuem tela dedicada. |
| **Gestão de Tarefas Comerciais** | `src/app/(dashboard)/tasks/page.tsx`, `src/lib/tasks/tasks.ts` | Tabela: `tasks`. Migration: `047` | **[CONCLUÍDO]** | Criação de tarefas com data de vencimento, três níveis de prioridade (baixa, normal, alta) e status concluído. | Falta vínculo bidirecional visual direto no card do Kanban e alerta de tarefas atrasadas no inbox. |
| **Ingestão Pública de Leads v1** | `src/app/api/v1/leads/route.ts`, `src/lib/api/v1/leads.ts` | Tabela: `contacts`, `deals`. Autenticação: `api_keys` | **[CONCLUÍDO]** | Rota autenticada por Bearer Token que normaliza telefone E.164, cria/atualiza contato, aplica tags e cria deal na etapa 1. | Deduplica apenas por telefone; leads sem telefone ou com telefone formatado incorretamente são rejeitados. |
| **Automação de Funis (WooFunnel Typebot)** | `docker-compose.portainer.yml` (`woofunnel-builder` e `woofunnel-viewer`) | Serviços Portainer dedicados nas portas 3000 | **[CONCLUÍDO]** | Stacks white-label completas do Typebot embutidas no ecossistema sob `builder.woocrm` e `bot.woocrm`. | Integração de eventos via Webhook exige configuração manual da URL no construtor do funil. |
| **Distribuição de Leads (Round-Robin)** | *Não localizado* | Sem algoritmo de rodízio | **[AUSENTE]** | Novos leads caem desatribuídos; não há balanceamento automático de carga entre corretores/vendedores. | Vendedores mais ágeis "pescam" os melhores leads manualmente na tela, gerando conflito operacional. |
| **Módulos Verticais (Imobiliárias / Saúde)** | `src/lib/segments/catalog.ts`, `src/lib/segments/seeding.ts` | Tabela: `accounts.segment`. Migration: `047` | **[CONCLUÍDO]** | Seed automático de 8 etapas do funil imobiliário, tags e campos personalizados durante o onboarding. | Regras específicas do nicho (como integração com portais Zap/VivaReal) precisam de conectores externos. |

---

## ÁREA D: INTELIGÊNCIA ARTIFICIAL (MOTOR HERMES)

| Funcionalidade | Arquivos & Componentes | Endpoints, Tabelas & Migrations | Status | Evidência Técnica | Riscos & Limitações Identificadas |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Respostas Automáticas (Auto-Reply)** | `src/lib/ai/auto-reply.ts`, `src/app/api/ai/autoreply/` | Tabela: `ai_configs`. Migrations: `029`, `031`, `033` | **[CONCLUÍDO]** | Resposta automática via webhook com checagem de concorrência, limite por thread e desligamento ao atribuir humano. | O prompt padrão precisa ser calibrado por tenant para evitar respostas excessivamente prolixas. |
| **Base de Conhecimento RAG Híbrida** | `src/lib/ai/knowledge.ts`, `src/lib/ai/chunk.ts` | Tabelas: `ai_knowledge_documents`, `ai_knowledge_chunks` (pgvector). Migrations: `030`, `032` | **[CONCLUÍDO]** | Chunking de texto, indexação vetorial (cosine distance) com fallback transparente para PostgreSQL FTS. | Custo de embeddings caso o cliente faça upload de manuais massivos sem rate limit de ingestão. |
| **Qualificação Automática de Leads** | `src/lib/ai/qualification.ts` | Prompt builder e parser JSON estrito | **[CONCLUÍDO]** | Extrai intenção (`buy`/`rent`/`sell`), urgência, faixa de preço e sugere próxima ação sem alucinação de dados. | Falta gatilho automático pós-conversa que atualize os campos customizados do contato no CRM diretamente. |
| **Provedores de LLM Flexíveis** | `src/lib/ai/providers/` (OpenAI, Anthropic, Groq, Custom) | Colunas: `ai_configs.provider`, `ai_configs.api_key`. Migration: `046` | **[CONCLUÍDO]** | Permite que cada cliente traga sua própria chave (BYOK) para modelos Llama 3 (via Groq), Claude 3.5 ou GPT-4o. | Se a chave do cliente atingir limite de saldo, a IA falha silenciosamente e o atendimento humano assume. |
| **Transcrição de Áudio (STT)** | `src/app/api/voice/stt/route.ts`, `src/lib/voice/voicebox-client.ts` | Fallback Groq Whisper (`whisper-large-v3`) e OpenAI | **[CONCLUÍDO]** | Transcreve mensagens de voz do WhatsApp recebidas de clientes e injeta no contexto da IA. | Sem GPU local ativa, depende da internet e de chaves de nuvem para transcrever áudios. |
| **Síntese de Voz (TTS)** | `src/app/api/voice/tts/route.ts`, `src/components/voice/voice-synthesizer-modal.tsx` | Cliente Voicebox REST | **[PARCIAL]** | UI pronta com seletor de vozes masculinas/femininas e modal de envio de áudio no composer. | O daemon do Voicebox está ausente no Docker Compose; requisições retornam status 500 sem ele. |
| **Métricas e Auditoria de Consumo** | `src/lib/ai/usage.ts` | Tabela: `ai_usage_log`. Migration: `000` (linhas 4677+) | **[CONCLUÍDO]** | Log atômico de tokens de entrada, tokens de saída, modelo utilizado e tempo de resposta em milissegundos. | Não há painel gráfico de custos estimados em reais (R$) visível para o cliente final. |

---

## ÁREA E: CAMPANHAS E AUTOMAÇÕES

| Funcionalidade | Arquivos & Componentes | Endpoints, Tabelas & Migrations | Status | Evidência Técnica | Riscos & Limitações Identificadas |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Disparos em Massa (Broadcasts)** | `src/app/(dashboard)/broadcasts/page.tsx`, `src/lib/whatsapp/broadcast-core.ts` | Tabelas: `broadcasts`, `broadcast_recipients`. Migrations: `003`, `005`, `037`, `038`, `041` | **[CONCLUÍDO]** | Segmentação por tags, disparo atômico com retomada de falhas (`broadcast-resume.ts`) e controle de cadência. | Exige templates HSM pré-aprovados para envio oficial para evitar bloqueios da Meta. |
| **Fluxos e Automações Orientadas a Eventos** | `src/app/(dashboard)/automations/page.tsx`, `src/lib/automations/` | Tabelas: `automations`, `automation_steps`, `automation_pending_executions`. Migrations: `006`, `045` | **[CONCLUÍDO]** | Gatilhos: nova mensagem, palavra-chave, tag adicionada. Ações: enviar mensagem, aplicar tag, esperar resposta (`045`). | Ações de espera longa dependem da execução regular do contêiner `woocrm-cron` a cada minuto. |
| **Integração Nativa n8n** | `src/components/settings/n8n-tab.tsx`, `src/lib/n8n/` | Tabelas: `n8n_connections`, `n8n_workflows`, `n8n_executions`. Migrations: `056`, `057` | **[CONCLUÍDO]** | Conexão autenticada ao n8n do cliente com busca de workflows ativos e disparo atômico de webhooks nos eventos do CRM. | Falha de rede no n8n externo do cliente registra log de erro mas não reexecuta indefinidamente. |

---

## ÁREA F: ADMINISTRAÇÃO, SAAS & GOVERNANÇA

| Funcionalidade | Arquivos & Componentes | Endpoints, Tabelas & Migrations | Status | Evidência Técnica | Riscos & Limitações Identificadas |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Isolamento de Stacks e Domínios (Domain Lock)** | `src/lib/licensing/stack-license.ts`, `src/lib/licensing/boot-gate.ts`, `src/instrumentation.ts` | Tabelas: `stack_licenses`, `license_denials`, `stacks`. Migrations: `050`, `051` | **[CONCLUÍDO]** | Licença criptográfica Ed25519 amarrada ao domínio autorizado. Se `SITE_URL` divergir, o contêiner aborta o boot. | Perda da chave privada pelo administrador impede a reemissão de licenças válidas. |
| **Customização de Marca White-Label** | `src/components/brand/brand-provider.tsx`, `src/components/reseller/branding-panel.tsx` | Coluna: `resellers.branding`. Migration: `060` | **[CONCLUÍDO]** | Injeção dinâmica de CSS variables no root do documento (`--primary`, `--ring`, `--primary-foreground`) e logotipo customizado. | Se o revendedor definir cor hex sem contraste suficiente, a legibilidade da UI pode ser afetada. |
| **Infraestrutura Isolada (Supabase + MinIO)** | `src/lib/resellers/data-source.ts`, `src/app/api/reseller/infra/test/route.ts` | Tabela: `reseller_data_sources`. Migration: `052` | **[CONCLUÍDO]** | Criptografia AES-256-GCM para chaves de instâncias Supabase e MinIO próprias de revendedores. Teste de conexão ativo. | A manutenção de múltiplos bancos de dados exige estratégia coordenada de aplicação de migrações. |
| **Gateway de Cobrança / Billing** | `src/lib/saas/gateway.ts` | Tabelas: `plans`, `plan_limits`, `subscriptions`. Migration: `048` | **[UI ONLY]** | Interface declarada com métodos `createCheckoutSession` e validação de webhook; opera apenas em modo `'sandbox'`. | Não processa cartões de crédito reais ou boletos/PIX sem implementação dos adapters de Stripe e Asaas. |
