# 00 - AUDITORIA TÉCNICA BASELINE DO WACRM (WOOTECH CRM FASE ZERO)

**Data da Auditoria:** 09/11/2026  
**Status do Repositório Base:** WACRM v0.8.0 (commit baseline limpo em branch `feat/wootech-crm-evolution`)  
**Autor:** Time de Engenharia Wootech CRM (Arquiteto, Tech Lead, Especialistas Go/VoIP/IA, DevSecOps, QA)

---

## 1. Identificação do Repositório e Ambiente

| Item | Valor Detectado | Observações |
|---|---|---|
| **Projeto Base** | WACRM (Next.js + Supabase) | Versão 0.8.0 declarada em `package.json` |
| **Origem** | `https://github.com/ArnasDon/wacrm` | Importado localmente em `d:\PAINEL WA\Woochat\wacrm-main` |
| **Branch de Trabalho** | `feat/wootech-crm-evolution` | Criada a partir da tag/commit baseline limpa |
| **Licença do Projeto Base** | MIT (`LICENSE`) | Permite modificação, extensão comercial e White Label |
| **Runtime / Linguagem** | Node.js >= 22.12.0, TypeScript 5.x / 6.x | Strict mode ativado |
| **Framework Web** | Next.js 16.3.8 (App Router), React 19.2.4 | Atenção às convenções Next.js 16 (breaking changes) |
| **Estilização** | Tailwind CSS v4, tw-animate-css, Radix / Base UI | Base em tokens CSS com suporte a variáveis semânticas |
| **Internacionalização** | `next-intl` 4.14.9 | Suporte prévio para `en`, `es`, `ko`, `pt` |
| **Banco de Dados** | PostgreSQL via Supabase | 59 migrations aplicadas idempotentemente |
| **Camada de Dados & RLS** | `@supabase/ssr` e `@supabase/supabase-js` | RLS ativo em todas as tabelas via `is_account_member` |
| **Mensageria Atual** | WhatsApp Cloud API oficial (Meta) | Webhooks assinados, Graph API v21+, templates, interativos |
| **Camada de Automação** | Engine de regras + Flows no-code | Árvores lógicas (`@dagrejs/dagre`, `@xyflow/react`) |
| **Camada de IA Atual** | OpenAI-compatível + pgvector | Embeddings text-embedding-3-small, knowledge base, RAG |
| **Testes** | Vitest 5.0.5 | 45+ arquivos `.test.ts` mapeando rotas críticas e lib |

---

## 2. Inventário de Dependências Críticas

```json
{
  "core": {
    "next": "16.3.8",
    "react": "19.2.4",
    "react-dom": "19.2.4",
    "typescript": "^6"
  },
  "data_and_auth": {
    "@supabase/ssr": "^0.12.7",
    "@supabase/supabase-js": "^2.118.0"
  },
  "ui_and_styling": {
    "tailwindcss": "^4",
    "lucide-react": "^1.55.0",
    "@dnd-kit/core": "^6.3.1",
    "@dnd-kit/sortable": "^10.0.0",
    "@xyflow/react": "^12.12.0",
    "recharts": "^3.10.1",
    "sonner": "^2.0.8"
  },
  "audio_and_media": {
    "opus-recorder": "^8.0.5"
  }
}
```

---

## 3. Estado das Migrações e Esquema de Dados

- **Total de Migrações:** 59 arquivos SQL (001 a 059).
- **Modelo de Tenancy Atual:**
  - Migração `017_account_sharing.sql` migrou de tenancy individual por `user_id` para tenancy compartilhado por conta (`account_id`).
  - Cada usuário pertence a uma conta com papel definido em `account_role_enum` (`owner`, `admin`, `agent`, `viewer`).
  - Funções de segurança definidoras (`is_account_member(account_id, min_role)`) garantem isolamento estrito via RLS.
