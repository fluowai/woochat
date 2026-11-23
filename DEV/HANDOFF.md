# DEV/HANDOFF.md — estado atual e próximo contexto

## Estado atual

### PIX em funis — 2026-11-21

Foi criada a primeira integração real de PIX para o nó `payment`, usando AbacatePay no servidor. A cobrança guarda `flow_run_id`, `account_id`, contato, valor, link e copia-e-cola; o webhook `POST /api/payments/webhooks/abacatepay` atualiza o pagamento e avança o fluxo quando o status chega como pago. Antes de publicar, configurar as variáveis do provedor, aplicar `095_pix_payments.sql`, regenerar o bundle completo de migrações e confirmar o formato do payload recebido no ambiente contratado. A UI do builder ainda mantém o campo de link manual como fallback; o QR visual por imagem deve ser conectado depois de confirmar se o provedor entrega URL pública de QR ou apenas payload textual.

- **Correções da auditoria funcional**: aplicar a migração `088_flow_form_resume.sql` antes de publicar o app atualizado. O WooCalls passou a exigir vínculo da linha com a conta. Linhas legadas sem vínculo precisam ser pareadas novamente por um administrador. O acesso direto ao motor no Portainer requer uma rede privada ou VPN autorizada em `WACALLS_TRUSTED_CIDRS`. Se uma retomada de formulário exigir revisão, confira o histórico da execução e continue o atendimento sem repetir efeitos externos já executados.
- **Auditoria funcional de 2026-11-20**: 1.711 testes automatizados passaram. O [relatório da auditoria](AUDITORIA_FUNCIONAL_WACRM_2026-11-20.md) documenta as correções prioritárias de autorização, sessões WooCalls e retomada de formulários, além dos fluxos que precisam de homologação integrada.

- **Micro-Flows Webview para WAHA (Formulários Dinâmicos via Link Inteligente)**:
  - Implementação completa da solução mobile-first para coleta de dados estruturados em canais WAHA (QR Code / WhatsApp Web) e Meta Cloud API sem risco de banimento.
  - **Migração 087 (`087_flow_form_sessions.sql`)**: tabela `flow_form_sessions` com expiração de 24 horas, isolamento RLS multi-tenant e índices para consultas por token seguro `sec_...`. Empacotado no bundle `000_FULL_DATABASE_SETUP.sql`.
  - **Backend de Sessões (`src/lib/flows/form-sessions.ts`)**: gerenciamento seguro de sessões de formulário, injeção de branding dinâmico da empresa (`brand_settings`) e validação de schema.
  - **Engine de Fluxos (`src/lib/flows/engine.ts`)**:
    - Disparo de mensagem no WhatsApp contendo o link webview (`${SITE_URL}/f/${session.token}`).
    - Suspensão imediata da execução (`flow_runs.status = 'active'`, `current_node_key = node_key`) aguardando submissão.
    - Retomada automática com `resumeFlowRunAfterFormSubmit` ao submeter: injeta respostas em `vars`, atualiza campos do contato (`contacts`) e deal (`deals`), registra log em `flow_run_events` e avança para o próximo nó do funil.
    - Reprompt defensivo caso o cliente responda no chat antes de preencher o formulário.
  - **APIs Públicas (`src/app/api/flows/public/form/[token]`)**: endpoints `GET` (schema higienizado com branding) e `POST` (validação e acionamento do resume da automação).
  - **Webview Frontend Mobile-First (`src/app/f/[token]`)**: interface responsiva ultrarrápida com detecção de expiração/submissão prévia, máscaras dinâmicas de CPF/CNPJ e Telefone com 9º dígito, cores personalizadas da marca e tela de sucesso com retorno direto para a conversa no WhatsApp (`wa.me`).
  - **Configurador Visual no Flow Builder (`src/components/flows/forms/node-config-form.tsx`)**: editor interativo de perguntas para o nó `meta_flow` (adicionar/remover campos, definir tipos, obrigatoriedade e mapeamento direto para campos de contato).
  - **Qualidade & Gates**: 100% aprovado no `typecheck` (0 erros), `lint` (0 erros) e 132 testes unitários/integração verdes.

- **Correção da Esteira de CI e Migrations (GitHub Actions)**:
  - Resolvido o erro fatal do ESLint 9 no workflow de CI: registrado o plugin `react` (`eslint-plugin-react`) no bloco de regras customizadas de `eslint.config.mjs`, permitindo a regra `"react/no-unescaped-entities": "warn"` sem colapsar a resolução de plugins.
  - Corrigidos erros de políticas RLS nas migrações `085_google_business_locations.sql` e `086_woodesk_engine_integration.sql` com uso da função oficial `is_account_member(account_id)`.
  - Regenerado o bundle unificado de banco `supabase/000_FULL_DATABASE_SETUP.sql` contendo 82 migrações íntegras e idempotentes.
  - Todos os 4 gates de CI aprovados localmente: `npm run lint` (0 erros), `npm run typecheck` (0 erros), `npm test` (174 arquivos / 1.699 testes verdes) e `build` (150 rotas estáticas/dinâmicas geradas).

