# 07 - BACKLOG PRIORIZADO E CRITÉRIOS DE ACEITE (WOOTECH CRM)

## Fase 0 — Auditoria, Linha de Base e Decisões Arquiteturais (ATUAL)
- [x] Criação da branch dedicada `feat/wootech-crm-evolution` a partir do baseline do WACRM v0.8.0.
- [x] Elaboração do conjunto documental `docs/00` a `docs/09`.
- [x] Mapeamento completo das 51 telas e análise de viabilidade dos repositórios de referência.
- [x] Estabelecimento de ADRs, matriz de riscos e estratégia de migração reversível.

---

## Fase 1 — Fundação Visual Wootech e Multi-Tenancy Hierárquico
- **Objetivo:** Estabelecer a identidade visual corporativa do Wootech CRM e suportar os 5 papéis com isolamento total.
- **Tarefas:**
  1. Configurar tokens de design system em `src/app/globals.css`:
     - Primária: `#1748C8`
     - Texto: `#101828`
     - Fundo: `#F6F8FC`
     - Cartões: `#FFFFFF`
     - Sucesso: `#12B76A`
     - Tipografia: Inter
  2. Implementar migração SQL `060_wootech_roles_and_resellers.sql`:
     - Tabela `resellers` (id, name, domain, branding, limits, created_at).
     - Atualização do enum de roles para suportar `mega_admin`, `reseller_admin`, `company_admin`, `supervisor`, `agent`.
     - Atualização da tabela `accounts` com `reseller_id` e quotas.
  3. Atualizar guardas de autorização TypeScript em `src/lib/auth/roles.ts` e `src/components/auth/require-role.tsx`.
  4. Atualizar a Sidebar e Navegação para filtrar dinamicamente os menus de acordo com o papel do usuário.
- **Critérios de Aceite:**
  - Telas carregam com as cores oficiais Wootech CRM.
  - Usuários de teste com cada um dos 5 papéis visualizam apenas os módulos autorizados.
  - Nenhuma regressão nas telas existentes do WACRM.

---

## Fase 2 — Módulo Admin da Empresa, Atendente, Inbox e CRM
- **Objetivo:** Refinar os fluxos essenciais de atendimento, vendas e gestão da empresa.
- **Tarefas:**
  1. Adaptar `/dashboard` para **AD-01** (adicionar metas e KPIs de SLA).
  2. Adaptar `/inbox` para **AD-02 / AT-02** (aba de tickets vinculados, transferência entre atendentes com histórico preservado).
  3. Adaptar `/contacts` e `/pipelines` para **AD-03 / AT-04 / AT-05** (visão 360º de contatos, histórico unificado).
  4. Implementar telas **AD-08** (Departamentos e Filas de atendimento) e **AD-14** (Configurações da Empresa e LGPD).
  5. Implementar **AT-01** (Minha Central de Atendimento do operador).
- **Critérios de Aceite:**
  - Fluxo completo Lead -> Conversa -> Negócio -> Tarefa executável e auditada.
  - Atendentes só acessam contatos/conversas sob sua alçada ou fila autorizada.

---

## Fase 3 — Módulo Supervisor, Filas e Monitoria Operacional
- **Objetivo:** Controle operacional ao vivo da equipe de atendimento e cumprimento de SLA.
- **Tarefas:**
  1. Implementar **SU-01** (Dashboard em Tempo Real do supervisor).
  2. Implementar **SU-02** (Monitor de Filas e SLA com alertas visuais).
  3. Implementar **SU-03** (Gestão e Redistribuição de Atendimentos).
  4. Implementar **SU-05** (Status de Presença, Pausas e Escalas da Equipe).
  5. Implementar **SU-07** (Painel de Avaliação de Qualidade e Amostragem).
  6. Implementar **SU-08** e **AD-12** (Relatórios Analíticos consolidados).
- **Critérios de Aceite:**
  - Supervisor consegue visualizar operadores online/pausados em tempo real.
  - Supervisor consegue assumir ou redistribuir conversa com 1 clique e notificação ao operador.

---

