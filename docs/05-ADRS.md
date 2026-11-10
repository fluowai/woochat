# 05 - ARCHITECTURE DECISION RECORDS (ADRS) - WOOTECH CRM

## ADR-001: Manutenção da Stack Next.js + Supabase existente (Modular Monolith)
- **Status:** Aprovado.
- **Contexto:** O projeto base WACRM v0.8.0 possui 59 migrações consolidadas no PostgreSQL/Supabase, RLS bem implementado e rotas estruturadas no Next.js 16. Reescrever em outra linguagem ou framework geraria atrasos e riscos severos de regressão.
- **Decisão:** Manter o núcleo como um Modular Monolith em Next.js 16 (App Router) + Supabase PostgreSQL, organizando módulos em subdiretórios desacoplados (`src/lib/telephony`, `src/lib/dialer`, `src/lib/reseller`, `src/lib/ai-orchestrator`).
- **Consequências:** Produtividade máxima, reaproveitamento integral do código operante, facilidade de manutenção e deploy simplificado via Docker.

---

## ADR-002: Expansão do RBAC para 5 Papéis e 3 Níveis de Tenancy
- **Status:** Aprovado.
- **Contexto:** O WACRM possuía apenas papéis dentro da conta (`owner`, `admin`, `agent`, `viewer`). O Wootech CRM exige Mega Admin (operador SaaS), Revenda White Label, Admin da Empresa, Supervisor e Atendente.
- **Decisão:** Introduzir modelo de permissões hierárquico retrocompatível:
  - Novas colunas em `accounts`: `reseller_id UUID REFERENCES resellers(id)`, `account_type TEXT`.
  - Nova tabela `resellers`: dados cadastrais, domínio CNAME, branding e quotas.
  - Novos papéis no enum: `mega_admin`, `reseller_admin`, `company_admin`, `supervisor`, `agent`.
  - Manter compatibilidade com `is_account_member` para não quebrar políticas RLS existentes.
- **Consequências:** Isolamento seguro em nível de banco de dados, governança estrita e suporte a revendas White Label ilimitadas.

---

## ADR-003: Estratégia de Telefonia — SIP/PBX vs WaCalls Experimental
- **Status:** Aprovado.
- **Contexto:** Clientes corporativos necessitam de confiabilidade absoluta (ramais, discadora progressiva, gravação, URA e conferência). O projeto WaCalls implementa chamadas 1:1 de WhatsApp via protocolo não oficial (whatsmeow + pion/webrtc), sem suporte a URA nativa e com risco de bloqueio.
- **Decisão:**
  1. Adotar Gateway SIP/WebRTC para troncos corporativos como solução primária homologada.
  2. Implementar suporte ao WaCalls como sidecar experimental protegido por feature flag `WHATSAPP_CALLING_ENABLED=false` e autenticação interna.
  3. Deixar claro na UI e nos contratos de serviço a distinção entre "transferência de atendimento no CRM" e "transferência física de áudio".
- **Consequências:** Estabilidade garantida para clientes corporativos de televendas/suporte, com capacidade de inovação experimental para WhatsApp Voice.

---

## ADR-004: Coexistência de Meta Cloud API Oficial e Whatsmeow
- **Status:** Aprovado.
- **Contexto:** Clientes corporativos de grande porte exigem Meta WABA oficial (garantia de SLA, templates verificados e selo verde). Clientes menores ou operações específicas demandam conectores via QR Code.
- **Decisão:**
  - Meta Cloud API permanece como conector oficial padrão.
  - Conector Whatsmeow em Go integrado via adapter desacoplado com alertas explícitos de política de uso do WhatsApp.
  - Proibição absoluta de conectar Baileys e Whatsmeow para o mesmo número (invariante de sessão única).
- **Consequências:** Flexibilidade total de canais com segurança operacional e jurídica.

---

## ADR-005: Softphone Persistente Flutuante na Raiz da Aplicação
- **Status:** Aprovado.
- **Contexto:** Os atendentes navegam frequentemente entre a conversa do chat, a ficha de contatos e o funil de negócios durante uma chamada telefônica. Uma navegação tradicional destruiria o elemento WebRTC de áudio.
- **Decisão:** O componente `SoftphoneDock` é renderizado no layout raiz `(dashboard)/layout.tsx`, gerenciado por um `TelephonyProvider` com estado desacoplado das rotas de página.
- **Consequências:** Zero perda de conexão telefônica durante a navegação interna do operador.

---

## ADR-006: Design System Wootech com Suporte a White Label Dinâmico
- **Status:** Aprovado.
- **Contexto:** O Wootech CRM precisa ter a identidade corporativa padrão (#1748C8, #101828, #F6F8FC, #FFFFFF, #12B76A, Inter) e permitir que revendas apliquem seu próprio logotipo, nome e cores primárias via CSS Variables injetadas no header da resposta.
- **Decisão:** Mapear os tokens no Tailwind v4 (`globals.css`) consumindo variáveis CSS injetáveis (`--primary`, `--primary-foreground`, `--brand-logo-url`).
- **Consequências:** Customização instantânea por revenda sem recompilação do frontend.

