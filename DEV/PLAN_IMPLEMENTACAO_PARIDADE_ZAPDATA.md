# Plano de implementação — paridade funcional com a ZapData

Atualizado em 2026-11-28. Este plano transforma a análise do catálogo público da ZapData em um programa de evolução do WACRM/Woodesk. O objetivo é atingir paridade funcional nas áreas identificadas, mantendo o WACRM como núcleo de CRM, atendimento, IA, funis, SaaS, revenda e white label.

## 1. Objetivo e regra arquitetural

Implementar no painel do WACRM as funções encontradas na ZapData:

- canais: Telegram e Messenger;
- construtor: randomizador, redirect, blocos avulsos, clonagem/compartilhamento e simulador;
- CRM e campanhas: exportação, notificações de equipe, atribuição automática, grupos e campanhas;
- marketing: UTMs, Pixel Meta, Pixel TikTok, eventos e atribuição até venda;
- integrações: Kirvano, Cakto, Braip, Payt, Logzz e UTMify;
- IA: condição por intenção, tradução, voz e geração multimídia;
- vendas: Pix, checkout, upsell, afiliados e meios internacionais;
- operações: permissões, proxy, app de notificações e observabilidade.

Princípios:

1. Cada recurso precisa aparecer em um painel lateral navegável e ter rota protegida, estado vazio, loading, erro, auditoria e permissão.
2. O domínio permanece multi-tenant: toda tabela leva `account_id` e toda leitura/escrita passa por RLS e autorização do servidor.
3. Provedores externos entram atrás de interfaces internas, com webhooks idempotentes, retries e logs.
4. APIs oficiais da Meta e do Telegram são o caminho de produção. Motores QR/Baileys/WhatsApp Web ficam isolados e nunca são apresentados como equivalentes à API oficial.
5. Não importar um CRM externo inteiro. Reutilizar apenas motores de canal, workflow e pagamento quando a licença e o custo permitirem.

## 2. Navegação lateral alvo

Adicionar ou reorganizar os grupos da navegação principal em `src/components/layout/*` ou no componente que atualmente renderiza a shell do dashboard:

```text
Visão geral
Atendimento
  Inbox
  Grupos
  Respostas rápidas
  Blocos avulsos
Canais
  WhatsApp
  Telegram
  Messenger
  Widget web
  Conexões e proxies
Automações
  Fluxos
  Automações de eventos
  Simulador
  Templates e compartilhados
CRM
  Contatos
  Leads / Kanban
  Tarefas
  Exportações
Campanhas
  Broadcasts
  Campanhas oficiais
  Aquecimento [desativado por padrão]
Marketing e atribuição
  UTMs
  Pixels e eventos
  Campanhas ADS
  Relatórios de conversão
Integrações
  Webhooks
  Checkout e pagamentos
  Afiliados
  Catálogo de conectores
IA
  Agentes
  Base de conhecimento
  IA Studio
Configurações
  Equipe e permissões
  Billing
  Auditoria
  Saúde dos provedores
```

Cada grupo deve ser feature-flagged por plano, papel e provedor. O painel lateral não deve mostrar funções indisponíveis como se estivessem prontas; recursos beta devem ter badge `Beta` e recursos bloqueados devem explicar a dependência.

## 3. Fases de implementação

### Fase 0 — Fundação e contratos

Arquivos/áreas: `src/app/(dashboard)`, `src/components`, `src/lib`, `supabase/migrations`, `src/proxy.ts`, `src/lib/saas/*`.

Entregas:

- mapa definitivo da sidebar, permissões e feature flags;
- tabela de capacidades por conta/provedor;
- padrão de `provider registry`, `webhook_events`, `integration_connections`, `outbox_events`, `retry_attempts` e `audit_log`;
- contrato comum para contatos, mensagens, eventos de marketing, campanhas e pagamentos;
- idempotency key para todo webhook e ação de envio;
- limites por plano para mensagens, contatos, campanhas, eventos e armazenamento;
- dashboard de saúde dos provedores e logs por integração.

Aceite: nenhuma funcionalidade nova pode ser acessada sem conta, papel e feature flag; reprocessar o mesmo webhook não cria mensagens, negócios ou cobranças duplicadas.

### Fase 1 — Paridade de fluxo e produtividade

Arquivos-base: `src/components/flows/*`, `src/lib/flows/*`, `src/app/api/flows/*`, `src/components/inbox/*`.

Entregas:

- bloco Randomizador com distribuição ponderada, seed por execução e registro do caminho;
- bloco Redirect para roteamento entre canais/conexões;
- bloco Condição por IA com schema estrito, fallback e limite de custo;
- bloco Aguardar resposta IA;
- blocos avulsos reutilizáveis no Inbox;
- clonagem, importação, exportação e compartilhamento de fluxos com versão;
- simulador com variáveis, timers simulados, mídia e visualização do caminho executado;
- notificação de equipe com contato, negócio, tags, origem e resumo da IA;
- respostas rápidas com mídia e variáveis.

Banco: `flow_versions`, `flow_assets`, `flow_shares`, `flow_runs`, `flow_run_nodes`, `flow_random_decisions`, `quick_reply_assets`, `team_notifications`.

