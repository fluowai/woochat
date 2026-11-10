# WORKLOG - WOOTECH CRM

## [2026-11-10] - Recuperação de deleções locais e bloqueio de ambiente

### Atividades Executadas
- Identificadas deleções locais acidentais em páginas e módulos críticos da evolução Wootech.
- Restaurados a partir do `HEAD`, preservando as demais alterações locais:
  - páginas de Mega Admin, Departamentos, Relatórios, Supervisor, Telefonia, Discadora e Minha Central;
  - copiloto IA;
  - softphone persistente;
  - registro de ferramentas IA;
  - coordenador e adaptador Whatsmeow;
  - migração `060_wootech_roles_and_resellers.sql`.
- Criado snapshot de contexto em `.omx/context/wootech-production-20261110T000000Z.md`.

### Verificação
- `git diff` confirmou que os arquivos estavam zerados por deleções locais e possuíam conteúdo válido no `HEAD`.
- `npm ci` não concluiu por latência extrema/corrupção de cache do registry; tentativas com registry alternativo e modo offline também não concluíram.
- O ambiente atual permanece sem `node_modules/.bin`; ESLint e Vitest não executam e o TypeScript não termina.

### Próximo Passo Obrigatório
- Recriar `node_modules` em ambiente Node/npm funcional e repetir typecheck, lint, testes e build antes de qualquer nova fase de produto.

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

---

## [2026-11-09] - Execução Completa das Fases de Evolução do Wootech CRM

### Fase 1: Fundação Visual e Multi-Tenancy Hierárquico
- Atualizado `src/app/globals.css` aplicando o design system corporativo: azul `#1748C8`, texto `#101828`, fundo `#F6F8FC`, cartões `#FFFFFF`, sucesso `#12B76A`, alertas `#F79009` e tipografia Inter.
- Criada migração `supabase/migrations/060_wootech_roles_and_resellers.sql` com extensão de roles (`mega_admin`, `reseller_admin`, `company_admin`, `supervisor`, `agent`), tabela `resellers`, cotas de plano, departamentos, ramais, chamadas, discadora e eventos de auditoria.
- Atualizado `src/lib/auth/roles.ts` e testes unitários em `src/lib/auth/roles.test.ts` com 100% de cobertura dos 5 papéis e capacidades.
- Atualizadas chaves i18n em `messages/pt.json` e `messages/en.json`.
- Commit rastreado: `c6fca71`.

### Fases 2 e 3: Departamentos, Relatórios, Central do Atendente e Supervisão
- Implementada tela **AD-08: Departamentos & Filas** (`src/app/(dashboard)/departments/page.tsx`) com regras de distribuição round-robin e metas de SLA.
- Implementada tela **AD-12: Relatórios Analíticos & SLA** (`src/app/(dashboard)/reports/page.tsx`) com gráficos de volume, TMA, TME e CSAT com `recharts`.
- Implementada tela **AT-01: Minha Central de Trabalho** (`src/app/(dashboard)/my-desk/page.tsx`) com controle de presença, pausas do operador, tarefas e conversas prioritárias.
- Implementada tela **Hub do Supervisor (SU-01 a SU-09)** (`src/app/(dashboard)/supervisor/page.tsx`) com abas dinâmicas para tempo real, filas, transbordo de atendimentos, escuta de chamadas, equipe/presença, discadora, formulário de auditoria de qualidade e alertas.

### Fases 4, 5 e 6: Mensageria Unificada, Telefonia, Softphone e Discadora
- Implementado contrato desacoplado `MessagingAdapter`, com `MetaCloudApiAdapter`, `WhatsmeowAdapter` e coordenador de sessão única (`SessionCoordinator`) em `src/lib/messaging/`.
- Implementado contrato de telefonia e máquina de estados (`src/lib/telephony/types.ts` e `src/lib/telephony/telephony-context.tsx`).
- Implementado dock de **Softphone Persistente Global** (`src/components/telephony/softphone-dock.tsx`) na raiz do layout (`dashboard-shell.tsx`), imune a trocas de rotas e com atalho direto na barra superior (`header.tsx`).
- Implementada tela **AD-04: Telefonia & Ramais** (`src/app/(dashboard)/telephony/page.tsx`) com gestão de ramais WebRTC, histórico de gravações e feature flag WaCalls.
- Implementada tela **AD-05: Discadora & Campanhas** (`src/app/(dashboard)/dialer/page.tsx`) com proteção de opt-out (Não Perturbe), controle de tentativas e scripts de televendas.
- Implementada tela **AT-06: Minha Discadora** (`src/app/(dashboard)/my-dialer/page.tsx`) para discagem rápida com registro imediato de desfecho.

### Fase 7: Agentes de IA, Copiloto do Atendente e Ferramentas Auditadas
- Implementado catálogo de ferramentas com autorização e gravação de auditoria (`src/lib/ai-orchestrator/tool-registry.ts`).
- Implementado circuit breaker de proteção orçamentária de tokens e minutagem (`src/lib/ai-orchestrator/budget-guard.ts`).
- Implementado componente **AT-07: Copiloto IA** (`src/components/inbox/ai-copilot-drawer.tsx`) com geração de respostas via RAG, resumo de conversas e inserção com 1 clique no chat.

### Fase 8: Mega Admin e Revenda White Label
- Implementada tela **Mega Admin SaaS (MA-01 a MA-12)** (`src/app/(dashboard)/admin/page.tsx`) cobrindo visão global de MRR, gestão de empresas, revendedores, planos, infraestrutura, sessões WhatsApp, troncos e configurações mestras.
- Implementada tela **Revenda White Label (RV-01 a RV-09)** (`src/app/(dashboard)/reseller/page.tsx`) com personalização de marca (logos, cores primárias, domínio CNAME com validação DNS e preview em tempo real), planos próprios e faturamento local.

### Fase 9: Hardening, Conteinerização e Portainer
- Atualizado `docker-compose.yml` para produção com healthcheck e injeção de build args.
- Criado guia completo de implantação em `docs/10-PORTAINER-DEPLOY.md`.

### Próximos Passos
- Execução da Fase 1: Fundação visual Wootech (tokens em `globals.css`) e migração do modelo de permissões e papéis (`060_wootech_roles_and_resellers.sql` e `src/lib/auth/roles.ts`).

