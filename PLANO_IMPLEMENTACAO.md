# PLANO DE IMPLEMENTAÇÃO E EVOLUÇÃO — SISTEMA WOOTECH

**Metodologia:** Implementação Faseada em 9 Etapas Incrementais com Testes Automatizados e Validação Contínua.

---

## FASE 1 — AUDITORIA E ESTABILIZAÇÃO DA ARQUITETURA
- **Objetivo:** Auditar todo o código, estabilizar o ambiente localhost/dev, resolver pequenas inconsistências de interface e criar a infraestrutura de credenciais por tenant no frontend.
- **Dependências:** Nenhuma.
- **Arquivos Modificados:**
  - `src/components/brand/wootech-logo.tsx` (estabilizado)
  - `src/app/(auth)/login/page.tsx` (estabilizado)
  - `src/components/contacts/import-modal.tsx`
- **Novos Componentes:**
  - `src/components/settings/integrations-tab.tsx`
  - `src/components/settings/integration-card.tsx`
- **Novas Tabelas:**
  - `public.tenant_integrations` (provedor, credencial encriptada AES-256, status ativo)
- **Novos Endpoints:**
  - `GET /api/account/integrations`
  - `POST /api/account/integrations`
  - `POST /api/account/integrations/test`
- **Migrações:**
  - `071_tenant_integrations.sql`
- **Testes:**
  - `src/lib/integrations/tenant-integrations.test.ts`
- **Critérios de Aceite:**
  - Admin consegue cadastrar e testar credenciais individuais diretamente pela interface sem tocar em arquivos `.env`.
- **Estimativa de Esforço:** 18 horas
- **Riscos:** Vazamento de chave em logs; mitigado por mascaramento obrigatório de strings sensíveis.

---

## FASE 2 — GERAÇÃO, IMPORTAÇÃO E ENRIQUECIMENTO DE LEADS
- **Objetivo:** Permitir busca de empresas via Google Maps, consulta aprofundada de CNPJ e importação de planilhas Excel `.xlsx`.
- **Dependências:** Fase 1 (Chaves cadastradas no frontend).
- **Arquivos Modificados:**
  - `src/components/contacts/import-modal.tsx`
  - `src/app/(dashboard)/contacts/page.tsx`
- **Novos Componentes:**
  - `src/components/prospecting/maps-search-form.tsx`
  - `src/components/prospecting/lead-results-table.tsx`
  - `src/components/prospecting/company-drawer.tsx`
- **Novas Tabelas:**
  - `public.companies`
  - `public.company_officers` (sócios e administradores)
  - `public.prospecting_leads`
- **Novos Endpoints:**
  - `POST /api/prospecting/search/maps`
  - `GET /api/prospecting/cnpj/[cnpj]`
  - `POST /api/prospecting/import`
- **Migrações:**
  - `072_companies_and_prospecting.sql`
- **Testes:**
  - `src/lib/prospecting/cnpj-service.test.ts`
  - `src/lib/prospecting/google-maps.test.ts`
- **Critérios de Aceite:**
  - Busca de empresas exibe no mínimo 20 resultados reais com telefone e site, com opção de enriquecer CNPJ e importar para o CRM em 1 clique.
- **Estimativa de Esforço:** 38 horas
- **Riscos:** Bloqueio de IP por excesso de consultas CNPJ; mitigado por cache relacional no PostgreSQL de 30 dias.

---

## FASE 3 — ICP, PERSONA E QUALIFICAÇÃO POR IA
- **Objetivo:** Criar o mecanismo configurável de Perfil de Cliente Ideal (ICP) e o motor de scoring 0-100 com justificativa explicativa por IA.
- **Dependências:** Fase 1 e 2.
- **Arquivos Modificados:**
  - `src/lib/ai/qualification.ts`
  - `src/app/(dashboard)/contacts/[id]/page.tsx`
- **Novos Componentes:**
  - `src/components/icp/icp-builder.tsx`
  - `src/components/icp/score-badge.tsx`
  - `src/components/icp/qualification-modal.tsx`
- **Novas Tabelas:**
  - `public.icp_definitions`
  - `public.lead_qualifications`
- **Novos Endpoints:**
  - `GET /api/icp/definitions`
  - `POST /api/icp/definitions`
  - `POST /api/icp/evaluate`
- **Migrações:**
  - `073_icp_definitions_and_scoring.sql`