Aceite: um fluxo pode ser clonado, compartilhado, testado no simulador e publicado sem alterar a versão em produção; cada execução mostra o caminho, o motivo da condição e o erro recuperável.

### Fase 2 — Telegram e Messenger

Arquivos-base: `src/lib/whatsapp/*` como referência de provider, `src/app/api/whatsapp/webhooks/*`, `src/components/settings/*`, `src/components/inbox/*`.

Entregas Telegram:

- conexão por Bot Token, webhook secreto, comandos, grupos, canais e mídia;
- envio/recebimento normalizado no Inbox;
- origem, chat ID, thread e mensagem citada;
- deep links com parâmetros de campanha e redirect WhatsApp ↔ Telegram.

Entregas Messenger:

- conexão de Página Meta, assinatura de webhook e envio/recebimento;
- normalização de usuário, página, anexos e respostas;
- consentimento, janela de atendimento e falhas do provedor.

Banco: `channel_connections`, `channel_identities`, `channel_threads`, `channel_messages`, `channel_webhook_events`.

Aceite: uma conversa de Telegram ou Messenger aparece no mesmo Inbox, conserva o canal, permite assumir/transferir para humano e pode acionar fluxo/IA sem quebrar o histórico do WhatsApp.

### Fase 3 — CRM operacional e campanhas

Arquivos-base: `src/app/(dashboard)/pipelines`, `src/components/pipelines`, `src/app/(dashboard)/broadcasts`, `src/lib/broadcast-*`, `src/components/contacts`.

Entregas:

- exportação de contatos, leads, negócios e eventos para CSV/XLSX;
- distribuição round-robin por equipe, fila, horário e capacidade;
- SLA, horário comercial, alertas de primeira resposta e tarefas atrasadas;
- grupos WhatsApp com filtros, metadados, membros e fluxos específicos;
- campanhas oficiais com templates Meta, importação de CSV, mapeamento de variáveis e acompanhamento;
- aquecimento/maturador somente como módulo opt-in, com avisos de risco, limites e bloqueio de disparo agressivo;
- painel de campanha com enviados, entregues, lidos, respostas, conversões e falhas.

Banco: `teams`, `team_memberships`, `routing_rules`, `assignment_events`, `sla_policies`, `sla_events`, `exports`, `group_chats`, `campaigns`, `campaign_events`.

Aceite: nenhum lead novo fica sem regra de distribuição; exportações respeitam filtros e tenant; campanhas pausam e retomam sem duplicar destinatários.

### Fase 4 — Rastreamento e atribuição

Arquivos-base: `src/app/api/v1/*`, `src/app/api/engine/webhook`, `src/lib/contacts`, `src/lib/deals`, componentes de dashboard e relatórios.

Entregas:

- captura de `utm_source`, `utm_medium`, `utm_campaign`, `utm_content`, `utm_term`, `fbclid` e `ttclid`;
- links rastreáveis e redirecionamento por canal;
- Pixel Meta/CAPI, TikTok Events API e eventos server-side;
- eventos `Lead`, `Contact`, `QualifiedLead`, `Purchase`, `Refund` e `MessageReply`;
- atribuição first-touch, last-touch e position-based;
- reconciliação de evento com contato, deal, campanha e pagamento;
- tela `Marketing e atribuição` com funil, custo, receita e eventos pendentes.

Banco: `tracking_links`, `attribution_touches`, `marketing_events`, `pixel_connections`, `conversion_events`, `attribution_models`.

Aceite: um clique em link rastreável pode ser relacionado a um contato e, quando houver compra, o relatório mostra origem e modelo de atribuição; eventos repetidos não são enviados duas vezes.

### Fase 5 — Catálogo de integrações comerciais

Arquivos-base: `src/app/api/v1/webhooks`, `src/lib/engine/webhook-receiver.ts`, `src/lib/n8n`, `src/components/settings`.

Implementar adapters para Kirvano, Cakto, Braip, Payt, Logzz e UTMify com o mesmo contrato:

- credencial criptografada;
- seleção de eventos;
- URL de webhook assinada;
- botão de teste;
- histórico de recebimentos;
- mapeamento de produto, cliente, pedido e status;
- seleção do fluxo/ação de destino;
- retries, dead-letter e reprocessamento;
- documentação gerada na própria tela.

Aceite: cada conector recebe evento de teste, valida assinatura, cria/atualiza contato e negócio de modo idempotente e expõe as variáveis no fluxo.

### Fase 6 — Pagamentos, checkout e afiliados

Arquivos-base: `src/lib/payments`, `src/app/api/payments`, `src/app/(dashboard)/platform/payment-connections`, `src/lib/saas/gateway.ts`.

Entregas:

- produção com AbacatePay e/ou Stripe/Asaas atrás de adapters;
- checkout hospedado, Pix, cartão, boleto conforme provedor;
- order bump, upsell, cupons, página pós-compra e pixels;
- pagamentos internacionais via providers somente após validação comercial;
- componente `Venda aprovada` para iniciar fluxo;
- afiliados, links individuais, comissão, atribuição e fluxo de bônus;
- conciliação, reembolso, chargeback e auditoria.

