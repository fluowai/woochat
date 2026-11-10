# 01 - INVENTÁRIO FUNCIONAL DETALHADO (WACRM -> WOOTECH CRM)

**Data:** 09/11/2026  
**Status:** Mapeamento 100% verificado por arquivo e rota real

---

## 1. Rotas Web Existentes (Frontend Next.js App Router)

| Rota | Arquivo Fonte | Função Atual no WACRM | Status para Wootech CRM |
|---|---|---|---|
| `/` | `src/app/page.tsx` | Redirecionamento de landing/auth | Manter / Brand Wootech |
| `/(auth)/login` | `src/app/(auth)/login/page.tsx` | Autenticação Supabase | Adaptar: suporte a White Label e 5 papéis |
| `/(auth)/signup` | `src/app/(auth)/signup/page.tsx` | Criação de conta e tenant inicial | Adaptar: convites e planos |
| `/(auth)/forgot-password` | `src/app/(auth)/forgot-password/page.tsx` | Recuperação de senha | Manter / Brand Wootech |
| `/(auth)/reset-password` | `src/app/(auth)/reset-password/page.tsx` | Redefinição de credencial | Manter |
| `/join` | `src/app/join/page.tsx` | Aceite de convite de membro (`account_invitations`) | Manter / Adaptar |
| `/dashboard` | `src/app/(dashboard)/dashboard/page.tsx` | Métricas gerais de atendimento e contatos | Mapeado para **AD-01** (Dashboard da Empresa) |
| `/inbox` | `src/app/(dashboard)/inbox/page.tsx` | Caixa de entrada WhatsApp oficial, chat, notas, tags | Mapeado para **AD-02 / AT-02** (Inbox Omnichannel) |
| `/contacts` | `src/app/(dashboard)/contacts/page.tsx` | Gestão de contatos, campos extras, filtros e tags | Mapeado para **AD-03 / AT-04** (CRM Contatos) |
| `/pipelines` | `src/app/(dashboard)/pipelines/page.tsx` | Kanban de oportunidades e negócios | Mapeado para **AD-03 / AT-05** (CRM Negócios) |
| `/automations` | `src/app/(dashboard)/automations/page.tsx` | Construtor de automações lógicas (trigger -> actions) | Mapeado para **AD-07** (Automações) |
| `/flows` | `src/app/(dashboard)/flows/page.tsx` | Editor visual de fluxos de mensagens (@xyflow) | Mapeado para **AD-07** (Fluxos Avançados) |
| `/agents` | `src/app/(dashboard)/agents/page.tsx` | Configuração de IA, base de conhecimento, playground | Mapeado para **AD-06 / AD-11** (Agentes IA e Conhecimento) |
| `/broadcasts` | `src/app/(dashboard)/broadcasts/page.tsx` | Disparos oficiais de templates em massa | Mapeado para **AD-10 / Módulo Broadcast** |
| `/notifications` | `src/app/(dashboard)/notifications/page.tsx` | Central de alertas e notificações do sistema | Interface Transversal |
| `/settings` | `src/app/(dashboard)/settings/page.tsx` | Configurações gerais (número, membros, webhooks, tags) | Mapeado para **AD-09, AD-10, AD-13, AD-14** |

---

## 2. Rotas de API Existentes (`src/app/api/`)

### 2.1. Conta e Membros
- `POST/GET /api/account`: Metadados da conta ativa.
- `GET/POST /api/account/members`: Gestão de membros e papéis da conta.
- `DELETE /api/account/members/[userId]`: Remoção de membro.
- `GET/POST /api/account/invitations`: Criação e listagem de links de convite.
- `POST /api/account/transfer-ownership`: Transferência de propriedade de conta.
- `GET/POST/DELETE /api/account/api-keys`: Emissão de chaves de API restritas.

### 2.2. WhatsApp Meta Cloud API Oficial
- `GET/POST /api/whatsapp/webhook`: Recebimento e processamento de webhooks da Meta (mensagens de texto, áudio, imagem, vídeo, reações, status de entrega `sent`, `delivered`, `read`, `failed`).
- `POST /api/whatsapp/send`: Envio de mensagens ativas e respostas operacionais.
- `GET/POST /api/whatsapp/config`: Configuração de WABA, Phone Number ID e token Meta.
- `GET /api/whatsapp/templates`: Sincronização de templates oficiais da Meta.
- `POST /api/whatsapp/templates/submit`: Envio de novo template para aprovação na Meta.
- `POST /api/whatsapp/broadcast`: Execução e agendamento de campanhas de template.
- `GET /api/whatsapp/media/[mediaId]`: Download seguro e espelhamento de mídias de chat no storage.

### 2.3. Inteligência Artificial
- `POST /api/ai/autoreply`: Motor de resposta autônoma por IA com análise de contexto de chat.
- `GET/POST/DELETE /api/ai/knowledge`: Ingestão, chunking e indexação vetorial com pgvector.
- `POST /api/ai/playground`: Ambiente de teste e depuração de prompts de agentes.
- `GET /api/ai/usage`: Telemetria de tokens consumidos por conta.

### 2.4. Automações e Fluxos
- `GET/POST /api/automations`: CRUD de automações.
- `POST /api/automations/[id]/duplicate`: Duplicação de árvores lógicas.
- `GET/POST /api/flows`: CRUD de fluxos visuais.
- `POST /api/flows/[id]/duplicate`: Duplicação de fluxos.

### 2.5. Webhooks de Saída e Notificações
- `GET/POST/DELETE /api/v1/webhooks`: Inscrição de webhooks para eventos do CRM (novo lead, mensagem recebida, mudança de estágio).
- `GET/POST /api/v1/contacts`: API pública para integração com sistemas externos.

---

## 3. Componentes de UI Chave (`src/components/`)
- `layout/sidebar.tsx`: Menu lateral de navegação com badges dinâmicos de mensagens e notificações.
- `layout/header.tsx`: Barra superior com dados de perfil, status e atalhos.
- `inbox/`: Chat interativo completo, lista de conversas, gravador de áudio Opus, visualizador de mídias, envio de templates e notas internas.
- `pipelines/`: Quadro Kanban com suporte a drag-and-drop (`@dnd-kit`), modais de criação e movimentação de negócios.
- `contacts/`: Tabela com paginação, busca, filtros de tags e campos customizados, importação CSV.
- `automations/`: Renderizador de nós de árvore e lógica de automação condicional.
- `flows/`: Editor de tela cheia usando `@xyflow/react`.
- `agents/`: Configuração de parâmetros de IA (temperatura, modelo, prompt de sistema) e catálogo de documentos.
- `settings/`: Abas de configuração de canal WhatsApp, membros da equipe, chaves de API, webhooks e etiquetas.

---

## 4. Oportunidades Imediatas de Reuso
1. O chat de WhatsApp existente é rápido, confiável e possui excelente tratamento de concorrência e webhooks.
2. O sistema de Kanban já trata estados de vendas e negociação com dados em tempo real.
3. O editor de fluxos e regras atende perfeitamente ao núcleo de automações empresariais.
4. A base vetorial em PostgreSQL (pgvector) já fornece o alicerce para RAG dos Agentes de IA.

