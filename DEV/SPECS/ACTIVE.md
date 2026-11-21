# SPEC ATIVA — Woodesk Comercial

Status: **Todas as 6 Etapas do Roadmap codificadas, testadas e integradas.**
Atualizado: 2026-10-12.

## Objetivo

A rodada de correções da [auditoria funcional](../AUDITORIA_FUNCIONAL_WACRM_2026-11-20.md) inclui autorização do WooCalls por conta, resolução de revenda no servidor e retomada segura dos formulários públicos. A migração 088 deve preceder a publicação do app.

Transformar o fork `wacrm-main` no produto comercial **Woodesk Comercial** (Wootech):
CRM de atendimento, automação e vendas por WhatsApp com IA, operável em três
modalidades independentes — **SaaS direto**, **revenda normal** e **revenda
white label** — preservando a licença MIT e os avisos de copyright.

Primeiro segmento vertical: **imobiliárias** (8 etapas de funil comercial).

## Status de Execução por Etapa

1. **Diagnóstico**: Matriz do estado atual + arquitetura alvo + backlog priorizado. ✅
2. **Piloto funcional**: Marca Woodesk, provedor Meta Live, multi-canais, tarefas, segmento imobiliário, templates de automação (`real_estate_lead`, `real_estate_visit_reminder`, `real_estate_feedback`), IA de qualificação sem alucinação de imóvel (`qualification.ts`). ✅
3. **SaaS**: Migração 048 (`platform_members`, `plans`, `plan_limits`, `subscriptions`, `usage_counters`, `audit_log`), enforcement de limites no backend (`src/lib/saas/limits.ts`, `subscriptions.ts`, `audit.ts`), Mega Admin (`src/app/(dashboard)/platform/page.tsx`), adaptador de gateway sandbox. ✅
4. **Revenda**: Migração 049 (`resellers`, `reseller_members`, `accounts.reseller_id`), isolamento estrito via RLS, backend de revenda (`src/lib/resellers/resellers.ts`), Super Admin Portal (`src/app/(dashboard)/reseller/page.tsx`). ✅
5. **White label & Licenciamento**: Migração 050 (`licenses`, `brand_settings`), validador criptográfico de licenças offline com tolerância/grace period (`src/lib/licensing/validator.ts`), resolução dinâmica de marca (`src/lib/branding/resolver.ts`), Dockerfile e compose parametrizados com `NEXT_PUBLIC_BRAND_*`, template de stack Portainer (`docs/deployment-portainer.md`). ✅
6. **Integrações e Operação**: Guias de integração com n8n (`docs/integrations/n8n.md`) e Typebot (`docs/integrations/typebot.md`), healthcheck de produção (`/api/health`), padronização de pacotes para `woodesk-comercial`. ✅
7. **Agentes de IA Autônomos**: Engine nativo de tool calling em TypeScript (`src/lib/ai/tools.ts`), suporte multi-provedor de envio WhatsApp (WAHA QR Code + Meta Cloud API) em `src/lib/whatsapp/send-message.ts`, gancho inbound em tempo real no webhook do WAHA (`src/app/api/whatsapp/webhooks/waha/route.ts`), debounce buffer de 2.5s contra mensagens picadas (`src/lib/ai/auto-reply.ts`), injeção dinâmica de playbook SDR (BANT) e feedback visual de ações no Playground (`src/components/agents/ai-playground.tsx`). ✅
8. **Funis 100% Typebot + Conexão Dual (WAHA & Meta) + 6 Inovações**: Motor agnóstico a conexão (`meta-send.ts` + `wahaProvider`), webhook inbound WAHA integrado a fluxos (`waha/route.ts`), compatibilidade total de importação/exportação Typebot `.json` (`typebot-converter.ts`), inspetor de variáveis em tempo real no simulador (`bot-web-chat.tsx`), criação por IA Prompt-to-Funnel (`ai-generate/route.ts`), heatmap de drop-off por nó (`flow-canvas.tsx`), teste A/B (`ab_split`) e formulários Meta Flows (`meta_flow`). ✅
9. **Integração FreeLLM & Gestão de Créditos de Plataforma**: Mapeamento nativo dos 4 endpoints da API FreeLLM (`https://free.wootech.com.br/v1` — Chat `/v1/chat/completions`, Respostas `/v1/responses`, Mensagens `/v1/messages` Claude-compatible, Embeddings `/v1/embeddings` com model `auto`), roteamento transparente de todos os recursos de IA do sistema (Agentes SDR, Cadências, IA Copy, RAG Base de Conhecimento), e sistema de liberação/gestão de créditos pelo Mega Admin (`/platform/freellm` e `/platform/tenants`) permitindo contas utilizarem créditos alocados para agentes autônomos sem exigência de API Key privada. ✅
10. **Resolução de Timeout 504 no FreeLLM, Biblioteca de 24 Nichos & Gerador de Agentes com IA**: Resolução definitiva do erro 504 Gateway Timeout por meio de failover multi-modelo automático e execução baseada em prompt-action (1.4s - 1.8s). Criação da biblioteca oficial de 24 templates de alta conversão (12 Negócios Locais + 12 Infoprodutos), gerador de agentes com IA por nicho (`/api/ai/generate-agent`), migração `084_agent_presets.sql` e nova aba "Modelos & Nichos (24+)" no painel de agentes. ✅
11. **Radar CNPJ Receita Federal (Zero HD, Capital Social & Decisor)**: Prospecção ativa de empresas sem download da base bruta na VPS. Filtros por Capital Social Declarado, Sócio Decisor (QSA), CNAE e UF. Visualização stateless em memória e conversão direta para o funil comercial (`contacts` + `deals`) apenas mediante seleção do usuário. ✅
12. **Micro-Flows Webview para WAHA (Formulários Dinâmicos via Link)**: Solução completa para coleta estruturada de dados em canais WAHA (QR Code / WhatsApp Web) sem risco de banimento. Sessões temporárias com tokens `sec_...` e expiração de 24h na migração 087, suspensão atômica e retomada imediata do fluxo via WhatsApp ao submeter, APIs públicas protegidas, frontend webview mobile-first responsivo com máscaras e construtor visual de perguntas no Flow Builder. ✅
13. **Nomeação Personalizada de Agentes & Roteamento Multi-Instância WhatsApp**: Permite selecionar qualquer modelo (24+ templates ou gerado via IA), nomear o agente (ex: *"Dra. Beatriz - OdontoPrime"*), vincular à instância conectada de WhatsApp (ou Global) e salvar diretamente em "Meus Agentes". O motor de auto-reply detecta o canal da conversa e responde com a persona, prompt, pitch e objeções específicas daquela instância. Migração 089, rotas de presets sincronizadas e interface com badges de instâncias e controles. ✅

## Critérios de aceite (globais)

- Build, typecheck, lint e testes passam (100% verde). ✅
- Empresas e revendas isoladas via RLS; limites aplicados no servidor. ✅
- Ações administrativas bloqueadas sem permissão adequada. ✅
- Automações não duplicam envios; falha de IA ou licensing não interrompe atendimento humano. ✅
- Dockerfile, compose e Portainer documentados. ✅
- Agentes de IA respondem nativamente no WhatsApp tanto via WAHA quanto Meta, executando ações autônomas (agendar reunião, qualificar BANT, mover lead no funil, transferir para atendente) sem bibliotecas externas pesadas. ✅
- Funis executam com idêntica paridade tanto na API Oficial da Meta quanto na Não Oficial (WAHA), com fallback numérico amigável e resolução automática de opções. ✅