- **Entidades Existentes no Banco:**
  - `accounts`, `profiles`, `account_invitations`, `account_api_keys`
  - `contacts`, `tags`, `contact_tags`, `custom_field_definitions`, `contact_custom_field_values`
  - `conversations`, `messages`, `quick_replies`, `interactive_messages`
  - `whatsapp_config`, `message_templates`
  - `pipelines`, `pipeline_stages`, `deals`, `activities`
  - `broadcasts`, `broadcast_recipients`
  - `automations`, `automation_runs`, `flows`, `flow_runs`
  - `ai_reply_settings`, `ai_knowledge_docs` (pgvector)
  - `notifications`, `webhook_endpoints`, `webhook_deliveries`

---

## 4. Auditoria dos Repositórios de Referência

### 4.1. WaCalls (`github.com/JotaDev66/WaCalls`)
- **Linguagem & Stack:** Go + React.
- **Protocolo & VoIP:** Implementa cliente VoIP nativo do WhatsApp em pure Go.
  - Utiliza `whatsmeow` para conexão ao WhatsApp Multi-Device.
  - Utiliza `pion/webrtc` para canal de áudio via navegador.
  - Suporta codec MLow/PCM 16 kHz com empacotamento RTP/SRTP.
- **Limitações & Riscos Identificados:**
  1. *Sem Autenticação Nativa:* O serviço original roda sem auth; NUNCA deve ser exposto diretamente na internet.
  2. *Tipo de Chamada:* Exclusivo para chamadas 1:1 de WhatsApp (não faz conferência nativa, não faz URA de áudio nativa sem ponte).
  3. *Concorrência de Sessão:* Se o mesmo número for conectado via Whatsmeow do WaCalls e via outro cliente Web, ocorre conflito de sessão.
  4. *Decisão Técnica:* Isolar como microserviço/sidecar autenticado com API restrita interna e feature flag `WHATSAPP_CALLING_ENABLED=false` até homologação completa.

### 4.2. Whatsmeow (`github.com/tulir/whatsmeow`)
- **Linguagem:** Go puro.
- **Finalidade:** Biblioteca não oficial para protocolo WhatsApp Web WebSocket/Protobuf.
- **Vantagens:** Não depende de navegador headless (Puppeteer/Chromium), baixo consumo de RAM, excelente estabilidade de conexão.
- **Riscos:** Protocolo não oficial sujeito a bloqueios por spam/disparo em massa. Uso deve ser orientado a canais alternativos com avisos claros ao cliente e quotas rigorosas.

### 4.3. WA-AKG (`github.com/mrifqidaffaaditya/WA-AKG`)
- **Stack:** Node.js, Baileys, Prisma.
- **Decisão:** NÃO instalar dependências Baileys no projeto. Whatsmeow em Go é muito superior em performance e não haverá sobreposição de bibliotecas de WhatsApp Web.

### 4.4. SIP / PBX Corporativo
- Para telefonia corporativa de alta fidelidade (ramais, filas, URA, transferência cega/assistida, gravação e conferência), a arquitetura do Wootech CRM integra adaptador SIP (FreeSWITCH/Asterisk ou WebRTC SIP Gateway) compatível com troncos E1/SIP nacionais e softphone WebRTC no navegador via protocolo RFC 3711/7118.

---

## 5. Conclusões da Fase Zero
1. O repositório WACRM é robusto, altamente tipado e possui excelente base de código para CRM e WhatsApp oficial.
2. A evolução para Wootech CRM exige:
   - Expansão do modelo de permissões e papéis para comportar Mega Admin, Revenda White Label, Admin da Empresa, Supervisor e Atendente.
   - Design system unificado (#1748C8, #101828, #F6F8FC, #FFFFFF, #12B76A, Inter).
   - Implementação modular das 51 telas.
   - Dock de Softphone persistente e Telephony Manager desacoplado.
   - Motor de Discadora com regras de proteção e auditoria.
   - Orquestrador de Agentes IA com ferramentas auditadas.

