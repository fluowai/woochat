# COMPARATIVO FUNCIONAL — CADENCEFLOW VS. SISTEMA WOOTECH

**Objetivo:** Mapear rigorosamente todas as capacidades da plataforma de referência (`cadenceflow.pro`) em comparação com o código-fonte atual do ecossistema **WooTech (WooChat / Woodesk)**, identificando diferenciais competitivos existentes, lacunas técnicas e prioridades de evolução.

---

## 1. MATRIZ DE COMPARATIVO FUNCIONAL DETALHADA

| Módulo | Referência CadenceFlow (Público) | Nosso Sistema WooTech (Auditado) | Evidência no Nosso Código | Lacuna Identificada | Prioridade |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Geração de Leads: Google Maps** | Busca de estabelecimentos e empresas no Google Maps por nicho e região geográfica. | **Ausente** | Sem rotas ou arquivos em `src/` | Necessário criar serviço de pesquisa geográfica (Places/Search) com captura de telefone, endereço e site. | **CRÍTICA** |
| **Geração de Leads: Base de CNPJ** | Consulta à base da Receita Federal com filtros por CNAE, porte, situação cadastral, capital social e sócios (QSA). | **Ausente** | Sem tabelas corporativas em `supabase/migrations/` | Necessário integrar API pública/autorizada (BrasilAPI / Minha Receita / ReceitaWS) com cache local no PostgreSQL. | **CRÍTICA** |
| **Geração de Leads: Importação de Listas** | Importação de contatos e listas via arquivos CSV e planilhas XLSX. | **Parcial** | `src/components/contacts/import-modal.tsx`, `parse-contact-csv.ts` | Importação em CSV funciona com deduplicação por telefone e tags; falta suporte nativo a arquivos binários `.xlsx` do Excel. | **ALTA** |
| **Qualificação IA: Definição de ICP** | Mecanismo configurável de Ideal Customer Profile por segmentos, porte, localização e critérios de exclusão. | **Ausente** | Hardcoded imobiliárias em `src/lib/ai/qualification.ts` | Criar entidade dinâmica no banco para o cliente cadastrar seus critérios de ICP positivos, negativos e filtros de corte. | **CRÍTICA** |
| **Qualificação IA: Scoring e Classificação** | Avaliação automatizada com score de 0 a 100, classificação A/B/C e justificativa do motivo antes do contato. | **Ausente** | Sem tabela ou motor de scoring 0-100 | Implementar algoritmo híbrido (regras determinísticas + análise semântica da IA) gerando pontuação e resumo explicativo. | **CRÍTICA** |
| **Qualificação IA: Análise de Sites** | IA lê o website da empresa para confirmar atividade e validar adequação ao ICP. | **Ausente** | Sem scraper ou crawler em `src/lib/` | Criar scraper leve com parser de metadados e conteúdo da página institucional para alimentar o prompt do avaliador. | **ALTA** |
| **Cadências: Sequenciador Multietapas** | Criação de cadências com intervalos temporais entre toques, personalização por etapa e janelas de horário. | **Ausente** | Existem `flows` e `automations`, mas sem sequenciador de cadência | Criar motor de cadências comerciais estruturadas com passos em dias/horas úteis e limites diários de disparos. | **CRÍTICA** |
| **Cadências: Parada Automática (Stop on Reply)** | Interrupção imediata da sequência de disparos assim que o prospect responde ou agenda reunião. | **Ausente** | Não há vínculo entre `messages` recebidas e cancelamento de cadências | Criar trigger no banco e middleware que marca o enrollment como `responded` e cancela passos futuros. | **CRÍTICA** |
| **Canais: WhatsApp Não-Oficial** | Suporte a WhatsApp Web / instâncias com controle de aquecimento e limites. | **Superior (Whatsmeow)** | `services/woomeow/*`, `069_whatsmeow_provider.sql` | Nosso sistema usa Whatsmeow em Golang nativo com Postgres e MinIO; superior à maioria das soluções do mercado. | **MANTIDA** |
| **Canais: WhatsApp Oficial (Meta WABA)** | Envio de mensagens oficiais via API da Meta para alta escala e prevenção de bloqueio. | **Presente** | `src/lib/whatsapp/meta-api.ts`, `/api/whatsapp/templates` | Totalmente suportado com templates HSM aprovados e botões interativos. | **MANTIDA** |
| **Canais: E-mail de Prospecção** | Envio de e-mails comerciais personalizados conectados às contas dos vendedores. | **Ausente** | Apenas Resend para transacionais (`src/lib/email/resend.ts`) | Desenvolver suporte a contas SMTP/IMAP do vendedor configuráveis no frontend por cada empresa. | **ALTA** |
| **Canais: LinkedIn & Tarefas Manuais** | Lembretes de toques manuais no LinkedIn (conectar, interagir com post, mensagem inMail) e tarefas de ligação. | **Parcial** | Tabela `tasks` (`047_woodesk_channels_tasks_segments.sql`) | Falta integrar as tarefas diretamente como etapas do motor de cadências e avisos no dashboard do vendedor. | **MÉDIA** |
| **Agente SDR: Pré-vendas Autônomo** | IA atende e conduz a conversa, responde objeções, qualifica BANT e agenda reunião. | **Parcial** | `src/lib/ai/auto-reply.ts`, `src/lib/ai/knowledge.ts` (RAG pgvector) | Temos RAG avançado de documentos, mas o agente age passivamente; precisa conduzir ativamente para o fechamento/agenda. | **ALTA** |
| **Agendamento de Reuniões** | Integração direta com calendário para envio de horários livres e confirmação de demo. | **Ausente** | Sem rotas de calendário em `src/app/api/` | Integrar com links de agenda (Cal.com / Google Calendar) com inserção de link na mensagem do SDR. | **ALTA** |
| **CRM Comercial** | Funil de vendas Kanban, etapas, valor de oportunidade, histórico de atividades e responsável. | **Superior** | `src/app/(dashboard)/pipelines/page.tsx`, `deal_events` | Kanban visual completo, analytics, histórico imutável de transição e rodízio Round-Robin de vendedores. | **MANTIDA** |
| **SaaS & White-Label** | Revenda, isolamento multitenant, customização de marca e cobrança. | **Muito Superior** | `/platform`, `/reseller`, `stack_licenses` Ed25519, `reseller_branding` | Nosso sistema já possui arquitetura de 4 níveis (Mega Admin, Super Admin, Admin, Operador) com licenciamento criptográfico. | **MANTIDA** |