- **Radar CNPJ da Receita Federal (Zero HD, Capital Social & Decisor)**:
  - Prospecção de empresas ativas e recém-abertas diretamente na tela do WACRM sem download de base bruta de 40GB+ no HD da VPS.
  - Filtro por **Capital Social Declarado** (faixas de porte e capital de giro).
  - Identificação de **Sócio Decisor** (QSA: Sócio-Administrador, Administrador, Diretor).
  - Consulta stateless em memória com reconstituição automática do 9º dígito no WhatsApp (+55 DD 9XXXX-XXXX).
  - Envio em 1 clique direto para o **Funil de Vendas do CRM** (criação automática de `contacts` e `deals` no Pipeline/Stage selecionado).
  - 21 testes unitários e de rotas aprovados (100% verde).

- **Resolução do Timeout 504 no FreeLLM, Biblioteca de 24 Modelos & Gerador de Agentes por Nicho**:
  - Eliminado o erro 504 Gateway Timeout no Playground e no atendimento do WhatsApp.
  - Implementado failover multi-modelo automático no FreeLLM com modelos ultra-rápidos (`gemini-3.1-flash-lite` a 1.4s e `gpt-oss20b` a 1.7s).
  - Corrigido o repasse de endpoint em `retrieveKnowledge` e adicionado timeout defensivo de 4s em buscas de embeddings.
  - Nova aba **"Modelos & Nichos (24+)"** em `/agents`, com catálogo completo de 24 templates (12 para Negócios Locais e 12 para Infoprodutos & Negócios Digitais) e modal gerador com IA para qualquer nicho sob demanda.
  - Migração `084_agent_presets.sql` aplicada no banco de dados Supabase com RLS.
  - Suíte completa de testes (1.670 testes) e typecheck 100% aprovados.

- **Aba Funis (Typebot Full Compatibility & White-label)**:
  - Adicionada a taxonomia completa de blocos do Typebot sem supressão de nenhuma funcionalidade:
    - Bubbles (Texto, Mídia, Embed/Web)
    - Inputs (Texto, Número, E-mail, Telefone, Data, Botões na cor da marca, Lista, Avaliação NPS, Upload de Arquivo, Pagamento/Pix)
    - Lógica (Início, Condição Se/Senão, Definir Variável, Delay, Redirecionamento, Script JS, Transbordo Humano, Fim)
    - Integrações (Webhook HTTP, IA ChatGPT/Gemini, Criar Lead no CRM, Enviar E-mail, Google Planilhas, Aplicar Tag)
  - Identidade visual unificada com a cor primária da marca (`#FF6A00` / Wootech Orange).
  - Scripts de rebranding do container Docker do Typebot atualizados com substituição de paleta de cores.
  - Migração `081_typebot_full_features.sql` criada para integridade do banco.
  - Testes unitários do motor de fluxos e componentes passando 100% (132 testes verdes).

- **Todas as 6 Etapas do Roadmap foram codificadas, testadas e integradas:**
  - **Etapa 1 (Diagnóstico)**: Arquitetura alvo, matriz de dependências e backlog estruturado.
  - **Etapa 2 (Piloto Funcional)**: Marca Woodesk, multi-canais, tarefas, funil imobiliário de 8 etapas, templates de automação (`real_estate_lead`, `real_estate_visit_reminder`, `real_estate_feedback`), módulo de IA sem alucinação (`src/lib/ai/qualification.ts`).
  - **Etapa 3 (SaaS)**: Migração 048, limites e cotas no servidor (`src/lib/saas/limits.ts`), assinaturas (`subscriptions.ts`), Mega Admin UI (`/platform`), gateway sandbox seguro (`gateway.ts`).
  - **Etapa 4 (Revenda)**: Migração 049, parceiros revendedores (`resellers`), isolamento de empresas via RLS, Super Admin Portal (`/reseller`).
  - **Etapa 5 (White Label & Licenciamento)**: Migração 050, licenciamento criptográfico com carência offline (`src/lib/licensing/validator.ts`), resolução dinâmica de marca (`src/lib/branding/resolver.ts`), Dockerfile e compose parametrizados e stack Portainer.
  - **Etapa 6 (Integrações e Operação)**: Guias de n8n e Typebot, healthcheck operacional `/api/health`, pacote renomeado para `woodesk-comercial`.