Aceite: criação, aprovação, cancelamento, reembolso e webhook duplicado mantêm estados consistentes; o CRM recebe o evento de compra e o fluxo de pós-venda é disparado uma vez.

### Fase 7 — IA Studio, tradução e voz

Arquivos-base: `src/lib/ai/providers`, `src/lib/voice`, `src/components/agents`, `src/app/api/ai`.

Entregas:

- tradução de áudio, imagem e PDF;
- ElevenLabs/Voicebox com consentimento, perfis por conta e exclusão;
- geração de imagem, vídeo e música por provider pluggable;
- orçamento, créditos, limites e log de custo;
- fallback humano e mensagem de indisponibilidade explícita.

Aceite: cada geração registra provider, modelo, custo, latência, conta e status; falha externa não interrompe atendimento humano.

### Fase 8 — Hardening, observabilidade e lançamento

Entregas:

- RLS positiva/negativa para cada tabela nova;
- rotação e criptografia de tokens;
- rate limits por canal, tenant e IP;
- métricas de webhook, envio, conversão e custo;
- testes unitários, integração com providers simulados, E2E e teste de carga;
- migrações aditivas e rollback documentado;
- homologação com contas reais de Meta, Telegram, Messenger e pagamentos;
- documentação de operação, suporte e troubleshooting.

## 4. Repositórios e serviços recomendados

### Usar como motores ou referências

- [devlikeapro/waha](https://github.com/devlikeapro/waha) — motor REST para sessões WhatsApp, grupos, mídia e webhooks. O WACRM já está direcionado a WAHA; manter atrás de `WhatsAppProvider`. A documentação descreve múltiplos engines e API de grupos.
- [evolution-foundation/evolution-api](https://github.com/evolution-foundation/evolution-api) — alternativa para WhatsApp/Baileys e Cloud API, com integrações Typebot, Chatwoot, OpenAI, filas e storage. Usar apenas como provider opcional, não como núcleo do CRM.
- [chatwoot/chatwoot](https://github.com/chatwoot/chatwoot) — referência ou serviço separado para omnichannel. É útil para estudar conectores WhatsApp, Telegram, Messenger, Instagram, e-mail e widget; não recomendo incorporá-lo ao WACRM por duplicar Inbox, usuários, permissões e dados.
- [baptisteArno/typebot.io](https://github.com/baptisteArno/typebot.io) — referência/engine de funis. Atenção: o projeto usa Functional Source License, portanto a licença precisa ser validada antes de distribuição comercial ou oferta concorrente.
- [n8n-io/n8n](https://github.com/n8n-io/n8n) — orquestração externa para conectores de longa cauda e integrações que não merecem adapter nativo inicialmente. O WACRM já possui integração n8n.

### Não usar como backend principal

- forks desconhecidos de WhatsApp Web/Baileys;
- repositórios sem licença clara, releases ou histórico de manutenção;
- projetos de “maturação” que prometem evitar bloqueios;
- Chatwoot ou Typebot como banco de dados autoritativo do WACRM;
- qualquer repositório que exija copiar credenciais de clientes para um serviço não auditado.

### Estratégia de escolha

1. Provider oficial primeiro: Meta Cloud API, Telegram Bot API, Messenger Graph API e APIs oficiais de pagamento.
2. Motor open source somente para canal que não tenha alternativa oficial ou para ambiente self-hosted controlado.
3. Antes de adoção: licença, atividade dos commits, advisories, dependências, Docker, persistência, webhooks, isolamento e plano de saída.
4. Criar um adapter interno antes de instalar o repositório; o restante do sistema nunca importa SDK do provider diretamente.

## 5. Critérios globais de conclusão

- Todas as funções possuem entrada na sidebar, rota, permissão, traduções, estado vazio, erro, loading e documentação.
- Todas as tabelas novas têm `account_id`, RLS, índice de consulta e teste de isolamento entre duas contas.
- Todos os webhooks são autenticados, idempotentes, observáveis e reprocessáveis.
- Todos os envios possuem rate limit, status persistido e retry seguro.
- `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` e os testes do `mcp-server` permanecem verdes.
- Homologação cobre duas contas, dois canais, dois usuários com papéis diferentes, falha de provider, duplicação de webhook e recuperação após reinício.

## 6. Ordem recomendada de execução

1. Fase 0 e Fase 1: maior retorno com menor dependência externa.
2. Fase 2: Telegram antes de Messenger, por combinar com redirect e rastreamento.
3. Fase 3 e Fase 4: transformar o produto em plataforma de operação e atribuição.
4. Fase 5: conectores comerciais usando o contrato de webhook.
5. Fase 6: pagamentos e afiliados, depois de eventos e atribuição estáveis.
6. Fase 7: IA multimídia e voz com controle de custo.
7. Fase 8: gates de produção e lançamento por feature flag.

O maturador/aquecedor deve permanecer fora do caminho crítico. Se for implementado, deve ser um módulo isolado, opt-in, com limites e avisos explícitos de risco; não deve ser usado como argumento de segurança contra bloqueios do WhatsApp.
