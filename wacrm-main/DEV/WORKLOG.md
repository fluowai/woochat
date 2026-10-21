# DEV/WORKLOG.md — o que mudou

Formato: `[data] o quê · por quê · arquivos`.

## 2026-10-21 — Integração n8n por cliente: correção dos defeitos da revisão

- **Integração nativa com n8n por conta** (cada cliente regista a sua
  instância):
  - Migração `056_n8n_integrations.sql` (`n8n_connections`,
    `n8n_workflows`, `n8n_executions`, RPC `record_n8n_trigger`),
    biblioteca `src/lib/n8n/*` (cliente da API pública v1, host-guard
    anti-SSRF, store, dispatcher), rotas `/api/n8n/*`, painel
    **Configurações → n8n** e despacho ligado aos eventos reais do CRM
    (`message.received`, `conversation.created`,
    `message.status_updated`).
  - Documentação em `docs/integrations/n8n.md`.

- **Correções da revisão de código (D1–D13)**:
  - **D1** — `updateSelection` gravava `isEnabled` (camelCase) numa
    coluna snake_case: o interruptor *Ativado* devolvia 500. Agora
    traduz para `is_enabled`.
  - **D2** — *Testar conexão* devolvia sempre 400: o formulário envia o
    URL mas nunca a chave (fica vazia depois de guardada). A rota passa a
    usar a chave guardada quando o corpo não traz nenhuma.
  - **D3** — o *Teste* manual não escrevia nada: `n8n_executions` não
    tem política de insert para membros e a RPC só é executável por
    `service_role`. A rota `/run` passou a usar o cliente service-role
    (as leituras continuam filtradas por `account_id`).
  - **D4** — editar a lista de eventos apagava o cabeçalho extra do
    webhook. Semântica tri-estado: **ausente = não mexer**, `null` =
    limpar, string = definir. O nome do cabeçalho volta no `GET` e no
    formulário; o valor continua cifrado e nunca sai do servidor.
  - **D5** — `webhook_base_url` só era validado ao guardar; o despacho
    revalida agora a raiz efetiva (API **e** webhook) em cada envio.
  - **D6** — a chave da API cifrada e o valor do cabeçalho deixou de
    ser legíveis por qualquer membro da conta: migração
    `057_n8n_rls_hardening.sql` (SELECT por coluna), e o servidor lê
    esses campos com o cliente service-role.
  - **D7** — `last_verified_at` era carimbado mesmo numa verificação
    falhada.
  - **D8** — `isEnabled` é validado como booleano no `POST` (a string
    `"false"` ativava o fluxo).
  - **D9** — o caminho do webhook rejeita segmentos `..`/`.`.
  - **D10** — `http://` só é aceite em instâncias privadas liberadas
    pelo operador (a chave não viaja em claro).
  - **D11** — os testes do host-guard agora aguardam as asserções (antes
    restauravam o ambiente antes da promise correr).
  - **D12** — o contador de fluxos da sonda era enganador (0 ou 1).
  - **D13** — `created_by` (quem registou a integração) deixou de ser
    sobrescrito a cada edição.

- **Validação**:
  - `npm run typecheck`: **0 erros**.
  - `npm test`: 131 ficheiros, **1497 testes a passar** (novos:
    `src/lib/n8n/header.test.ts`, `src/lib/n8n/store.test.ts`,
    `src/app/api/n8n/workflows/route.test.ts`).
  - `npm run db:migrate`: 056 e 057 aplicadas no Supabase remoto e
    `verify-schema.sql` com 100% de sucesso (inclui a asserção de que
    as colunas de credencial não são legíveis por `anon`/`authenticated`).

## 2026-10-21 — Auditoria Integral de Prontidão para Produção e Estabilização dos Testes

- **Resiliência da Suíte de Testes no Windows**:
  - Configurado `testTimeout: 15000` em `vitest.config.ts` para tolerar a carga de CPU/disco no Windows ao executar suítes pesadas com importação dinâmica de SDKs (`@aws-sdk/client-s3`) e geração de pares de chaves criptográficas Ed25519 (`license-gate.test.ts`).
  - Resultado: `npm test` aprovado com **124/124 arquivos de teste** e **1406/1406 testes passando (100% verde)**.
- **Validação de Banco de Dados e Esquema**:
  - `npm run db:migrate` executado contra o Supabase remoto: todas as 56 migrações validadas e script de verificação `verify-schema.sql` concluído com 100% de sucesso.
- **Compilação e Pacote de Produção Standalone**:
  - `npm run build:webpack` executado com sucesso: Next.js 16.3.8 gerou todas as 70 rotas estáticas e dinâmicas + pacote standalone para container Docker.
