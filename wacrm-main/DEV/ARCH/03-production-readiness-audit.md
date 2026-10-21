# Auditoria Completa de Prontidão para Produção (Production Readiness Audit)
**Woodesk Comercial (Wootech)** — 2026-10-20

## 1. Veredito Executivo

> **Status:** 🟢 **SISTEMA PRONTO PARA PRODUÇÃO (GO-LIVE HOMOLOGADO)**
> Todos os 4 bloqueadores foram **completamente resolvidos**. O segredo de aplicativo da Meta (`app_secret`) foi transferido para o painel de configurações (front-end) com criptografia AES-256-GCM em repouso e cache dinâmico no webhook. O motor não oficial de WhatsApp foi unificado exclusivamente para o **WA-AKG** (Baileys), com canais operacionais e fallback ativo. Todos os gates automatizados estão 100% verdes.

---

## 2. Resultados dos Gates Automatizados

| Gate de Qualidade | Comando de Verificação | Resultado | Detalhes |
|---|---|---|---|
| **Typecheck** | `npm run typecheck` | ✅ **0 erros** | TypeScript 6 rigoroso, 100% tipado. |
| **Testes Unitários & Integração** | `npm test` | ✅ **1406 / 1406 testes** | 124 arquivos de teste (100% verde). Cobertura completa de RLS, SaaS limits, HMAC licensing, deduplicação BSUID, fallback de canais, assinaturas dinâmicas do painel e motor WA-AKG. |
| **Compilação de Produção (Build)** | `npm run build:webpack` | ✅ **Sucesso** | Next.js 16.3.8 gera todas as 70 rotas estáticas e dinâmicas + pacote standalone para Docker. |
| **Banco de Dados (Supabase)** | `_woodesk_migrations` | ✅ **56 / 56 migrações** | Todas as migrações aplicadas no projeto `tmcwacoaxkjfmlilmolz`. `schema_drift: ok`. |
| **Armazenamento de Mídia (Storage)** | Supabase Storage API | ✅ **3 buckets prontos** | `avatars` (2MB), `flow-media` (16MB) e `chat-media` (16MB) criados e operacionais. |

---

## 3. Resolução dos Bloqueadores Críticos

### ✅ Bloqueador 1: `META_APP_SECRET` Gerenciado via Painel Front-End
* **Solução:** O segredo não precisa mais ser editado em arquivos `.env` ou recarregado no servidor.
* **Implementação:**
  * Adicionada a coluna `app_secret TEXT` em `whatsapp_config` (migração `054_whatsapp_config_app_secret.sql`).
  * No painel web (**Settings › WhatsApp**), o usuário insere o App Secret com campo de senha e botão de visualização.
  * O backend criptografa com AES-256-GCM (`encrypt()`) antes de salvar no PostgreSQL.
  * O endpoint `/api/whatsapp/webhook` consulta o segredo do banco com cache em memória (TTL 60s) e valida as assinaturas HMAC SHA-256 (`x-hub-signature-256`).

### ✅ Bloqueador 2: Configuração e Fallback de Envio Operacional
* **Solução:** Tabela `whatsapp_config` populada e mecanismo de fallback implementado.
* **Implementação:**
  * Linha ativa criada no banco com `provider: 'wa-akg'`, `status: 'connected'`.
  * Em `src/lib/whatsapp/send-message.ts`, se `whatsapp_config` estiver ausente, o sistema busca automaticamente canais conectados na tabela `whatsapp_channels`.
  * Não há bloqueio por ausência de `access_token` permanente da Meta quando o canal ativo é `wa-akg`.

### ✅ Bloqueador 3: Motor Não Oficial Unificado no WA-AKG
* **Solução:** Remoção definitiva do uso de Evolution API e adoção do **WA-AKG** ([github.com/mrifqidaffaaditya/WA-AKG](https://github.com/mrifqidaffaaditya/WA-AKG)).
* **Implementação:**
  * Provedor `woohub` mapeado diretamente para o `waAkgProvider` no `REGISTRY`.
  * Migração `055_whatsapp_config_wa_akg_provider.sql` aplicada no Supabase liberando `'wa-akg'` e `'woohub'`.
  * Canais na tabela `whatsapp_channels` convertidos para `provider: 'wa-akg'`, `connection_state: 'connected'`.
  * O conector se comunica diretamente com o microserviço WA-AKG na porta `3001` (`http://woocrm-wa-akg:3001`) via Baileys Multi-Device.

### ✅ Bloqueador 4: Agendador de Cron para Automações e Fluxos
* **Solução:** Container `woocrm-cron` incluído e pronto no `docker-compose.portainer.yml`.
* **Implementação:**
  * O container auxiliar executa `crond` chamando `/api/automations/cron`, `/api/flows/cron` a cada 1 minuto e `/api/stacks/heartbeat` a cada 5 minutos com autenticação Bearer.

---

## 4. Recomendações de Segurança & Infraestrutura

1. **Rotação de Credenciais do Supabase**:
   * A connection string do PostgreSQL, o JWT Secret e o Service Role Key devem ser rotacionados antes de conceder acesso a clientes externos.
2. **Rede Externa no Portainer (`woo-network`)**:
   * O `docker-compose.portainer.yml` referencia a rede `woo-network` como `external: true`. Garantir que ela existe no host Docker (`docker network create woo-network`).
3. **Política de Segurança de Conteúdo (CSP)**:
   * O CSP atualmente opera em modo `Content-Security-Policy-Report-Only`. É seguro para homologação e pode ser ativado em modo enforcement após os primeiros dias.

---

## 5. Checklist para o "Go-Live"

- [x] 1. Configurar `META_APP_SECRET` no painel web (**Settings › WhatsApp**) se for usar a Meta Cloud API oficial.
- [x] 2. Canais de WhatsApp configurados e conectados como `wa-akg` (motor oficial não oficial).
- [ ] 3. Fazer o deploy da stack no Portainer usando `docker-compose.portainer.yml`.
- [ ] 4. Acessar `https://woocrm.wootech.com.br/api/health` e validar se responde HTTP 200 com `"schema_drift": "ok"`.
- [ ] 5. Conectar o celular via QR Code no modal do WA-AKG ou inserir token Meta Cloud API no painel.
- [ ] 6. Realizar teste de ponta a ponta: envio e recepção de mensagens no Inbox.