---

## 2. MATRIZ DE SITUAÇÃO OPERACIONAL E DESENVOLVIMENTO

### 2.1 Funcionalidades Prontas e Operacionais (Não Tocar)
1. **Caixa de Entrada Compartilhada (Inbox)** com suporte a áudio PTT nativo, mensagens de texto, mídias e notas internas.
2. **Motor WhatsApp Whatsmeow (Golang)** de alta performance com persistência em PostgreSQL e MinIO S3.
3. **Motor WhatsApp Meta Cloud API Oficial** com suporte a templates HSM dinâmicos e webhook autenticado.
4. **CRM com Kanban Drag-and-Drop (`@dnd-kit`)**, histórico de transições de estágios (`deal_events`) e analítico financeiro.
5. **Roteamento de Leads por Round-Robin** com medição de SLA de primeira resposta (`062_round_robin_sla.sql`).
6. **Base de Conhecimento RAG com `pgvector`** e busca textual full-text search para suporte de IA.
7. **Motor Visual de Fluxos (`@xyflow/react`)** para funis de atendimento receptivo.
8. **Arquitetura Multi-Tenant de 4 Níveis** com painel Mega Admin, painel de Revendedores White-Label e assinaturas digitais de licenças Ed25519.
9. **API Pública v1** para ingestão de leads (`/api/v1/leads`), mensagens, contatos e webhooks.