- Gate do projeto ✅ (typecheck/tests/lint) — 100% verde.
- **Fase 2 do plano de licenciamento de stack (2026-10-16)**: libs `stack-license.ts` (Ed25519/WebCrypto), `last-seen.ts`, `license-gate.ts`, `verify-request.ts` e `saas/provisioning.ts`; rotas `platform/licenses`, `platform/licenses/revoke`, `platform/licenses/verify` e `stacks/heartbeat`; 43 testes novos. Auth das rotas de plataforma via `requirePlatformRole` (`saas/platform-access.ts`, leitura de `platform_members` como no `/platform`), escrita via `supabaseAdmin()`.
- **Próximas fases do plano**: Fase 4 — wiring do gate em `src/instrumentation.ts` (`register()`) e no proxy/middleware; Fase 6 — plug de `assertCanProvision` nas rotas de criação.

## Passos para Homologação Real e Go-Live em Produção

1. **Aplicar as migrações no Banco de Dados Supabase**:
   - As credenciais reais do projeto `tmcwacoaxkjfmlilmolz` já foram configuradas no `.env.local`.
   - Para aplicar as 50 migrações (001 a 050) e validar a integridade do esquema, execute:
     ```bash
     npm run db:migrate
     ```
     (ou execute o script `wacrm-main/scripts/migrate.bat` / `migrate.ps1`).
    - Alternativamente, via Supabase CLI:
      ```bash
      npx supabase db push --db-url "$DATABASE_URL"
      ```
    - ⚠️ **SEGURANÇA (2026-10-16)**: uma connection string com senha em texto plano
      estava publicada neste arquivo e foi removida. Se você é o mantenedor deste
      projeto, **rotacione a senha do banco e o JWT secret** no Supabase Dashboard
      (Settings → Database → Reset credentials / Config → JWT secret) e atualize o
      `.env.local` — trate a credencial antiga como comprometida.
2. **Credenciais configuradas em `.env.local`**:
   - `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_ANON_KEY` (configurados com as chaves reais).
   - `SUPABASE_SERVICE_ROLE_KEY` e `SUPABASE_JWT_SECRET` (configurados).
   - `DATABASE_URL` (configurado com a connection string do pooler Supabase).
   - `ENCRYPTION_KEY` (chave hex de 64 caracteres pronta).
3. **Conectar App do Meta for Developers** com o número do WhatsApp Business e validar o webhook em `https://seu-dominio.com/api/whatsapp/webhook`.
4. **Configurar Agendador Cron HTTP** para chamar `/api/automations/cron` e `/api/flows/cron` a cada minuto.
# Próximo contexto — WAHA

## Módulos verticais — próximo passo

- O MVP está disponível em `/modules`, com cadastro genérico tenant-scoped para ImobIA, ClínicaIA, AdvogadoIA e AutoIA.
- As migrações `091_vertical_modules.sql` e `092_vertical_records.sql` já foram aplicadas no Supabase.
- Próxima evolução recomendada: substituir progressivamente `vertical_records.data` por tabelas de domínio (por exemplo, `properties` para imóveis e `legal_cases` para advocacia), mantendo o contrato da central e migrando os dados sem quebrar o MVP.

O código ativo não deve mais depender de WhatsMeow/WooHub/WA-AKG. O próximo trabalho é revisar e aprovar `DEV/SPECS/WAHA_MIGRATION_PLAN.md` antes de implementar o provider WAHA.
# Handoff — WAHA implementado

## Voicebox multi-tenant — 2026-11-22

A configuração por conta está em `/settings?tab=voicebox`. A migração `097_voicebox_profiles_channels.sql` precisa ser aplicada no Supabase antes do uso. O upload exige consentimento explícito e cria registros em `voicebox_profiles`; o vínculo por número fica em `voicebox_channel_bindings`. Validar o contrato `/profiles` da imagem do Voicebox em homologação para conectar a clonagem provider-side e implementar revogação/limpeza completa.

O servidor local está ativo em `http://127.0.0.1:2109`. Configure `WAHA_BASE_URL`, `WAHA_API_KEY`, `WAHA_WEBHOOK_SECRET` e `WAHA_WEBHOOK_URL` antes de parear uma sessão real. Para subir o engine local: `docker compose -f docker-compose.waha.yml up -d`.
# Handoff — Prospecção com dados reais

- A busca de mapas agora valida cidade e UF no endereço retornado e restringe “pizzaria/pizza” a resultados compatíveis com a categoria.
- Teste direcionado verde: 7/7 em `src/lib/prospecting/google-maps.test.ts`.
- Planilha de validação: `outputs/prospecting-validation-2026-11-21/pizzarias-sao-jose-sc-validacao.xlsx`.
- Antes de campanhas, confirmar cada telefone no Google Maps/site oficial e consultar CNPJ quando houver intenção de importação no CRM.

## Wootech Flows — 2026-11-21

- A aba Automações agora possui cartões de resumo, busca local e filtro por status.
- O plano de evolução está em `DEV/SPECS/WOOTECH_FLOWS_AUTOMATIONS.md`.
- A base atual do editor e do Hermes foi preservada; não há migração de banco nesta primeira entrega.

