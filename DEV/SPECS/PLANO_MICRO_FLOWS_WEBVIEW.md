# Plano de Implementação: Micro-Flows Webview para WAHA (Formulários Dinâmicos via Link Inteligente)

**Projeto**: WACRM / Woodesk Comercial  
**Status**: Planejamento Aprovado para Execução  
**Prioridade**: Alta  
**Autor**: Orquestrador (para o Maestro)

---

## 1. Visão Geral e Objetivo

Implementar a tecnologia de **Micro-Flows Webview** no WACRM para permitir que canais conectados via **WAHA (QR Code / WhatsApp Web)** coletem formulários interativos de alta conversão (qualificação de leads, agendamentos, onboarding, cadastro de dados e uploads de documentos) com experiência mobile nativa e sincronização em tempo real com o CRM e o WhatsApp.

```mermaid
sequenceDiagram
    autonumber
    actor Lead as Lead (WhatsApp Mobile)
    participant WAHA as Provedor WAHA (QR Code)
    participant Engine as Motor de Fluxos WACRM
    participant Webview as Webview Pública (/f/:token)
    participant DB as Banco Supabase (Contacts/Deals)

    Engine->>WAHA: Dispara mensagem com link mágico (/f/sec_9a8f...)
    WAHA->>Lead: Mensagem: "Olá! Preencha seus dados aqui: https://crm.com/f/sec_9a8f..."
    Note over Engine: Flow Run entra em pausa (waiting_form)
    Lead->>Webview: Clica no link e abre formulário mobile-first
    Webview->>Lead: Apresenta campos com validação, máscaras e branding
    Lead->>Webview: Preenche dados e clica em "Enviar"
    Webview->>DB: POST /api/flows/public/form/submit (Atualiza Contact / Deal / Tags)
    Webview->>Engine: Dispara resumeFlowRunAfterFormSubmit(sessionToken, answers)
    Webview-->>Lead: Tela de confirmação: "Dados recebidos! Volte para o WhatsApp"
    Engine->>WAHA: Dispara próxima mensagem do funil (Auto-advance)
    WAHA->>Lead: "Obrigado, Paulo! Confirmamos seu agendamento para amanhã."
```

---

## 2. Arquitetura da Solução

### 2.1. Modelagem de Dados (Migração `087_flow_form_sessions.sql`)
Criar uma tabela dedicada para orquestrar as sessões de formulário temporárias de forma segura, com expiração automática e isolamento multi-tenant:

```sql
CREATE TABLE IF NOT EXISTS flow_form_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  token TEXT UNIQUE NOT NULL,
  account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  flow_id UUID REFERENCES flows(id) ON DELETE CASCADE,
  flow_run_id UUID REFERENCES flow_runs(id) ON DELETE CASCADE,
  node_key TEXT NOT NULL,
  contact_id UUID REFERENCES contacts(id) ON DELETE CASCADE,
  conversation_id UUID REFERENCES conversations(id) ON DELETE CASCADE,
  title TEXT NOT NULL DEFAULT 'Formulário de Atendimento',
  description TEXT,
  submit_label TEXT NOT NULL DEFAULT 'Enviar Informações',
  schema JSONB NOT NULL DEFAULT '[]'::jsonb,
  answers JSONB DEFAULT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'submitted', 'expired')),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '24 hours'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  submitted_at TIMESTAMPTZ
);

CREATE INDEX idx_flow_form_sessions_token ON flow_form_sessions(token);
CREATE INDEX idx_flow_form_sessions_run ON flow_form_sessions(flow_run_id);
CREATE INDEX idx_flow_form_sessions_account ON flow_form_sessions(account_id);

-- RLS: Acesso autenticado padrão isolado por conta
ALTER TABLE flow_form_sessions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "account_members_manage_sessions" ON flow_form_sessions
  FOR ALL TO authenticated
  USING (is_account_member(account_id))
  WITH CHECK (is_account_member(account_id));
```

