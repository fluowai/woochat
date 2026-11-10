# BACKLOG TÉCNICO DE DESENVOLVIMENTO — PLATAFORMA WOOTECH

**Objetivo:** Especificar cada funcionalidade a ser desenvolvida com ID único, prioridade, dependências, descrição técnica detalhada, critérios de aceite estritos e esforço estimado em horas de engenharia.

---

## ÉPICO 1: GESTÃO DE CREDENCIAIS POR TENANT NO FRONTEND (MANDATÓRIO)

### [INT-001] Cadastro de Credenciais e Variáveis por Tenant na Interface
- **Prioridade:** CRÍTICA
- **Dependências:** Nenhuma
- **Esforço Estimado:** 14 horas
- **Descrição:** Criar tela em `/settings/integrations` permitindo ao Administrador da empresa cadastrar individualmente suas próprias chaves de API (Google Places, Provedor CNPJ, Provedores de IA: OpenAI/Gemini/Groq, Credenciais de E-mail SMTP/IMAP). Os dados sensíveis devem ser salvos com criptografia AES-256 no banco e nunca expostos em texto claro no frontend.
- **Critérios de Aceite:**
  1. Apenas usuários com `account_role IN ('owner', 'admin')` podem visualizar e alterar as chaves.
  2. O valor de chaves secretas é mascarado após o salvamento (`sk-proj-****`).
  3. Cada empresa possui seu próprio registro isolado; uma alteração na Conta A não afeta a Conta B.
  4. Botão "Testar Credencial" valida o token contra a API de destino antes de persistir.

---

## ÉPICO 2: PROSPECÇÃO ATIVA B2B & GERAÇÃO DE LEADS

### [PROSP-001] Pesquisa de Empresas por Localidade e Nicho (Google Maps / Places)
- **Prioridade:** CRÍTICA
- **Dependências:** [INT-001]
- **Esforço Estimado:** 20 horas
- **Descrição:** Implementar formulário em `/prospecting/search` para pesquisar empresas locais informando termo-chave (ex: "Clínicas Médicas"), cidade, estado e raio em km. O backend consome a chave do Google Maps cadastrada pela empresa e captura Nome Fantasia, Endereço completo, Telefone, Website, Avaliação e Categoria.
- **Critérios de Aceite:**
  1. Permite paginar ou carregar lotes de até 60 empresas por busca.
  2. Tabela exibe lista com checkboxes de seleção individual e seleção em lote.
  3. Detecção de duplicidade: empresas já cadastradas na conta exibem badge "Já no CRM" e são desmarcadas por padrão.
  4. Ação "Importar Selecionados" cria as empresas na tabela `companies` e os contatos na tabela `contacts`.

### [PROSP-002] Enriquecimento Cadastral e Consulta de CNPJ (Receita Federal / QSA)
- **Prioridade:** CRÍTICA
- **Dependências:** [PROSP-001]
- **Esforço Estimado:** 18 horas
- **Descrição:** Integrar serviço de consulta automática de CNPJ com fallback gratuito (BrasilAPI / Minha Receita) e suporte a provedores comerciais cadastrados pelo tenant. Extrai Razão Social, CNAE Primário, CNAEs Secundários, Porte, Natureza Jurídica, Data de Fundação, Situação Cadastral, Capital Social e Quadro de Sócios e Administradores (QSA).
- **Critérios de Aceite:**
  1. Cache inteligente em PostgreSQL: se um CNPJ já foi consultado nos últimos 30 dias na base, reutiliza os dados sem gastar nova chamada de API.
  2. Identificação de decisores: os sócios com qualificação de Diretor, Sócio-Administrador ou Presidente são destacados na visualização.
  3. Filtro automático de situação: empresas com status "Baixada", "Inapta" ou "Suspensa" recebem aviso visual de desqualificação.

