# 02 - MATRIZ DE GAPS DAS 51 TELAS OBRIGATÓRIAS (WOOTECH CRM)

**Legenda de Classificação:**
- **EXISTENTE:** Funcionalidade já implementada no WACRM; requer apenas harmonização de design system e rótulos pt-BR.
- **ADAPTAR:** Telas com base sólida no WACRM que necessitam de novos filtros, escopos, métricas ou permissões.
- **CRIAR:** Módulos novos de produto a serem implementados de forma desacoplada e modular.
- **BLOQUEADA:** Nenhuma tela está bloqueada; telas experimentais (como WhatsApp Calling) são implementadas sob feature flag e desacopladas de SIP homologado.

---

## 1. Mega Admin (Operador SaaS) — 12 Telas

| Código | Nome da Tela | Status | Justificativa e Ação |
|---|---|---|---|
| **MA-01** | Dashboard Global | **CRIAR** | Visão consolidada SaaS: MRR, tenants ativos, revendedores, consumo global de IA e infraestrutura. |
| **MA-02** | Gestão de Empresas (Tenants) | **CRIAR** | Listagem, provisionamento, suspensão, reativação, limites de franquia e auditoria de acesso. |
| **MA-03** | Gestão de Revendedores | **CRIAR** | Cadastro de parceiros White Label, domínios autorizados, quotas e comissionamento. |
| **MA-04** | Catálogo de Planos SaaS | **CRIAR** | Definição de planos (assentos, canais, minutos de telefonia, tokens de IA, limites de armazenamento). |
| **MA-05** | Assinaturas e Cobranças | **CRIAR** | Monitoramento de faturas, inadimplência, upgrades e histórico financeiro de tenants/revendas. |
| **MA-06** | Infraestrutura e Saúde | **CRIAR** | Métricas de workers de webhook, filas, latência de banco e status de microserviços. |
| **MA-07** | Conexões WhatsApp Globais | **CRIAR** | Monitoramento de instâncias WABA oficiais e conectores Whatsmeow, alertas de desconexão. |
| **MA-08** | Telefonia Global & Gateways | **CRIAR** | Status dos troncos SIP, Gateways WebRTC, canais simultâneos alocados e taxas de erro. |
| **MA-09** | IA & Consumo de Modelos | **CRIAR** | Telemetria agregada de tokens (OpenAI, Anthropic, Gemini, Groq), custos e quotas por tenant. |
| **MA-10** | Segurança e Auditoria Global | **CRIAR** | Logs de autenticação, sessões ativas de administradores, trilha imutável de eventos e MFA. |
| **MA-11** | Suporte Interno ao Cliente | **CRIAR** | Tickets de chamados abertos por empresas e revendas, fluxo de "Impersonate / Acesso Temporário" auditado. |
| **MA-12** | Configurações Globais | **CRIAR** | Feature flags do sistema, parâmetros de rate limit, chaves mestras e branding Wootech. |

---

## 2. Revenda White Label — 9 Telas

| Código | Nome da Tela | Status | Justificativa e Ação |
|---|---|---|---|
| **RV-01** | Dashboard da Revenda | **CRIAR** | Visão agregada de clientes da revenda, faturamento recorrente, alertas de consumo. |
| **RV-02** | Empresas Clientes | **CRIAR** | CRUD de tenants vinculados ao `reseller_id`, atribuição de planos e bloqueio de clientes inadimplentes. |
| **RV-03** | Planos Próprios da Revenda | **CRIAR** | Precificação customizada dos planos da revenda dentro da margem de recursos adquiridos. |
| **RV-04** | Marca White Label | **CRIAR** | Upload de logotipo, favicon, paleta de cores (CSS variables), domínio customizado (CNAME) e preview. |
| **RV-05** | Assinaturas dos Clientes | **CRIAR** | Gestão de cobrança local para os clientes finais da revenda. |
| **RV-06** | Consumo e Métricas | **CRIAR** | Painel de controle de minutos VoIP, mensagens disparadas e tokens de IA dos clientes da revenda. |
| **RV-07** | Equipe da Revenda | **CRIAR** | Gestão de operadores da revenda (admins de suporte, comerciais). |
| **RV-08** | Central de Suporte da Revenda | **CRIAR** | Gestão de tickets abertos pelos clientes finais para a revenda. |
| **RV-09** | Configurações da Revenda | **CRIAR** | Integração de gateways de pagamento próprios da revenda e parâmetros de e-mail SMTP transacional. |

---

## 3. Admin da Empresa — 14 Telas