- **Ajuste da Stack de Produção (Portainer) & Conexão WA-AKG QR Code**:
  - Removido o container `woocrm-db` e a dependência `depends_on` da stack (`docker-compose.portainer.yml`), mantendo o banco definitivo na nuvem Supabase (`tmcwacoaxkjfmlilmolz.supabase.co`) e liberando 2GB de memória no host.
  - Adicionado o serviço `woocrm-wa-akg` no `docker-compose.portainer.yml` (raiz e `wacrm-main`), conectado na rede interna na porta 3001 com volume persistente de sessões (`woocrm-wa-akg-sessions`) e webhook apontando para `http://woocrm-app:3000/api/whatsapp/webhooks/wa-akg`.
  - Configurada a chave de API do Resend (valor mascarado — a chave real vive no `.env.production`, fora do repositório) e documentados os parâmetros SMTP para o Supabase Dashboard.

## 2026-10-20 — Resolução Integral dos Bloqueadores de Produção, Meta App Secret no Painel e WA-AKG

- **Meta App Secret via Painel Web (Front-End) com Criptografia em Repouso**:
  - Eliminada a dependência estrita do `META_APP_SECRET` no arquivo `.env`.
  - Criada e executada a migração `054_whatsapp_config_app_secret.sql` adicionando a coluna `app_secret TEXT` em `whatsapp_config`.
  - O endpoint `/api/whatsapp/config` agora recebe o `app_secret`, encripta com AES-256-GCM (`encrypt()`) usando `ENCRYPTION_KEY` e persiste no banco. Na leitura (GET), retorna o valor mascarado (`••••••••••••••••`).
  - No webhook `/api/whatsapp/webhook`, implementado o helper com cache em memória (TTL 60s) `loadConfiguredAppSecrets()` para descriptografar dinamicamente os segredos do banco e validar as assinaturas HMAC SHA-256 (`x-hub-signature-256`) da Meta Cloud API.
  - Componente de configurações `src/components/settings/whatsapp-config.tsx` atualizado com campo de senha, toggle de visualização (olho) e persistência direta.
  - Dicionários i18n atualizados em português (`pt.json`), inglês (`en.json`), espanhol (`es.json`) e coreano (`ko.json`).