### [PROSP-003] Suporte à Importação de Planilhas Excel (.XLSX)
- **Prioridade:** ALTA
- **Dependências:** Nenhuma
- **Esforço Estimado:** 8 horas
- **Descrição:** Atualizar o modal de importação existente (`src/components/contacts/import-modal.tsx`) adicionando suporte completo a arquivos binários `.xlsx` via biblioteca `xlsx`, com tela de mapeamento dinâmico (Coluna da Planilha -> Campo do Contato: Nome, Telefone, E-mail, Empresa, CNPJ, Tags).
- **Critérios de Aceite:**
  1. O usuário pode arrastar ou selecionar arquivos `.xlsx` e `.csv`.
  2. Pré-visualização das 5 primeiras linhas da planilha na interface.
  3. Deduplicação automática por telefone e por e-mail com relatório pós-importação (Total importados, duplicados ignorados, erros).

---

## ÉPICO 3: ICP, PERSONA E QUALIFICAÇÃO COM IA

### [ICP-001] Mecanismo de Configuração de ICP e Critérios de Corte
- **Prioridade:** CRÍTICA
- **Dependências:** [INT-001]
- **Esforço Estimado:** 16 horas
- **Descrição:** Criar página `/icp` permitindo ao usuário definir o perfil ideal de cliente de sua empresa: Segmentos/CNAEs desejados, Porte (ME, EPP, Médio, Grande), Faixas de faturamento, Localização geográfica aceita, Critérios positivos, Critérios negativos e Critérios de descarte imediato (ex: "Empresas com menos de 1 ano de fundação").
- **Critérios de Aceite:**
  1. Interface intuitiva com tags de inclusão e exclusão.
  2. Possibilidade de cadastrar múltiplos perfis de ICP por conta (ex: "ICP Enterprise" e "ICP PME").
  3. Persistência relacional na tabela `icp_definitions` com isolamento por RLS.

### [ICP-002] Motor de Avaliação com Score 0-100 e Resumo IA
- **Prioridade:** CRÍTICA
- **Dependências:** [ICP-001], [PROSP-002]
- **Esforço Estimado:** 22 horas
- **Descrição:** Desenvolver o motor que avalia cada empresa prospectada contra o ICP ativo. O sistema combina regras determinísticas (CNAE, Porte, Localização) com leitura semântica do website da empresa por LLM (usando o provedor cadastrado pelo tenant). Gera pontuação de 0 a 100, classificação A (Tier 1), B (Tier 2) ou C (Descarte) e um resumo textual de 2 parágrafos justificando o veredito.
- **Critérios de Aceite:**
  1. Score de 0 a 100 visível no card do contato e da empresa.
  2. A justificativa gerada pela IA nunca alucina dados cadastrais ausentes; se o dado não foi encontrado, afirma explicitamente "Dado não localizado".
  3. Suporte a execução em lote (ex: "Qualificar 50 empresas selecionadas").
  4. Permite ao usuário humano revisar e sobrepor manualmente a classificação da IA.

---

## ÉPICO 4: MOTOR DE CADÊNCIAS MULTICANAL (SALES CADENCES)

### [CAD-001] Construtor Visual e Editor de Etapas da Cadência
- **Prioridade:** CRÍTICA
- **Dependências:** Nenhuma
- **Esforço Estimado:** 26 horas
- **Descrição:** Desenvolver a interface e o modelo de dados de Cadências Comerciais em `/cadences`. Cada cadência é uma sequência ordenada de passos contendo: Canal (E-mail, WhatsApp, Tarefa LinkedIn, Tarefa Ligação), Intervalo de espera (ex: "Aguardar 2 dias úteis"), Template da mensagem e Horário de envio.
- **Critérios de Aceite:**
  1. Adicionar, editar, reordenar e remover etapas facilmente na UI.
  2. Suporte a variáveis dinâmicas no template: `{{primeiro_nome}}`, `{{empresa}}`, `{{cargo}}`, `{{cidade}}`.
  3. Validação de segurança: exige ao menos um intervalo entre disparos consecutivos para o mesmo lead.

