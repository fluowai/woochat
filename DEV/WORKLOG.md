# WORKLOG - WOOTECH CRM

## [2026-11-09] - Fase Zero: Auditoria, Baseline e Fundação Técnica

### Atividades Executadas
1. **Inspeção do Workspace:**
   - Detectada base do WACRM v0.8.0 descompactada sem histórico `.git` prévio e sem `node_modules`.
   - Inicializado repositório Git local, criado commit baseline (`chore(baseline): initial import of wacrm v0.8.0 baseline`) e criada a branch de evolução dedicada `feat/wootech-crm-evolution`.
2. **Inspeção Técnica de Dependências e Arquitetura:**
   - Next.js 16.3.8, React 19.2.4, Supabase (`@supabase/ssr` e `@supabase/supabase-js`), Tailwind CSS v4, `next-intl`.
   - 59 migrações SQL existentes em `supabase/migrations/` com modelo de tenancy por `account_id` e RLS ativo.
3. **Inspeção dos Repositórios de Referência:**
   - **WaCalls (`JotaDev66/WaCalls`):** Implementação VoIP em Go puro para WhatsApp 1:1 via whatsmeow + pion/webrtc + codec MLow/PCM. Identificada ausência de autenticação nativa e risco de concorrência com outros clientes; isolado arquiteturalmente como sidecar interno protegido por feature flag.
   - **Whatsmeow (`tulir/whatsmeow`):** Protocolo não oficial via WebSocket/Protobuf em Go. Excelente para mensagens, com diretriz de quotas e alertas de risco de bloqueio.
   - **WA-AKG:** Stack em Node/Baileys/Prisma. Rejeitada a instalação simultânea de Baileys para evitar conflitos com Whatsmeow.
   - **SIP / PBX:** Definido como canal de voz corporativo homologado para televendas e URA.
4. **Mapeamento das 51 Telas Obrigatórias:**
   - Mapeadas 14 telas existentes/adaptáveis no WACRM e 37 telas a serem criadas.
   - Nenhuma tela bloqueada.
5. **Produção da Documentação da Fase Zero:**
   - Criados `docs/00-AUDITORIA.md` a `docs/09-TESTES.md`.
   - Criados `DEV/INDEX.md`, `DEV/WORKLOG.md` e `DEV/SPECS/ACTIVE.md`.

### Próximos Passos
- Execução da Fase 1: Fundação visual Wootech (tokens em `globals.css`) e migração do modelo de permissões e papéis (`060_wootech_roles_and_resellers.sql` e `src/lib/auth/roles.ts`).
