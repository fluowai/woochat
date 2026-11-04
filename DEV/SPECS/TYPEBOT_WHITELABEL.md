# DEV/SPECS/TYPEBOT_WHITELABEL.md — Motor de Funis Typebot 100% White-label

## Objetivo
Disponibilizar o motor de automação e funis do Typebot operando de forma 100% invisível/white-label na infraestrutura da Wootech (`woocrm.wootech.com.br`), integrado ao pipeline de vendas do CRM.

## Topologia de Rede & Domínios
- **CRM Oficial:** `https://woocrm.wootech.com.br`
- **Builder de Funis:** `https://builder.woocrm.wootech.com.br` (alias: `flows.woocrm.wootech.com.br`)
- **Viewer / Webchat:** `https://bot.woocrm.wootech.com.br`
- **Rede Docker Swarm:** `woo-network` (Portainer / Traefik com SSL automático)

## Componentes Implementados

### 1. Ingestão de Leads no Pipeline
- **Arquivo Biblioteca:** `src/lib/api/v1/leads.ts`
  - Ingestão idempotente deduplicada por telefone internacional (+55...).
  - Criação/sincronização de tags do contato.
  - Alocação automática em pipeline e etapa (`pipeline_id` e `stage_id` com fallback automático para o pipeline principal da conta e etapa inicial "Novo Lead").
  - Criação do negócio na tabela `deals` com status `open`.
- **Rota Pública API:** `src/app/api/v1/leads/route.ts`
  - `POST /api/v1/leads`: Ingestão de leads com autenticação via Bearer token (`deals:write` ou `contacts:write`).
  - `GET /api/v1/leads`: Descoberta de pipelines e etapas para configuração rápida do bot.
- **Suíte de Testes:** `src/lib/api/v1/leads.test.ts` (100% verde).
- **Escopos de API:** Adicionados `deals:read` e `deals:write` em `src/lib/api-keys/scopes.ts`.

### 2. Kit de Higienização de Marca (Typebot 100% White-label)
- **Script:** `scripts/typebot-whitelabel/rebrand.js`
  - Varre o código-fonte do Typebot substituindo marcas, domínios, favicons e logos.
  - Desativa scripts de telemetria (PostHog / Mixpanel).
  - Remove links para redes sociais e comunidades externas do criador original.
- **Scripts de Build de Imagens:**
  - `scripts/typebot-whitelabel/build-images.sh` (Linux/Bash)
  - `scripts/typebot-whitelabel/build-images.ps1` (Windows/PowerShell)
  - Produz `ghcr.io/fluowai/woocrm-flows-builder:latest` e `viewer:latest`.

### 3. Orquestração Docker Swarm (Portainer)
- Adicionados os serviços `woocrm-flows-builder` e `woocrm-flows-viewer` em:
  - `docker-compose.portainer.yml`
  - `docker-compose.portainer.keys.yml`
  - Espelhos correspondentes dentro de `wacrm-main/`.

### 4. Template Pronto de Funil de Vendas
- Arquivo: `docs/integrations/typebot/woocrm-lead-funnel-template.json`
  - Fluxo conversacional pré-configurado com boas-vindas, coleta de dados, qualificação por botões e chamada Webhook para `/api/v1/leads`.