- **Testes:**
  - `src/lib/icp/scoring-engine.test.ts`
- **Critérios de Aceite:**
  - Lead avaliado recebe pontuação determinística (dados fiscais) + pontuação semântica (site), classificação A/B/C e justificativa legível.
- **Estimativa de Esforço:** 30 horas
- **Riscos:** Custo excessivo de tokens LLM em requalificação em lote; mitigado por scraping prévio e envio de resumo enxuto ao modelo.

---

## FASE 4 — MOTOR DE CADÊNCIAS E COMUNICAÇÃO MULTICANAL
- **Objetivo:** Desenvolver o sequenciador de cadências comerciais multietapas com suporte a E-mail (SMTP/IMAP), WhatsApp (Whatsmeow/Meta) e parada automática ao responder.
- **Dependências:** Fase 1 e 3.
- **Arquivos Modificados:**
  - `src/app/api/whatsapp/webhooks/whatsmeow/route.ts` (escuta de Stop on Reply)
  - `src/app/api/whatsapp/webhook/route.ts` (escuta Meta Cloud API)
- **Novos Componentes:**
  - `src/components/cadences/cadence-builder.tsx`
  - `src/components/cadences/step-card.tsx`
  - `src/components/cadences/cadence-metrics.tsx`
- **Novas Tabelas:**
  - `public.cadences`
  - `public.cadence_steps`
  - `public.cadence_enrollments`
  - `public.cadence_logs`
  - `public.email_accounts`
- **Novos Endpoints:**
  - `GET /api/cadences`
  - `POST /api/cadences`
  - `POST /api/cadences/[id]/enroll`
  - `GET /api/cadences/cron`
- **Migrações:**
  - `074_cadences_and_sequences.sql`
  - `075_email_accounts_and_outbound.sql`
- **Testes:**
  - `src/lib/cadences/engine.test.ts`
  - `src/lib/cadences/stop-on-reply.test.ts`
- **Critérios de Aceite:**
  - Contatos percorrem a sequência no tempo correto; ao enviarem mensagem no WhatsApp ou responderem o e-mail, a cadência é interrompida no mesmo segundo.
- **Estimativa de Esforço:** 54 horas
- **Riscos:** Classificação de e-mail como SPAM; mitigado por cabeçalhos RFC adequados, link de opt-out e aquecimento gradual.

---

## FASE 5 — INBOX UNIFICADO E CRM
- **Objetivo:** Consolidar E-mail e WhatsApp na mesma interface de Inbox, associar empresas completas aos cards do Kanban e sincronizar atividades.
- **Dependências:** Fase 4.
- **Arquivos Modificados:**
  - `src/components/inbox/conversation-list.tsx`
  - `src/components/inbox/contact-sidebar.tsx`
  - `src/components/pipelines/pipeline-board.tsx`
  - `src/components/pipelines/deal-form.tsx`
- **Novos Componentes:**
  - `src/components/inbox/channel-filter-tabs.tsx`
  - `src/components/pipelines/company-info-card.tsx`
- **Novas Tabelas:**
  - Atualização na tabela `deals` adicionando `company_id` e `score`
- **Novos Endpoints:**
  - `/api/inbox/threads`
- **Migrações:**
  - `076_deals_company_extension.sql`
- **Testes:**
  - `src/lib/inbox/unified-threads.test.ts`
- **Critérios de Aceite:**
  - Atendente pode alternar entre histórico de WhatsApp e E-mail do mesmo contato na mesma tela, com histórico de transição no Kanban.
- **Estimativa de Esforço:** 24 horas
- **Riscos:** Lentidão de renderização da lista com múltiplos canais; mitigado por paginação com cursor.

---

## FASE 6 — AGENTES SDR E AGENDAMENTO DE REUNIÕES
- **Objetivo:** Configurar o agente de IA para atuação proativa como SDR BANT, quebrando objeções e compartilhando links de agendamento de reuniões sincronizados ao CRM.
- **Dependências:** Fase 3 e 5.
- **Arquivos Modificados:**
  - `src/lib/ai/auto-reply.ts`
  - `src/components/agents/ai-config.tsx`
- **Novos Componentes:**
  - `src/components/agents/sdr-persona-selector.tsx`
  - `src/components/calendar/calendar-config.tsx`
- **Novas Tabelas:**
  - `public.meetings`
- **Novos Endpoints:**
  - `/api/calendar/book`
  - `/api/calendar/meetings`