### 2.2. Schema dos Campos do Formulário (`schema` JSONB)
Cada formulário suporta uma lista tipada de campos dinâmicos:
```typescript
export type FormFieldType =
  | 'text'
  | 'number'
  | 'email'
  | 'phone'
  | 'cpf_cnpj'
  | 'date'
  | 'select'
  | 'radio'
  | 'file';

export interface FormFieldDefinition {
  id: string;            // Ex: "nome", "cpf", "renda"
  label: string;         // Ex: "Qual é o seu nome completo?"
  type: FormFieldType;
  required: boolean;
  placeholder?: string;
  options?: Array<{ label: string; value: string }>; // Para select e radio
  map_to_contact_field?: 'name' | 'email' | 'phone' | 'company';
  save_to_var?: string;  // Ex: "vars.cpf_cliente"
}
```

---

## 3. Plano de Implementação por Etapas

### Etapa 1: Infraestrutura de Dados e Utilitários de Sessão
* **Arquivos**:
  * `supabase/migrations/087_flow_form_sessions.sql`
  * `src/lib/flows/form-sessions.ts`
  * `src/lib/flows/form-sessions.test.ts`
* **Escopo**:
  1. Criar a migração do banco com índices e políticas de isolamento RLS.
  2. Implementar gerador de tokens criptograficamente seguros (URL-safe, 24 caracteres).
  3. Criar funções no backend:
     * `createFormSession(params)`: persiste a sessão com validade de 24 horas.
     * `getFormSessionByToken(token)`: busca a sessão e valida expiração/status.
     * `submitFormSession(token, answers)`: persiste respostas e valida integridade.
  4. Adicionar testes unitários automatizados cobrindo criação, busca, expiração e validação.

### Etapa 2: Motor de Fluxos — Suspensão e Retomada (`engine.ts`)
* **Arquivos**:
  * `src/lib/flows/types.ts`
  * `src/lib/flows/engine.ts`
  * `src/lib/flows/engine.test.ts`
* **Escopo**:
  1. Atualizar a definição do nó `meta_flow` ou criar o nó especializado `webview_form` em `types.ts`.
  2. No loop de execução da engine (`runLoop` em `engine.ts`):
     * Quando o nó for acionado, interpola o texto de convite e gera a URL pública (`${SITE_URL}/f/${token}`).
     * Dispara a mensagem via `engineSendText` (compatível com WAHA e Meta).
     * Suspende a execução do flow: grava `flow_runs.status = 'waiting_form'` e salva `waiting_form_token = token`.
  3. Implementar a função de retomada `resumeFlowRunAfterFormSubmit`:
     * Injeta todas as respostas em `flow_runs.vars` (ex: `vars['form.nome'] = "Paulo"`).
     * Atualiza o registro do contato (`contacts`) e deal (`deals`) se mapeados.
     * Registra o evento `form_submitted` em `flow_run_events`.
     * Retoma a execução a partir de `next_node_key`, enviando a mensagem seguinte pelo WhatsApp via WAHA.

### Etapa 3: Endpoints Públicos da Webview
* **Arquivos**:
  * `src/app/api/flows/public/form/[token]/route.ts`
  * `src/app/api/flows/public/form/[token]/route.test.ts`
* **Escopo**:
  1. `GET /api/flows/public/form/[token]`:
     * Retorna os metadados públicos: título, descrição, botão de envio, campos e configurações de branding (logo e cores primárias).
     * Oculta dados sensíveis internos (`flow_id`, `account_id`, etc.).
     * Retorna status amigável se a sessão estiver expirada (`410 Gone`) ou já respondida.
  2. `POST /api/flows/public/form/[token]`:
     * Valida os campos enviados contra a tipagem do schema dinâmico.
     * Aplica sanitização contra injeção e valida formatos de e-mail e CPF/CNPJ.
     * Marca a sessão como `submitted` e invoca `resumeFlowRunAfterFormSubmit`.
     * Retorna sucesso com mensagem personalizada ou URL de redirecionamento.