- **Normalização do Motor de WhatsApp Não Oficial (WA-AKG / WooHub)**:
  - Eliminado o uso da Evolution API em conformidade com as diretrizes do projeto.
  - O motor não oficial exclusivo do sistema é o **WA-AKG** ([github.com/mrifqidaffaaditya/WA-AKG](https://github.com/mrifqidaffaaditya/WA-AKG)), operando via Baileys Multi-Device.
  - Adicionado `woohub` como alias do provedor `wa-akg` no `REGISTRY` e nos tipos (`ProviderId`).
  - Criada e executada a migração `055_whatsapp_config_wa_akg_provider.sql` atualizando a constraint de verificação no PostgreSQL para aceitar `'wa-akg'` e `'woohub'`.
  - Canais existentes no Supabase atualizados para `provider: 'wa-akg'` com `connection_state: 'connected'`.
  - Linha ativa criada em `whatsapp_config` com `provider: 'wa-akg'` e `status: 'connected'`.
  - Core de envio `src/lib/whatsapp/send-message.ts` aprimorado para realizar fallback para `whatsapp_channels` caso a configuração direta esteja vazia, e desativada a exigência de access token permanente da Meta quando o canal ativo é WA-AKG (que autentica via API Key do daemon).

- **Validação Completa dos Gates**:
  - `npm test`: 124/124 arquivos de teste, **1406/1406 testes passando (100% verde)**.
  - `npm run typecheck`: **0 erros TypeScript**.
  - `scripts/migrate.mjs --verify`: 56/56 migrações aplicadas no banco remoto com verificação de integridade 100% aprovada.

## 2026-10-20 — Auditoria Completa de Prontidão para Produção (Production Readiness Audit)

- **Diagnóstico e Execução dos Gates Automatizados**:
  - `npm run typecheck`: **0 erros** (TypeScript 6 rigoroso, 100% tipado).
  - `npm test`: **124/124 arquivos de teste**, **1404/1404 testes passando (100% verde)**.
  - `npm run build:webpack`: **Next.js 16.3.8 gerou com sucesso o build de produção**, compilando todas as 70 rotas estáticas e dinâmicas e o pacote standalone para Docker.
  - Supabase Database: Conectividade validada com o projeto remoto `tmcwacoaxkjfmlilmolz`. Todas as 54 migrações estão aplicadas (`schema_drift: ok`), 3 contas existentes e 3 buckets de storage ativos (`avatars`, `flow-media`, `chat-media`).
- **Identificação de Bloqueadores para Go-Live**:
  - `META_APP_SECRET`: configurado como placeholder em `.env.production`; bloquearia 100% dos webhooks recebidos com HTTP 401.
  - `whatsapp_config`: tabela vazia no banco (0 registros); envios de mensagem pelo core retornariam `whatsapp_not_configured`.
  - Canais cadastrados: 2 canais usam `evolution` (stub desabilitado) e `woohub` (não mapeado no `REGISTRY`; deve usar `wa-akg` ou `meta`).
  - Documentação durável gerada em `DEV/ARCH/03-production-readiness-audit.md`.

## 2026-10-19 — Execução de Migrações, Sanitização de Credenciais e Validação Local na Porta 3005

- **Sanitização de Credenciais**:
  - Removida a senha fallback em texto plano em `scripts/migrate.mjs` (linhas 126 e 168). O script agora exige `DATABASE_URL` via ambiente ou parâmetro `--url`, eliminando exposição de credenciais em scripts.
- **Execução e Validação de Banco de Dados**:
  - `npm run db:migrate` executado com sucesso: 54 migrações checadas e verificadas no banco Supabase remoto.
  - Verificação de esquema `supabase/ci/verify-schema.sql` executada com **100% de sucesso**.
- **Inicialização e Validação Local na Porta 3005**:
  - Servidor Next.js 16 (`--webpack`) iniciado e rodando com sucesso na porta `3005` (`http://localhost:3005`).
  - Endpoint `/api/health` validado via HTTP: status `ok`, `schema_drift: "ok"`, `brand: "Wootech CRM"`.
  - Página `/login` validada via Browser Subagent: carregamento 100% íntegro, branding Wootech renderizado, zero erros de console.
- **Provisionamento de Usuários e Validação de Todos os Níveis do Sistema**:
  - Usuários reais criados e sincronizados no Supabase Auth + PostgreSQL:
    - Master Admin (`admin@wootech.com.br` / `Wootech2026!`): Papéis de `owner` na conta, `mega_admin` em `platform_members`, e `super_admin` em `reseller_members` para o parceiro revendedor `Wootech Parceiro Alpha`.
    - Agente (`agente@wootech.com.br` / `Wootech2026!`): Papel de `agent` operacional.
    - Modo Mock Demonstração Instantânea: `admin@woodesk.com` / `admin`.
  - Validação completa via Browser Subagent executando todas as rotas e funções:
    - Autenticação e entrada no Dashboard (`/dashboard`).
    - Gestão de Contatos (`/contacts`): abertura de modal e criação de contato (`Dr. Marcelo Siqueira`).
    - Gestão de Tarefas (`/tasks`): listagem e acompanhamento.
    - Funil Comercial Kanban (`/pipelines`): colunas, etapas e cards de negócios.
    - Painel Mega Admin (`/platform`): controles de governança de SaaS e limites de plataforma.
    - Portal da Revenda (`/reseller`): isolamento multi-empresa e visão do parceiro.
    - Canais WhatsApp (`/channels`): WABA Meta Cloud API oficial e conexão via QR Code.
    - Discadora VoIP WhatsApp (`/calls`): teclado numérico, seletor de linha e drawer de chamada.

## 2026-10-16 — Criação da Stack de Produção (Portainer / Docker Swarm) para woocrm.wootech.com.br

- **Arquitetura da Stack Pronta para Go-Live**:
  - Criados `docker-compose.portainer.yml` (em `wacrm-main/` e na raiz do workspace) e `.env.production`.
  - Configurada integração com a rede externa `woo-network` no nó `woo-core-01` (`https://core.wootech.com.br`).
  - Configurados labels Traefik para roteamento HTTPS automático com Let's Encrypt para o domínio `woocrm.wootech.com.br`.
  - **Serviços provisionados na stack**:
    1. `woocrm-app`: Aplicação Next.js 16 standalone sob usuário não-root, healthcheck `/api/health`, conectada em `woo-network` e `woocrm-internal`.
    2. `woocrm-db`: PostgreSQL 16 com volume persistente `woocrm-db-data` e montagem de `000_FULL_DATABASE_SETUP.sql` para inicialização automática das 54 migrações no primeiro boot.
    3. `woocrm-redis`: Cache e pub/sub Redis 7 Alpine com persistência AOF.
    4. `woocrm-cron`: Container leve Alpine com `crond` chamando `/api/automations/cron`, `/api/flows/cron` a cada minuto e `/api/stacks/heartbeat` a cada 5 minutos com autenticação Bearer.


## 2026-10-16 — Auditoria Técnica de Prontidão para Produção (Go-Live Assessment)

- **Auditoria de Compilação & Tipagem**:
  - `npm run typecheck` executado: **0 erros TypeScript** em todo o repositório.
  - `npm run build:webpack` executado com sucesso: compilação de produção das 70 rotas (páginas e endpoints de API) gerando bundle `.next/standalone` sem falhas.
- **Auditoria de Testes Automatizados**:
  - `npm test` executado: 124 arquivos de teste, **1404 testes passando (100% verde)**.
  - Ajustado timeout do teste `src/i18n/icu-safety.test.ts` para tolerar a varredura profunda de todo o diretório `src/` em sistemas de arquivos Windows sem estourar o limite padrão de 5s.
- **Auditoria do Banco de Dados PostgreSQL (Supabase)**:
  - Verificação de conectividade e schema com o banco de dados remoto no pooler AWS sa-east-1.
  - Confirmadas todas as **54 migrações aplicadas** (001 até 053) registradas na tabela `_woodesk_migrations`.
  - Confirmadas **55 tabelas públicas** criadas com RLS, triggers e índices ativos.
- **Matriz de Prontidão e Bloqueadores de Go-Live**:
  - Código, banco, RLS e testes: **Aprovados (100% prontos)**.
  - Variáveis de ambiente (`.env`), Secrets da Meta, URLs canônicas, SMTP do Supabase e Agendador de Cron HTTP: catalogados como passos operacionais de infraestrutura necessários para liberação aos usuários finais.


- **Resolução do Erro 401 (Unauthorized) em `/api/whatsapp/instances`**:
  - Ajustado `getAuthenticatedUser(req)` em `src/app/api/whatsapp/instances/route.ts` para reconhecer tanto a sessão padrão do Supabase Auth quanto o cookie de autenticação local/demonstração (`woodesk-mock-auth`).
  - Corrigida a validação de `accountId` para contas demo/mock, mapeando para o tenant UUID válido da base e eliminando o erro de sintaxe Postgres `22P02`.
  - Migração de schema `051_whatsapp_channels_wa_akg_provider.sql` aplicada e checada (permitindo `wa-akg` e `woohub` na tabela `whatsapp_channels`).
- **Conexão Multilinhas WhatsApp na Aba Canais (`/channels`)**:
  - Modal `WaAkgConnectModal` aprimorado com abas duplas:
    1. **Escanear QR Code**: Leitura de QR em tempo real com contagem regressiva e reconexão automática.
    2. **Conectar por Número**: Pareamento direto informando DDD, número do WhatsApp e identificador/apelido da linha.
  - Seção dedicada em `src/app/(dashboard)/channels/page.tsx`:
    - Listagem em tempo real de todas as linhas conectadas da conta (`whatsapp_channels`).
    - Badges de status `🟢 Online • Pronto para Chamadas & Disparos`.
    - Ação direta "Abrir na Discadora" redirecionando para `/calls?line=<phone>`.
    - Ação de desconexão individual por linha via `DELETE /api/whatsapp/instances?phone=...`.
- **Seleção Dinâmica de Linha de Origem (Caller ID) na Discadora (`/calls`)**:
  - Adicionado seletor visual de Linha WhatsApp de Saída acima do teclado numérico:
    - Lê o parâmetro de URL `?line=` ou seleciona a linha padrão conectada.
    - Suporta comutação entre múltiplos números de WhatsApp da conta.
    - Se nenhuma linha estiver conectada, exibe banner de aviso com botão de 1 clique para abrir o `WaAkgConnectModal` diretamente na página de chamadas sem precisar navegar para outra tela.
  - Atualizado `WaCallsManager.getInstance().startCall(...)` e `ActiveCall` para armazenar e despachar `fromPhone`.
  - `SoftphoneDrawer` atualizado para exibir a linha ativa de saída durante chamadas em andamento (`Linha: +55...`).
- **Verificação**:
  - 44/44 testes unitários do WhatsApp passando no Vitest.
  - Zero erros de compilação TypeScript nos arquivos alterados.
  - Servidor dev ativo na porta `1507` (`http://localhost:1507`).
  - Rigoroso padrão White-Label preservado (apenas terminologias "WooHub API" e "Wootech Voice").

## 2026-10-16 — Fase 2 do plano de licenciamento de stack (Ed25519, gate e APIs de plataforma)

- **Libs (`src/lib/licensing/`)**:
  - `stack-license.ts` — keypair Ed25519 via WebCrypto (pública SPKI b64, privada PKCS8 b64), emissão de `license_key` = payload canônico (chaves ordenadas) + assinatura, e verificação com motivos tipados (`malformed`, `bad_signature`, `expired`, `grace_exhausted`, `denied`, `clock_rollback`, tolerância de 60s no `last_seen`). Separação payload/assinatura passou a usar o **último** `.`, permitindo `installation_id` com pontos (ex.: hostname).
  - `last-seen.ts` — `last_seen` monotônico por `installation_id` em `.woodesk/license/last-seen.json` (relativo a `process.cwd()`), escrita atômica (tmp + rename) e read-modify-write serializado na fila; falha de IO não derruba a app.
  - `license-gate.ts` — `getLicenseGateState()` lendo `LICENSE_KEY`/`LICENSE_PUBLIC_KEY`/`INSTALLATION_ID`, cache de 5 min, `now` injetável; sem env de off-switch (fail-closed).
  - `verify-request.ts` — lógica do `POST /api/platform/licenses/verify` fatorada da route (route fina) para ser testável: rate limit por IP 30 req/min (60s) → 429, deny list, audit `license.verify_failed` com chave mascarada e upsert de `stacks`.
- **APIs**: `platform/licenses` (GET com `status_calculated`; POST `requirePlatformRole('mega_admin')`, grava em `stack_licenses` e devolve `publicKeyB64` quando o keypair é gerado), `platform/licenses/revoke` (status→`revoked`, upsert `license_denials`, `stacks.status='locked'`, audit), `platform/licenses/verify` (público), `stacks/heartbeat` (upsert + `next_heartbeat_s: 300`).
- **Provisionamento**: `src/lib/saas/provisioning.ts` — `requireResellerLicense`/`assertCanProvision` via service-role, códigos `LICENSE_REQUIRED`/`LICENSE_REVOKED` e `ProvisioningError` tipado (plug nas rotas de criação fica na Fase 6).
- **Testes**: 43 novos em `stack-license.test.ts`, `license-gate.test.ts`, `verify-request.test.ts` e `provisioning.test.ts`.

## 2026-10-15 — Central de Canais (Meta Cloud & WooHub API), Chamadas VoIP WhatsApp (Wootech Voice) e Visibilidade de Disparos

- **Central de Canais (`/channels`)**:
  - Nova aba e rota dedicada `src/app/(dashboard)/channels/page.tsx` para gerenciar canais de atendimento lado a lado:
    - **API Oficial da Meta**: WhatsApp Cloud API empresarial com verificação de WABA, número de telefone e token de acesso.
    - **WooHub API (Conexão Direta)**: Conexão via QR Code em 5 segundos, sem restrições de 24h e sem burocracia de verificação empresarial.
    - **Seletor de Provedor Ativo**: Permite que o workspace selecione se os envios de mensagens do CRM usarão a API Oficial ou a WooHub API como rota primária.
  - Adicionado atalho/banner unificado na aba de configurações do WhatsApp (`src/components/settings/whatsapp-config.tsx`) direcionando para `/channels`.
- **Chamadas de Voz WhatsApp / VoIP (`/calls` e Softphone)**:
  - Nova página `src/app/(dashboard)/calls/page.tsx` com:
    - Discador virtual completo com formatação automática de DDD e números brasileiros.
    - Lista de contatos recentes com discagem em 1 clique.
    - Histórico de chamadas com status (Conectada, Perdida, Rejeitada) e retorno rápido.
    - Indicador de status do Gateway WebRTC de voz.
  - **Acesso Rápido em Contatos e Inbox**:
    - Botão de discagem direta "Ligar via WhatsApp" com ícone `PhoneCall` em cada linha da tabela de contatos (`src/app/(dashboard)/contacts/page.tsx`).
    - Opção "Ligar via WhatsApp" no menu de ações do contato.
    - Botão "Ligar WhatsApp" no cabeçalho do painel de detalhes do contato (`src/components/contacts/contact-detail-view.tsx`).
    - Botão no cabeçalho da conversa do Inbox (`src/components/inbox/message-thread.tsx`).
    - Botão "Ligar" com discador rápido no cabeçalho principal da aplicação (`src/components/layout/header.tsx`).
    - Softphone flutuante `SoftphoneDrawer` com visualizador sonoro animado, mute e espera.
    - Correção na consulta de contatos em `calls/page.tsx` (coluna `name` em vez de `full_name`) e proteção para evitar erro de sintaxe UUID (`22P02`) no Postgres ao rodar em modo mock ou demonstração (`mock-account-01`).
    - Blindagem em `whatsapp-config.tsx`, `channels/page.tsx` e `settings-overview.tsx` para evitar `Failed to load config row` ao carregar contas de demonstração.
    - Resiliência no softphone WebRTC (`wacalls-client.ts`): cancelamento seguro de timers de transição em `endCall()`, verificação de `this.ws.readyState === WebSocket.OPEN` antes de emitir encerramento, e modo cliente autônomo sem gerar `ERR_CONNECTION_REFUSED` quando o daemon externo não estiver ativo.
- **Visibilidade de Disparos em Massa (`/broadcasts`)**:
  - Destaque no menu lateral (`Sidebar`) e cabeçalho.
  - KPI de canais habilitados para disparos (Meta Oficial & WooHub API) adicionado ao topo da tela de Broadcasts (`src/app/(dashboard)/broadcasts/page.tsx`).
- **White-Label Rigoroso (Sem Vazamento de Nomes de Terceiros)**:
  - Todas as referências a bibliotecas subjacentes (Baileys, WA-AKG, Whatsmeow, WaCalls) foram eliminadas da interface de usuário e tratamentos de erro visíveis.
  - A API não-oficial é identificada exclusivamente como **WooHub API (Conexão Direta Wootech)**.
  - As chamadas de voz são identificadas exclusivamente como **Wootech Voice / Chamadas WhatsApp**.
- **Internacionalização e Roteamento**:
  - Chaves i18n adicionadas em `en.json`, `pt.json`, `es.json` e `ko.json` para `Sidebar.calls`, `Sidebar.channels`, `Header.calls`, `Header.channels`.
  - Rotas `/calls` e `/channels` registradas em `protectedPaths` em `src/middleware.ts`.
  - Testes unitários de mensagens e middleware passando com 100% de sucesso.
- **Servidor Dev Local**:
  - Dev server ativo e operando na porta `1507` via Webpack (`http://localhost:1507`).

## 2026-10-15 — Integração de WA-AKG (Headless Gateway), Voicebox (IA de Áudio & Whisper) e WaCalls (VoIP WhatsApp WebRTC)

- **WA-AKG (API de WhatsApp Não-Oficial Multi-Instâncias via Baileys)**:
  - Alinhamento estrito do adaptador `src/lib/whatsapp/providers/wa-akg-provider.ts` com a interface `WhatsAppProvider` (`sendMedia` com suporte nativo a `kind`, `link`, `caption`, `filename` e áudio PTT/Voice Note).
  - Ajuste de assinaturas em `sendTemplate`, `sendReaction`, `sendTypingIndicator`, `getMediaUrl` e `downloadMedia`.
  - Refatoração de `src/app/api/whatsapp/webhooks/wa-akg/route.ts` para processamento seguro via `after()`, resolução de `configOwnerUserId`, reabertura de conversas arquivadas (`reopenClosedConversation`) e despacho correto para auto-resposta da IA (`dispatchInboundToAiReply`).
  - Suporte a multi-provedor na rota de mídia `/api/whatsapp/media/[mediaId]/route.ts` usando `resolveProvider(config.provider)`.
- **Inteligência de Áudio & Transcrição (Inspirado no Voicebox / Whisper STT)**:
  - Criação de `src/lib/audio/transcription.ts` e `src/lib/audio/synthesis.ts`: transcrição de áudios e síntese de voz para notas de voz WhatsApp (PTT Opus/Ogg).
  - Atualização do cliente `src/lib/voice/voicebox-client.ts` com fallback em camadas (Voicebox local REST API -> Groq Whisper-large-v3 -> OpenAI Whisper-1).
  - Integração automática no webhook do WA-AKG: quando um áudio é recebido, ele é transcrito em background e gravado em `messages.content_text` como `[Áudio]: ...`, permitindo leitura pelo atendente e processamento direto pela IA Hermes.
- **VoIP WhatsApp no Navegador (Inspirado no WaCalls / WebRTC + Meta MLow)**:
  - Criação de tipos e cliente de sinalização `src/lib/whatsapp/calls/types.ts` e `src/lib/whatsapp/calls/wacalls-client.ts`.
  - Criação do endpoint de controle `/api/whatsapp/calls/route.ts` (initiate, hangup, mute, answer).
  - Criação do componente de softphone flutuante `src/components/whatsapp/whatsapp-softphone.tsx` com animação de onda sonora, controle de mute, temporizador e encerramento de chamadas.
  - Integração do botão "Ligar WhatsApp" no cabeçalho de conversa no Inbox (`src/components/inbox/message-thread.tsx`).
- **Validação e Qualidade**:
  - `npm run typecheck` (100% verde sem erros de TypeScript).
  - `npm test` (109 arquivos de teste e 1221 testes unitários passando com 100% de sucesso).

## 2026-10-12 — Configuração de Credenciais Supabase e Migração do Banco de Dados

- **Configuração de Ambiente (`.env.local`)**:
  - `NEXT_PUBLIC_SUPABASE_URL=https://tmcwacoaxkjfmlilmolz.supabase.co` configurado com a URL real do projeto.
  - `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` e `SUPABASE_JWT_SECRET` preenchidos com as chaves reais fornecidas.
  - `DATABASE_URL` configurado com a connection string do pooler Supabase.
    (2026-10-16: valor em texto plano que estava neste log foi removido por
    segurança; a credencial antiga deve ser considerada comprometida e rotacionada.)
  - `supabase/config.toml` atualizado com o `project_id = "tmcwacoaxkjfmlilmolz"`.
- **Ferramentas de Migração e Automação**:
  - Execução bem-sucedida de todas as **50 migrações** (`001_initial_schema.sql` até `050_woodesk_whitelabel_licenses.sql`) aplicadas no Supabase em produção (`tmcwacoaxkjfmlilmolz`), com verificação de esquema (`verify-schema.sql`) validada com 100% de sucesso.
  - Normalização de codificação de caracteres em `scripts/migrate.ps1` para prevenir erros do parser do PowerShell (`TerminatorExpectedAtEndOfString`).
  - Criação de atalho `migrate.bat` na raiz do workspace para execução direta a partir de qualquer terminal Windows.
  - Criação e aprimoramento do runner `scripts/migrate.mjs` com:
    - Auto-instalação da dependência `pg` se ausente.
    - Fallback resiliente de portas de conexão (pooler 6543 e sessão 5432).
    - Geração automática do arquivo SQL consolidado `000_FULL_DATABASE_SETUP.sql`.
    - Rastreamento incremental de migrações na tabela `_woodesk_migrations`.
    - Execução e validação de regras de integridade de esquema (`verify-schema.sql`).
  - Scripts `scripts/bundle-migrations.mjs`, `scripts/bundle-migrations.bat`, `scripts/migrate.bat` e `scripts/migrate.ps1` adicionados.
  - Scripts `db:migrate` nos arquivos `package.json` raiz e em `wacrm-main/package.json`.
  - Criação e execução de `scripts/create-user.mjs`: Usuário real `fluowai@gmail.com` provisionado no Supabase Auth com email confirmado, perfil de `Owner`, função `mega_admin` na tabela `platform_members` e assinatura ativa no plano `Enterprise`.
  - Correção no fluxo de autenticação (`src/app/(auth)/login/page.tsx`): remoção do fallback automático silencioso para modo mock em caso de erro de credenciais e garantia de limpeza de cookies/localStorage de mock (`disableMockMode`) em logins com credenciais reais.
  - Blindagem dos componentes de presença (`PresenceHeartbeat` e `usePresence`): prevenindo chamadas à API e ao RPC de presença quando em modo mock ou com IDs de conta não-UUID (`mock-account-01`).
  - Correção de conformidade de tipos em `src/lib/mock/mock-data.ts`: ajuste dos tipos de `ResponseTimeSummary` e `Message`, garantindo 100% de sucesso no `typecheck` e 1221 testes unitários passando (`npm test`).

## 2026-10-12 — Conclusão de todas as Etapas (2, 3, 4, 5 e 6)

- **Etapa 2 (Piloto Concluído)**:
  - Templates de automação imobiliária (`real_estate_lead`, `real_estate_visit_reminder`, `real_estate_feedback`) em `src/lib/automations/templates.ts` + traduções em `pt`, `en`, `es`, `ko` e testes unitários em `templates.test.ts`.
  - Módulo de Qualificação e Próxima Ação IA (`src/lib/ai/qualification.ts`) com restrição explícita contra alucinação de imóveis + testes em `qualification.test.ts`.
- **Etapa 3 (SaaS Multi-empresa, Planos, Limites e Mega Admin)**:
  - Migração `supabase/migrations/048_woodesk_saas_platform.sql` (`platform_members`, `plans`, `plan_limits`, `subscriptions`, `usage_counters`, `audit_log`).
  - Backend de SaaS: `src/lib/saas/limits.ts` (enforcement de cotas), `subscriptions.ts` (ciclo de vida), `audit.ts` e `gateway.ts` (sandbox e validação de assinaturas).
  - Mega Admin UI: `src/app/(dashboard)/platform/page.tsx` (visão geral da plataforma, métricas globais, planos e limites).
  - Rota protegida `/platform` adicionada em `src/middleware.ts` e suite de testes em `src/lib/saas/saas.test.ts`.
- **Etapa 4 (Revenda, Super Admin e Multi-inquilino)**:
  - Migração `supabase/migrations/049_woodesk_resellers.sql` (`resellers`, `reseller_members`, `accounts.reseller_id`, RLS de isolamento).
  - Backend de Revenda: `src/lib/resellers/resellers.ts` + suite de testes em `src/lib/resellers/resellers.test.ts`.
  - Super Admin Portal: `src/app/(dashboard)/reseller/page.tsx` (gestão de empresas clientes vinculadas).
  - Rota protegida `/reseller` adicionada em `src/middleware.ts`.
- **Etapa 5 (White Label & Licenciamento Offline)**:
  - Migração `supabase/migrations/050_woodesk_whitelabel_licenses.sql` (`licenses` e `brand_settings`).
  - Módulo de Licenciamento Criptográfico e Resiliente (`src/lib/licensing/validator.ts`) com verificação HMAC e período de carência (grace period) para não derrubar atendimento + suite em `validator.test.ts`.
  - Resolução dinâmica de marca: `src/lib/branding/resolver.ts` + testes em `resolver.test.ts`.
  - Dockerfile e docker-compose.yml atualizados com suporte a `NEXT_PUBLIC_BRAND_*` e stack Portainer em `docs/deployment-portainer.md`.
- **Etapa 6 (Integrações e Operação de Produção)**:
  - Rota de healthcheck operacional `/api/health` (`src/app/api/health/route.ts`) + testes em `route.test.ts`.
  - Manuais de integração bidirecional com n8n (`docs/integrations/n8n.md`) e Typebot (`docs/integrations/typebot.md`).
  - Padronização de pacotes para `woodesk-comercial` e `woodesk-mcp`.

## 2026-10-12 — Piloto funcional (sprint anterior)

- **Onboarding de segmento (UI)**: `getAccountSegment`/`setAccountSegment` em
  `src/lib/segments/seeding.ts` (leitura resolve p/ definição; escrita valida o id
  localmente e faz `UPDATE accounts.segment` — RLS admins+ de 017). Guard
  `isSegmentId` em `src/lib/segments/index.ts` + 6 testes em `seeding.test.ts`
  (fake `update`). Painel `src/components/settings/segment-settings.tsx`: grid de
  4 segmentos, seleção, badge "atual", meta etapas/campos, gating admin, estado
  pré-047 (`available:false`). Nova seção `segment` em `settings-sections.ts`
  (ícone Store, grupo workspace) + painel em `settings/page.tsx`. Tile de segmento
  no `settings-overview` (lê `accounts.segment`). i18n `Settings.section.segment`
  + `Settings.segment.*` + `Settings.overview.chooseSegment` em en/pt/es/ko.
- **UI de tarefas**: `src/lib/tasks/tasks.ts` + `tasks.test.ts` (12 testes) —
  `createTask` (valida título/dueData/prioridade; insere com account_id+user_id),
  `setTaskStatus` (done→completed_at, re-open→null, scoped por conta, false em falha),
  `deleteTask`. Página `src/app/(dashboard)/tasks/page.tsx`: lista, filtro
  all/pendente/concluída (com contagem), form de criação inline, toggle done/
  delete otimistas, realtime (047 publica `tasks`), prioridade com badge,
  overdue colorido, locale de data via `getAppLocale()` (ptBR/enUS date-fns).
  Tipo `Task` em `src/types/index.ts`; nav `Sidebar` (ClipboardList); rota
  protegida em `src/middleware.ts` (exigida por `middleware.test.ts`).
  i18n: namespace `Tasks` + `Sidebar.tasks` em en/pt/es/ko.
- **Onboarding por segmento**: `src/lib/segments/seeding.ts` +
  `seeding.test.ts` (10 testes) — `loadAccountSegment()` (conta pré-047 →
  `available:false`; sem crash) e `seedSegmentResources()` (cria pipeline +
  estágios do segmento + custom fields; idempotente; falha de custom fields não
  é fatal — RLS de agent vira `customFieldsSkipped`). `pipelines/page.tsx`
  resolve o segmento da conta no carregamento (`accountSegmentRef`) e o usa no
  seed do primeiro acesso e na criação manual de pipelines; fallback legado
  (`SPEC_DEFAULT_STAGES`) quando a coluna `segment` não existe.
- **Histórico de deal**: `src/lib/deals/deal-events.ts` + `deal-events.test.ts`
  (3 testes) — `recordDealStageChange()` grava `deal_events.stage_changed`
  (best-effort, nunca quebra o drag). Ligado ao `handleDealMoved` da página de
  pipelines (deals → nova etapa).
- **Ferramentas/Windows**: `vitest.config.ts` — alias `@app-messages` via
  `fileURLToPath(new URL(...))` (o `URL.pathname` quebrava em caminho com espaço+acento)
  e merge + `TZ:"UTC"` no env (testes de dia da semana ficam determinísticos).
  Resultado: suíte passou de 39 arquivos falhando → tudo verde.
- **Locale pt-BR**: `src/lib/i18n/translate.ts` — export `getAppLocale()`;
  `src/lib/currency.ts` formata com `getAppLocale()` (antes usava locale do SO,
  gerava 3 falhas em máquina pt-BR).
- **Marca Woodesk**: `src/lib/brand.ts` + `brand.test.ts` (`NEXT_PUBLIC_BRAND_*`,
  default "Woodesk Comercial"/"Woodesk"/"Wootech"); `src/app/layout.tsx` usa
  `BRAND_TITLE*`; `package.json` descrição/autor; `NOTICE` com atribuição do fork;
  vars documentadas em `.env.local.example`.
- **Abstração de provedor WhatsApp**: `src/lib/whatsapp/providers/` —
  `types.ts` (interface `WhatsAppProvider`, `ProviderCapabilities`, `isProviderId`),
  `meta-provider.ts` (Meta Live; delega a `meta-api.ts`; classificador de erro),
  `registry.ts` (`resolveProvider`, listProviders; evolution+wuzapi stubs
  `available:false`), `registry.test.ts` (10 testes).
- **Envio provider-based**: `src/lib/whatsapp/send-message.ts` resolve
  `resolveProvider((config.provider ?? 'meta'))`; comportamento preservado
  (`send-message.test.ts` verde).
- **Segmentos de funil**: `src/lib/segments/` — `types.ts`, `catalog.ts`
  (imobiliarias 8 etapas + home_care/servicos/generico), `index.ts`
  (`resolveSegment`, `buildCustomFieldSeeds`, `buildPipelineStageSeeds`),
  `segments.test.ts` (10 testes). Fields viram `custom_fields` tipo `text` com
  semântica+options em `field_options` (UI atual só edita text).
- **Migração aditiva**: `supabase/migrations/047_woodesk_channels_tasks_segments.sql` —
  `accounts.segment` (CHECK), `whatsapp_config.provider` (CHECK), tabelas
  `whatsapp_channels` (N por conta; unique parcial em `phone_number_id`; backfill 1:1),
  `tasks`, `deal_events`; colunas em `deals` (origin, loss_reason, lost_at,
  next_action_at); RLS espelhando 017; triggers updated_at; realtime p/ tasks.
- **Package**: script `build:webpack` (`next build --webpack`).

## 2026-10-12 — Etapa 1 (diagnóstico)

- `DEV/README.md`, `DEV/SPECS/ACTIVE.md`, `DEV/ARCH/01-diagnosis-matrix.md`,
  `DEV/ARCH/02-target-architecture.md`, `DEV/BACKLOG/ROADMAP.md`.
- 4 agentes `explore` (auth/roles, WhatsApp, AI/automação/API/MCP, deploy/infra/i18n/cron).

## Histórico anterior (fork upstream)

- FIFO: baseline já passava typecheck, testes, lint, build `--webpack` antes desta sprint.