### 2.2 Funcionalidades que Precisam de Correção / Ajuste
1. **Cadastro de Credenciais pelo Frontend (Mandatório pelo Usuário):** Migrar chaves de serviços externos de arquivos de servidor (`.env`) para tela de configurações na interface (`/settings/integrations`) com encriptação AES-256 no Postgres.
2. **Importação de Contatos:** Expandir o modal existente (`src/components/contacts/import-modal.tsx`) para aceitar arquivos Excel `.xlsx` além do `.csv`.
3. **Voz WhatsApp (WooCalls):** Conectar os pacotes WebRTC de ponta a ponta no cliente do navegador ou parametrizar discagem via gateway SIP externo.

### 2.3 Funcionalidades Parciais a Completar
1. **Agente SDR com IA:** Evoluir o `auto-reply` passivo para um agente ativo que aplica critérios BANT, quebra objeções e convida o lead para reunião.
2. **Tarefas de Vendas (`tasks`):** Conectar a entidade de tarefas com as etapas manuais do motor de cadências (ex: "Enviar mensagem no LinkedIn", "Fazer ligação de follow-up").

### 2.4 Funcionalidades Novas a Desenvolver (Gaps do CadenceFlow)
1. **Módulo de Pesquisa B2B:** Buscas no Google Maps e Google Search com extração de contatos comerciais.
2. **Consulta e Enriquecimento de CNPJ:** Integração com bases oficiais/autorizadas trazendo CNAE, porte, situação, capital e quadro societário (QSA).
3. **Motor de ICP e Lead Scoring (0-100):** Avaliação de leads contra perfil ideal com classificação A/B/C e justificativa por IA.
4. **Motor de Cadências Multicanal:** Sequências automatizadas temporizadas com suporte a Stop on Reply, janelas de horário comercial e limites diários de envio.
5. **Canal de E-mail Outbound (SMTP/IMAP):** Envio de e-mails em cadências frias e recebimento de respostas no Inbox.
6. **Agendamento de Reuniões:** Envio de links de agendamento automático e sincronização com Google Calendar / Cal.com.

### 2.5 Integrações Externas Necessárias (Cadastráveis via Frontend)
- **Google Places / Maps API:** Para busca geográfica de empresas locais e captura de websites/telefones.
- **Provedor de Consulta CNPJ (BrasilAPI / Minha Receita / ReceitaWS / CNPJ.ws):** Para extração de dados fiscais e societários.
- **Provedor de LLM (OpenAI, Anthropic, Gemini, Groq ou Ollama local):** Para scoring de ICP, resumo de empresas e agente SDR.
- **Servidor SMTP/IMAP do Cliente:** Para disparo de e-mails de prospecção usando a caixa de correio da própria empresa do usuário.
- **Cal.com / Google Calendar:** Para sincronização de reuniões comerciais agendadas.

### 2.6 Funcionalidades Não Recomendadas (Risco Técnico ou Anti-Políticas)
- ❌ **Web scraping agressivo de dados pessoais protegidos:** Violação da LGPD e dos termos de serviço da Meta/Google. Deve-se capturar apenas dados públicos comerciais disponibilizados pela própria pessoa jurídica.
- ❌ **Automações não-oficiais invasivas no LinkedIn (Headless Puppeteer para mensagens privadas em massa):** Alto risco de suspensão imediata da conta do cliente pelo LinkedIn. Abordagens no LinkedIn devem ser modeladas como **Tarefas Manuais** no fluxo de cadência com link direto para o perfil do decisor.
- ❌ **Disparos em massa indiscriminados no WhatsApp sem aquecimento:** Bloqueio de chips. O motor deve aplicar janelas rígidas, intervalos aleatórios (`jitter`), limites diários configuráveis por canal e priorização do canal oficial Meta para alto volume.