## Fase 4 — Mensageria Expandida & Coexistência de Conectores
- **Objetivo:** Unificar múltiplos canais de comunicação com modelo de normalização de eventos.
- **Tarefas:**
  1. Criação do contrato tipado `MessagingAdapter` em `src/lib/messaging/types.ts`.
  2. Refatoração do conector Meta Cloud API existente para implementar a interface unificada.
  3. Especificação do conector Whatsmeow em Go como sidecar com API HTTP/WebSocket interna.
  4. Tela **AD-10** (Gestão de Canais) com suporte a instâncias ativas e status de saúde.
- **Critérios de Aceite:**
  - Mensagens recebidas por qualquer provedor caem no mesmo Inbox padronizado.
  - Zero duplicação de mensagens por webhook replay (`idempotency_key`).

---

## Fase 5 — Telefonia Corporativa, Softphone e WaCalls Experimental
- **Objetivo:** Implementar canal de voz corporativo com softphone persistente.
- **Tarefas:**
  1. Criar contrato `TelephonyProvider` e máquina de estados de chamada (`initiated`, `ringing`, `answered`, `held`, `transferring`, `ended`, `failed`).
  2. Implementar componente `SoftphoneDock` global no layout raiz.
  3. Implementar telas **AD-04** (Telefonia & Ramais) e **SU-04** (Monitor de Chamadas).
  4. Implementar adaptador WebRTC SIP para troncos corporativos.
  5. Integrar WaCalls sidecar em Go via feature flag `WHATSAPP_CALLING_ENABLED`.
- **Critérios de Aceite:**
  - Operador atende chamada no softphone e navega entre telas sem perda de áudio.
  - Gravação associada automaticamente à ficha do contato no CRM.

---

## Fase 6 — Módulo Discadora Progressiva e Campanhas
- **Objetivo:** Potencializar televendas com discagem automatizada e controle de opt-out.
- **Tarefas:**
  1. Implementar telas **AD-05** (Gestão de Campanhas) e **SU-06** (Monitor da Discadora).
  2. Implementar tela **AT-06** (Interface do Atendente na Discadora com script de vendas).
  3. Motor de discagem com respeito a listas de "Não Perturbe" (opt-out) e horários comerciais.
- **Critérios de Aceite:**
  - Discadora interrompe tentativas após desfechos de sucesso ou opt-out.
  - Botão de pausa global imediata para o supervisor.

---

## Fase 7 — Agentes de IA Avançados e Copiloto do Atendente
- **Objetivo:** Automatização inteligente de primeiro nível e assistência contextual ao operador.
- **Tarefas:**
  1. Evoluir `/agents` para **AD-06** (múltiplos modelos, versionamento, controle de custos).
  2. Implementar **AT-07** (Copiloto IA no Inbox com sugestão de resposta e resumo de conversa).
  3. Motor de Function Calling com autorização estrita e auditoria em banco.
- **Critérios de Aceite:**
  - Agente IA só executa ferramentas autorizadas para a empresa do usuário.
  - Registro de consumo de tokens por interação e circuit breaker de limite financeiro.

---

## Fase 8 — Mega Admin, Revenda White Label e Cobranças
- **Objetivo:** Gestão global SaaS, faturamento e rede de revendedores White Label.
- **Tarefas:**
  1. Implementar grupo de rotas `src/app/(mega-admin)/` com as 12 telas **MA-01 a MA-12**.
  2. Implementar grupo de rotas `src/app/(reseller)/` com as 9 telas **RV-01 a RV-09**.
  3. Motor de injeção dinâmica de CSS e domínio White Label via Next.js Middleware.
- **Critérios de Aceite:**
  - Revendedor acessa via seu domínio próprio com seu logo e cores aplicadas.
  - Mega Admin tem controle total sobre suspensão de tenants e planos.

---

## Fase 9 — Hardening, Observabilidade, Docker e Entrega
- **Objetivo:** Homologação final para produção com alta resiliência.
- **Tarefas:**
  1. Atualização do `docker-compose.yml` e arquivos para Portainer.
  2. Testes de estresse e testes de segurança automatizados contra IDOR e cross-tenant.
  3. Documentação final de operação e troubleshooting.
- **Critérios de Aceite:**
  - Testes unitários e de integração passando 100%.
  - Deploy reproduzível com um único comando `docker compose up -d`.