| Código | Nome da Tela | Status | Justificativa e Ação |
|---|---|---|---|
| **AD-01** | Dashboard da Empresa | **ADAPTAR** | Base existente em `/dashboard`. Expandir com metas, SLA de atendimento e métricas de telefonia. |
| **AD-02** | Inbox Omnichannel | **ADAPTAR** | Base existente em `/inbox`. Expandir com abas de tickets, transferências de filas e histórico de chamadas. |
| **AD-03** | CRM (Contatos e Negócios) | **ADAPTAR** | Base em `/contacts` e `/pipelines`. Unificar ficha 360º de cliente e catálogo de produtos. |
| **AD-04** | Telefonia & Ramais | **CRIAR** | Gestão de números DID, ramais SIP, gravação de chamadas e roteamento para operadores. |
| **AD-05** | Discadora & Campanhas | **CRIAR** | Importação de listas de discagem, regras de tentativas, horários permitidos e campanhas progressivas. |
| **AD-06** | Agentes de IA | **ADAPTAR** | Base em `/agents`. Expandir com seleção de modelos múltiplos, ferramentas de sistema e histórico de versões. |
| **AD-07** | Automações & Fluxos | **ADAPTAR** | Base sólida em `/automations` e `/flows`. Integrar gatilhos de chamadas e webhooks externos. |
| **AD-08** | Departamentos & Filas | **CRIAR** | Criação de setores (Vendas, Suporte, Financeiro), regras de distribuição round-robin e horários de atendimento. |
| **AD-09** | Equipes e Permissões | **ADAPTAR** | Base em `/settings` (aba membros). Expandir para alocação em departamentos, escalas e pausas. |
| **AD-10** | Gestão de Canais | **ADAPTAR** | Base em `/settings` (WhatsApp oficial). Adicionar suporte a adaptadores adicionais e SIP. |
| **AD-11** | Base de Conhecimento RAG | **ADAPTAR** | Base em `/agents` (aba knowledge). Adicionar importação de URLs, PDFs e permissões de documentos. |
| **AD-12** | Relatórios Analíticos | **CRIAR** | Relatórios detalhados: TMA, TME, produtividade por atendente, taxa de conversão do CRM e SLA. |
| **AD-13** | Integrações & Webhooks | **ADAPTAR** | Base em `/settings` (API keys e Webhook endpoints). Adicionar documentação interativa e logs de entrega. |
| **AD-14** | Configurações da Empresa | **ADAPTAR** | Base em `/settings`. Adicionar parâmetros LGPD (termo de consentimento, retenção e expurgo de dados). |

---

## 4. Supervisor — 9 Telas

| Código | Nome da Tela | Status | Justificativa e Ação |
|---|---|---|---|
| **SU-01** | Dashboard em Tempo Real | **CRIAR** | Painel operacional ao vivo: atendimentos em andamento, chamadas ativas e operadores logados. |
| **SU-02** | Monitor de Filas & SLA | **CRIAR** | Visão das filas por departamento, tempo médio de espera e alertas sonoros/visuais de estouro de SLA. |
| **SU-03** | Gestão de Atendimentos | **CRIAR** | Painel para redistribuição de conversas entre atendentes, transbordo manual e intervenção de supervisor. |
| **SU-04** | Monitor de Chamadas | **CRIAR** | Acompanhamento de chamadas em tempo real (escuta/whisper quando suportado por SIP, encerramento). |
| **SU-05** | Gestão da Equipe & Presença | **CRIAR** | Status em tempo real dos atendentes (disponível, em chamada, em pausa almoço/banheiro/treinamento). |
| **SU-06** | Gestão da Discadora | **CRIAR** | Acompanhamento do progresso das campanhas de discagem, produtividade e taxa de contato efetivo. |
| **SU-07** | Qualidade & Auditoria | **CRIAR** | Avaliação amostral de atendimentos gravados ou conversas finalizadas com formulário de nota/feedback. |
| **SU-08** | Relatórios do Setor | **CRIAR** | Consolidação de métricas da equipe sob supervisão com exportação CSV/PDF. |
| **SU-09** | Central de Alertas | **CRIAR** | Notificações críticas de violação de metas operacionais e falhas de canais. |

---

## 5. Atendente (Operador) — 7 Telas

| Código | Nome da Tela | Status | Justificativa e Ação |
|---|---|---|---|
| **AT-01** | Minha Central de Trabalho | **CRIAR** | Painel pessoal com contatos atribuídos, tarefas do dia, agenda de retornos e controle de pausas. |
| **AT-02** | Inbox do Atendente | **ADAPTAR** | Base em `/inbox` com filtro travado nas conversas atribuídas ao usuário ou em triagem direta. |
| **AT-03** | Softphone Persistente | **CRIAR** | Painel flutuante/dock global com teclado numérico, controle de chamada (atender, encerrar, mutar, transferir) e classificação de desfecho. |
| **AT-04** | Meus Contatos | **ADAPTAR** | Base em `/contacts` filtrada para a carteira de clientes atribuída ao operador. |
| **AT-05** | Meus Negócios (Kanban) | **ADAPTAR** | Base em `/pipelines` filtrada para oportunidades sob responsabilidade do atendente. |
| **AT-06** | Minha Discadora | **CRIAR** | Interface simplificada de execução de discagem: próximo lead, script guiado, registro rápido de resultado. |
| **AT-07** | Copiloto / Assistente IA | **CRIAR** | Widget integrado à barra lateral do chat para sugestão de respostas, resumo de histórico longo e busca na base de conhecimento. |

---

## Resumo Quantitativo
- **Total de Telas:** 51
- **Existente / Adaptar Imediato:** 14 telas (acelerador chave do projeto)
- **Criar (Novos Módulos Especializados):** 37 telas (Mega Admin, Revenda, Telefonia/Discadora, Supervisor e Central do Atendente)
- **Bloqueadas:** 0