### [CAD-002] Motor de Execução Assíncrono com Janelas e Throttling
- **Prioridade:** CRÍTICA
- **Dependências:** [CAD-001]
- **Esforço Estimado:** 24 horas
- **Descrição:** Desenvolver o worker assíncrono acionado pelo cron (`/api/cadences/cron`) que seleciona os contatos elegíveis para o próximo passo. Aplica janelas de horário comercial (Segunda a Sexta, 09h às 18h no fuso do lead) e limites diários de disparos com jitter aleatório para evitar detecção de spam.
- **Critérios de Aceite:**
  1. Nenhuma mensagem é disparada fora da janela de horário configurada.
  2. Registro detalhado de logs em `cadence_logs` com status (`sent`, `delivered`, `failed`, `skipped`).
  3. Tentativas de reenvio com backoff exponencial caso ocorra erro transitório de rede.

### [CAD-003] Interrupção Automática por Resposta ("Stop on Reply")
- **Prioridade:** CRÍTICA
- **Dependências:** [CAD-002]
- **Esforço Estimado:** 14 horas
- **Descrição:** Criar middleware que escuta o recebimento de mensagens inbound no WhatsApp (Meta / Whatsmeow) e no canal de E-mail. Ao detectar qualquer mensagem vinda de um lead cadastrado em cadência ativa, o status da inscrição é alterado para `responded` e todas as etapas futuras são canceladas imediatamente.
- **Critérios de Aceite:**
  1. Interrupção em tempo real no momento em que o webhook de recebimento é processado.
  2. O contato e o negócio no CRM são etiquetados com tag "Respondeu Prospecção".
  3. Notificação sonora e visual no Inbox para o vendedor responsável.

### [CAD-004] Canal de E-mail Outbound (SMTP / IMAP)
- **Prioridade:** ALTA
- **Dependências:** [INT-001]
- **Esforço Estimado:** 28 horas
- **Descrição:** Implementar serviço de envio de e-mails comerciais utilizando a conta de e-mail do vendedor (SMTP próprio com autenticação TLS/SSL) e sincronização IMAP de respostas.
- **Critérios de Aceite:**
  1. Disparo de e-mails em formato HTML e texto plano com suporte a cabeçalhos padrão (`Message-ID`, `In-Reply-To` para encadeamento em thread).
  2. Link de descadastro (Opt-out / LGPD) gerado automaticamente no rodapé do e-mail.
  3. Se o destinatário clicar em descadastro, é adicionado à lista de supressão da conta e nunca mais recebe e-mails daquela cadência.

---

## ÉPICO 5: AGENTE SDR IA & AGENDAMENTO DE REUNIÕES

### [SDR-001] Agente SDR Ativo com Qualificação BANT e Objeções
- **Prioridade:** ALTA
- **Dependências:** [INT-001]
- **Esforço Estimado:** 20 horas
- **Descrição:** Evoluir a inteligência do agente de IA para atuação como pré-vendedor ativo. Quando o lead responde à cadência, o SDR conversa contextualmente, verifica autoridade do contato, investiga necessidades atuais e responde objeções comuns (preço, já temos fornecedor, falta de tempo) com base na base de conhecimento da empresa.
- **Critérios de Aceite:**
  1. O agente conduz o diálogo com perguntas abertas e assertivas.
  2. O agente reconhece sinais de compra e oferece horários para demonstração.
  3. Se o lead demonstrar irritação ou solicitar falar com humano, o agente executa handoff imediato para o atendente.

### [SDR-002] Integração de Agendamento com Calendário
- **Prioridade:** ALTA
- **Dependências:** [SDR-001]
- **Esforço Estimado:** 16 horas
- **Descrição:** Integrar links de agendamento (Cal.com, Google Calendar, Calendly) cadastrados nas configurações do usuário. O agente SDR compartilha o link correto do vendedor atribuído pelo Round-Robin.
- **Critérios de Aceite:**
  1. O link correto do vendedor responsável é inserido na conversa.
  2. Quando a reunião é agendada, o negócio no Kanban é movido automaticamente para a etapa "Reunião Agendada" com data e hora registradas.

