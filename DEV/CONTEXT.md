# DEV/CONTEXT.md — Contexto do produto e decisões

## Produto

- **Woodesk Comercial** (Wootech) = CRM de atendimento, automação e vendas pelo
  WhatsApp com IA; três modalidades independentes: SaaS direto, revenda normal,
  revenda white label.
- Hermes = automação orientada a eventos; n8n = orquestração externa/MCP.
- Primeiro segmento vertical: **imobiliárias** (funil comercial de 8 etapas).
  Home Care e prestadores de serviços vêm como definições de segmento puras.
  Nenhuma regra de segmento no núcleo do CRM.

## Decisões firmes

- **Licença MIT preservada** (© Arnas Donauskas) + `NOTICE` com atribuição Wootech.
- **Hierarquia de permissões**: owner > admin > agent > viewer (`account_role_enum`,
  `is_account_member(account_id, min_role)` em 017). Não renomear papéis de equipe
  como encenação do Mega/Super Admin; a hierarquia própria virá na Etapas 3-5.
- **Multi-número** (`whatsapp_channels`) é aditivo e futuro; hoje `whatsapp_config`
  (1 por conta, UNIQUE(account_id) em 017) continua autoritativo e `whatsapp_channels`
  é backfill 1:1.
- **Provedores**: interface `WhatsAppProvider` com Meta Live; Evolution/Wuzapi são
  stubs registrados (`available:false`) — nunca apresentados como prontos.
- **Moeda/locale**: `Intl.NumberFormat` com `getAppLocale()` (pt-BR nos forks BR),
  nunca locale do SO.
- **Envio**: `send-message.ts` resolve provider via `config.provider` (default 'meta').
- **Migrações**: sempre aditivas e idempotentes (padrão 021/047), `IF NOT EXISTS`,
  políticas `DROP POLICY IF EXISTS` antes de `CREATE` (nada de 42710 na re-execução).

## Ambiente (blockers conhecidos)

- Windows, caminho com espaço + acento → Turbopack PANICA (`start byte index 1 is not
  a char boundary; it is inside 'Á'`). Usar `--webpack`. Vitest precisou de fix em
  `vitest.config.ts` (alias via `fileURLToPath(new URL(...))` + `TZ: UTC`).
- Sem banco Supabase real: migração 047 ainda não executada/verificada.
- Sem credenciais Meta / número conectado: validação FIM válida fica para homologação.
- Cron precisa de agendador externo + `AUTOMATION_CRON_SECRET`.

## Mapa de subsistemas

- Reusar (maduros): AI (`src/lib/ai/*`), automações (`src/lib/automations/*`),
  fluxos (`src/lib/flows/*`), API v1 (`src/app/api/v1/*`), MCP (`mcp-server/src/*`),
  broadcast, boletos/contas, Docker.
- Construir: segmentos+seeds (pronto), onboarding escolha de segmento (pronto,
  Settings › Segmento de vendas), deal_events (pronto), tasks (pronto: migração +
  UI + vincular a deal/contato pendente), Mega/Super Admin (Etapas 3-5).
- Externo (documentado, não fake): Evolution/Wuzapi stubs, cron, licensing server.