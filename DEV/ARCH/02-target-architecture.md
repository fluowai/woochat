# Arquitetura alvo — Woodesk Comercial

Princípio: **adicionar camadas ao fork, sem reescrever o núcleo.** O CRM atual
(conta + papéis owner/admin/agent/viewer) permanece como o **escopo de empresa**.
Acima dele acrescentamos os escopos de **revenda** e **plataforma**.

## 1. Hierarquia de escopos (três planos separados)

```
plataforma (Mega Admin)         — Wootech
  └── revendedores (Super Admin) — parceiro
        └── empresas (Admin/Agente/Visualizador) — cliente final
```

- Permissões de **equipe** (owner/admin/agent/viewer) **não** são a hierarquia de
  revenda. São eixos diferentes e não colidem.
- Tabelas novas (aditivas, RLS própria):
  - `platform_members` (mega admins; papel `mega_admin`).
  - `resellers` (revenda) + `reseller_members` (`super_admin`).
  - `companies` = a `accounts` existente ganha `reseller_id` nullable e
    `deployment_id` nullable (plantas white label).
  - `plans` + `plan_versions` (catálogo, sem preço no código) e
    `plan_limits` (empresas, usuários, canais, automações, armazenamento, IA).
  - `subscriptions` (escopo: plataforma→revenda, revenda→empresa) com estados
    `active | grace | suspended | canceled`.
  - `licenses` + `installations` (para white label).
  - `usage_counters` (medido no backend, por período).
  - `audit_log` (ações administrativas).
  - `support_tickets` + `support_ticket_messages`.
  - `brand_settings` (identidade visual por escopo: plataforma/revenda/empresa).
  - `whatsapp_channels` (substitui gradualmente `whatsapp_config`, N por empresa).

### Regra de escopo de dados

Toda tabela nova carrega o menor escopo dono (`company_id`, `reseller_id` ou
`platform`) e RLS deriva dos membros. Funções `is_platform_member()`,
`is_reseller_member(reseller_id)` e a existente `is_account_member(account_id,
min_role)`. Serviços privilegiados (service-role) **devem** escopar
explicitamente, como já fazem `api-context.ts` e o webhook.

## 2. Camada de provedores WhatsApp (§7)

Criar `src/lib/whatsapp/providers/` com:

```ts
type ProviderCapabilities = {
  templates: boolean;            // Meta: sim
  qrConnect: boolean;            // Meta: não
  reactions: boolean; typing: boolean; interactive: boolean;
  media: boolean; statusWebhooks: boolean;
  requiresApprovedTemplates: boolean;   // Meta fora da janela 24h
};

interface WhatsAppProvider {
  readonly id: 'meta' | 'evolution' | 'wuzapi';
  capabilities: ProviderCapabilities;
  sendText/sendMedia/sendTemplate/sendInteractive(...): Promise<SendResult>;
  sendReaction/typingIndicator(...): Promise<void>;
  getMediaUrl/downloadMedia(...): Promise<...>;
  normalizeError(err): NormalizedError;   // categoria + retryable
}
```

- `meta` = **adapter funcional** que envolve `meta-api.ts` (comportamento atual).
- `evolution`/`wuzapi` = **stubs não habilitados**, declarados com
  `capabilities` explícitas; nunca marcados como prontos.
- Resolução por canal: `resolveProvider(channel.provider)`.
- `SendResult` normalizado + idempotência/dedup ficam no canal, não no adapter.

## 3. Multi-canal (§6)

- `whatsapp_channels` (nova): `id`, `account_id`, `provider`, `name`,
  `phone_number_id | instance_ref`, `waba_id`, `access_token` (cifrado),
  `verify_token` (cifrado), `connection_state`, `webhook_config`, `created_at`.
- Migração **aditiva**: manter `whatsapp_config` funcionando; backfill 1 canal por
  conta; envio/webhook passam a resolver por canal quando existir, fallback para
  `whatsapp_config`. Só depois remover a unicidade antiga.
- Webhook já roteia por `phone_number_id` → passa a resolver o canal.

## 4. Segmentos (§2/§8)

- `src/lib/segments/` (dados puros): `imobiliarias` com 8 etapas
  (Novo lead → Em atendimento → Qualificado → Visita agendada → Proposta →
  Negociação → Ganho → Perdido), campos do segmento, motivos de perda, origens.
- `accounts.segment` (`imobiliarias | home_care | servicos | generico`).
- Onboarding cria pipeline + campos personalizados a partir da definição do
  segmento — **nada de regra imobiliária no núcleo**.
- `tasks` (tarefas/lembretes) + `deal_events` (histórico de alteração de etapa).

## 5. Licenciamento white label (§12)

- **Serviço central separado** (fora do CRM) emite comprovação assinada
  (JWS/EdDSA) com: `installation_id`, `reseller_id`, `plan`, `limits`,
  `valid_until`, `grace_until`, `version`.
- CRM guarda a licença, valida a assinatura localmente e funciona durante
  tolerância; indisponibilidade da central **não derruba** atendimento.
- Telemetria mínima (versão, saúde, consumo) — **sem conteúdo de mensagens,
  contatos ou documentos**.
- Reconhecido: quem controla o código pode burlar verificação local. O
  licenciamento sustenta contrato/atualizações/serviços, não é inviolável.

## 6. Implantação (§13)

- Imagem versionada no registry (fora do build da stack de produção).
- Compose para Portainer com healthcheck, limites de recursos, Traefik (labels),
  variáveis documentadas, rollback por tag.
- Supabase é **serviço externo** explícito (não está no container).
- Cron via scheduler externo (n8n ou dedicado) com segredo e anti-concorrência.

## 7. Segurança e confiabilidade (§5/§15)

- Rate limit compartilhado (Redis/Upstash) atrás da interface atual de
  `rate-limit.ts` para múltiplas réplicas.
- Unificar/escopar clientes service-role.
- `META_APP_ID` global → avaliar por aplicativo/provedor na camada de canais.
- Auditoria de acesso de suporte; logs sem segredo; retenção/exportação.