- **Migrações:**
  - `077_calendar_meetings.sql`
- **Testes:**
  - `src/lib/ai/sdr-agent.test.ts`
- **Critérios de Aceite:**
  - O SDR reconhece interesse, sugere a reunião, envia o link do vendedor correto e, após o agendamento, move o deal no Kanban para "Reunião Agendada".
- **Estimativa de Esforço:** 32 horas
- **Riscos:** IA agendar compromisso com dados incorretos; mitigado por confirmação de duplo passo com o usuário.

---

## FASE 7 — AUTOMAÇÕES E WORKFLOWS
- **Objetivo:** Conectar o ciclo completo em um motor integrado: Buscar Empresas -> Enriquecer CNPJ -> Aplicar ICP -> Qualificar com IA -> Inscrever na Cadência -> Parar na Resposta -> Chamar SDR -> Criar Oportunidade.
- **Dependências:** Fases 2, 3, 4 e 6.
- **Arquivos Modificados:**
  - `src/lib/automations/engine.ts`
  - `src/lib/flows/engine.ts`
- **Novos Componentes:**
  - Nós de automação: `EnrollCadenceNode`, `EvaluateICPNode`, `CreateDealNode`.
- **Novas Tabelas:**
  - Sem novas tabelas; extensão de tipos de nós em `flows`.
- **Novos Endpoints:**
  - `/api/automations/workflow-runs`
- **Testes:**
  - `src/lib/automations/prospecting-workflow.test.ts`
- **Critérios de Aceite:**
  - Fluxo end-to-end executa sem intervenção manual do início da prospecção até o surgimento do negócio no Kanban.
- **Estimativa de Esforço:** 28 horas
- **Riscos:** Loops infinitos de automação; mitigado por trava de profundidade máxima (`max_recursion_depth = 10`).

---

## FASE 8 — DASHBOARD, RELATÓRIOS E INDICADORES
- **Objetivo:** Fornecer painéis gerenciais em tempo real com métricas precisas de prospecção e conversão.
- **Dependências:** Todas as fases anteriores.
- **Arquivos Modificados:**
  - `src/app/(dashboard)/dashboard/page.tsx`
  - `src/components/dashboard/*`
- **Novos Componentes:**
  - `src/components/dashboard/prospecting-funnel-card.tsx`
  - `src/components/dashboard/cadence-performance-chart.tsx`
  - `src/components/dashboard/sdr-conversion-stats.tsx`
- **Novas Tabelas:**
  - View materializada / queries analíticas agregadas.
- **Testes:**
  - `src/lib/dashboard/analytics.test.ts`
- **Critérios de Aceite:**
  - Exibição de: Empresas pesquisadas, Leads qualificados, Mensagens enviadas, Taxa de resposta, Reuniões agendadas, Deals ganhos e Receita gerada.
- **Estimativa de Esforço:** 20 horas
- **Riscos:** Queries analíticas lentas em grandes volumes; mitigado por índices compostos nas tabelas de logs.

---

## FASE 9 — MULTI-TENANT, WHITE LABEL, BILLING E ESCALABILIDADE
- **Objetivo:** Garantir que o novo módulo de prospecção respeite as cotas de plano do cliente, o faturamento por créditos de IA/pesquisa e o isolamento completo de White-Label.
- **Dependências:** Fases 1 a 8.
- **Arquivos Modificados:**
  - `src/app/(dashboard)/platform/plans/page.tsx`
  - `src/lib/saas/platform-access.ts`
  - `src/hooks/use-auth.tsx`
- **Novos Componentes:**
  - `src/components/platform/plan-limits-form.tsx`
  - `src/components/reseller/whitelabel-prospecting-toggle.tsx`
- **Novas Tabelas:**
  - `plan_limits` (campos adicionais: `max_prospecting_searches_month`, `max_cadence_leads_month`).
- **Migrações:**
  - `078_prospecting_plan_limits.sql`
- **Testes:**
  - `src/lib/saas/limits.test.ts`
- **Critérios de Aceite:**
  - Se a empresa atinge o limite contratado de pesquisas ou cadências ativas, o sistema alerta amigavelmente e bloqueia novos disparos até o upgrade de plano.
- **Estimativa de Esforço:** 22 horas
- **Riscos:** Sobrecarga do banco multi-tenant; mitigado por RLS indexado e connection pooling via PgBouncer.