### Etapa 4: Frontend Webview Mobile-First (`/f/[token]`)
* **Arquivos**:
  * `src/app/f/[token]/page.tsx`
  * `src/app/f/[token]/form-client.tsx`
  * `src/components/forms/masked-input.tsx`
* **Escopo**:
  1. Interface moderna, ultra-rápida (Next.js Server Component + Client Form interativo).
  2. Design responsivo adaptado para navegadores de smartphones e in-app browsers do WhatsApp:
     * Card com visual limpo, cantos arredondados e tipografia refinada.
     * Cores de destaque dinâmicas baseadas no White-Label do WACRM (`#FF6A00` / Wootech Orange).
  3. Campos interativos:
     * Máscara automática de CPF (`000.000.000-00`) e CNPJ (`00.000.000/0000-00`).
     * Máscara de Telefone com 9º dígito (`(00) 90000-0000`).
     * Seletor de data e hora nativo para agendamentos.
     * Botões de seleção estilo pill para múltipla escolha rápida.
  4. Tela de Confirmação (Success View):
     * Ícone animado de confirmação.
     * Botão `"Voltar para o WhatsApp"` com link direto `https://wa.me/{numero}` para retorno imediato à conversa.

### Etapa 5: Interface no Flow Builder & Testes E2E
* **Arquivos**:
  * `src/components/flows/forms/node-config-form.tsx`
  * `src/components/flows/forms/meta-flow-form.tsx` (ou `webview-form-config.tsx`)
  * `src/components/flows/shared.ts`
* **Escopo**:
  1. Adicionar o configurador visual de campos no Flow Builder:
     * Adicionar e ordenar campos do formulário.
     * Definir obrigatoriedade e texto de ajuda.
     * Mapeamento de variáveis para salvar no lead ou no negócio do CRM.
  2. Testes de ponta a ponta:
     * Simular disparo de mensagem no WAHA.
     * Acessar URL do token gerado.
     * Preencher e submeter formulário.
     * Validar persistência no banco e retomada imediata do fluxo na conversa do WhatsApp.

---

## 4. Cronograma de Execução e Estimativa de Esforço

| Etapa | Entregáveis | Duração Estimada | Dependências |
| :--- | :--- | :--- | :--- |
| **Etapa 1** | Migração 087, tabelas e helpers `form-sessions.ts` | 1 dia | Nenhuma |
| **Etapa 2** | Suspensão e Retomada na Engine (`engine.ts`) | 1 dia | Etapa 1 |
| **Etapa 3** | APIs públicas `/api/flows/public/form/[token]` | 1 dia | Etapa 1 e 2 |
| **Etapa 4** | Tela Webview `/f/[token]` mobile-first com máscaras | 1 dia | Etapa 3 |
| **Etapa 5** | Configuração no Flow Builder e Testes de Integração | 1 dia | Etapa 4 |

**Tempo Total Estimado**: 5 dias de desenvolvimento com cobertura completa de testes.

---

## 5. Critérios de Aceite (Quality Gate)

1. **Paridade com WAHA**: O envio do formulário funciona perfeitamente em canais conectados por QR Code (`conn.provider === 'waha'`), sem erros de protocolo.
2. **Performance Webview**: A página `/f/[token]` carrega em menos de **300ms** no mobile (SSR com Next.js).
3. **Resiliência do Fluxo**:
   * O fluxo entra em pausa e aguarda a submissão sem travar outras conversas ou filas do CRM.
   * Ao expirar (24h), a sessão é invalidada com segurança.
   * Ao submeter, o fluxo acorda em menos de **1 segundo** e envia o próximo nó para o WhatsApp do cliente.
4. **Qualidade de Código**:
   * `npm run lint`: 0 erros.
   * `npm run typecheck`: 0 erros.
   * `npm test`: 100% dos testes unitários e de integração passando.
