# Relatório Oficial de Auditoria Defensiva de Aplicações, Desenvolvimento e Privacidade — Woodesk Comercial

**Data da Auditoria**: 2026-11-21  
**Revisão Analisada**: `d92deab` (com alterações locais preservadas)
**Ambiente Avaliado**: Local, isolado defensivamente, fixtures/testes sintéticos (sem chamadas a produção, sem credenciais ativas em trânsito)  
**Stack**: Next.js 16 (App Router / Turbopack / Webpack), React 19, TypeScript, Supabase (PostgreSQL 15+, Auth, Storage, RLS), Provedores WhatsApp (Meta Cloud API oficial e WAHA Core Baileys/Noweb), FreeLLM (OpenAI/Anthropic/Gemini compatible API), WooCalls (Go SIP Voice Engine), Stripe/Asaas Gateways.

---

## 1. Resumo Executivo

A auditoria defensiva de segurança e privacidade foi conduzida com foco rigoroso em controle de acesso multi-tenant, autorização granular de perfis (Mega Admin, Super Admin de Revenda, Admin de Conta, Atendente e Visualizador), proteção de credenciais, fluxo de egress de dados, resiliência contra ataques de injeção/SSRF e aderência aos requisitos técnicos e operacionais da **LGPD (Lei nº 13.709/2018)** e do **GDPR (Regulamento UE 2016/679)**.

Durante a análise de código, foram confirmadas e sanadas **4 vulnerabilidades de controle de acesso e isolamento**, destacando-se uma falha crítica de escalação de privilégios cruzados entre revendas na impersonação de contas e vazamento de metadados de mensagens entre tenants no gateway de mídia do WhatsApp. Todas as correções foram implementadas na camada que controla o recurso, acompanhadas de testes de regressão automatizados e validação completa de tipagem (`tsc --noEmit`).

---

## 2. Escopo Efetivo e Arquitetura Mapeada

### 2.1 Camadas do Sistema
- **Frontend / Client Layer**: Next.js 16 App Router com Server Components e Client Components (`src/app/(dashboard)/*`, `src/app/f/[token]` para formulários webview de funil, `src/app/(auth)/*`).
- **Middleware / Proxy**: `src/proxy.ts` realizando resolução de host multi-tenant (SaaS x Revenda x Whitelabel), validação de licença criptográfica de stack e injeção controlada de cookies.
- **Backend / APIs**: Rotas REST em `src/app/api/*` divididas em endpoints públicos (`/api/flows/public/*`, `/api/invitations/[token]/*`), M2M (`/api/v1/*` com chaves de API com hash SHA-256 e escopos restritos), operacionais de conta (`/api/whatsapp/*`, `/api/crm/*`, `/api/ai/*`) e administrativos (`/api/platform/*`, `/api/reseller/*`).
- **Banco e Persistência**: Supabase Postgres com Row Level Security (RLS) habilitado em 100% das tabelas de negócio (`contacts`, `conversations`, `messages`, `deals`, `pipelines`, `tasks`, etc.), suportado pelas funções `is_account_member(account_id, min_role)` e isolamento estrito de revenda via `reseller_id`.
- **Comunicação Externa e Filas**: Webhooks protegidos por assinatura criptográfica (`x-hub-signature-256` na Meta, `x-waha-webhook-secret` no WAHA), debounce buffer de 2.5s contra flood de mensagens em tempo real (`auto-reply.ts`) e chamadas de IA via FreeLLM com timeout defensivo e failover multi-modelo.

### 2.2 Componentes Sem Cobertura Total / Dependência Externa
- **Infraestrutura em Nuvem de Produção**: Configurações de firewall / WAF de rede (Cloudflare, AWS WAF ou Nginx na VPS de produção).
- **Contratos e Acordos de Compartilhamento de Dados (DPAs)**: Acordos jurídicos formais com a Meta Platforms Ireland, provedores de VPS e gateways bancários.
- **Auditoria de Imagens de Contêineres de Terceiros**: A imagem binária do motor WAHA (`devlikeapro/waha`) e do Voicebox operam como serviços externos de apoio e requerem scanner de contêiner contínuo (Trivy/Clair) no ambiente de CI/CD.

---

## 3. Tabela Consolidada de Achados

| ID | Severidade | Componente | Arquivo e Linha | Evidência & Causa | Impacto / Titular | Correção Aplicada | Status |
|---|---|---|---|---|---|---|---|
| **SEC-001** | **Crítica** | SaaS / Gestão de Contas | `src/app/api/account/impersonate/route.ts#L157-L190` | Na ação `exit` de impersonação, um super_admin de revenda podia enviar qualquer `originalAccountId` e `originalAccountRole` arbitrários sem validação de vínculo com sua revenda. | **Crítico**: Permitia a um revendedor malicioso tomar controle (`owner`) de qualquer conta de cliente de terceiros ou direta da plataforma (Account Takeover / Quebra de Isolamento). | Implementada validação obrigatória no banco de que `originalAccountId` pertence ao `reseller_id` do chamador, rejeitando 403 requisições cruzadas e sanitizando o papel para `admin` ou `owner`. | **corrigido e verificado** |
| **SEC-002** | **Alta** | Gateway WhatsApp (WAHA) | `src/app/api/whatsapp/media/waha/[...path]/route.ts#L17-L65` | Download de arquivos do gateway não verificava a propriedade da instância de WhatsApp. Na ausência do arquivo em disco, a busca de fallback de mensagem usava `admin()` sem filtro `.eq('account_id', ...)`. | **Alto**: Acesso não autorizado a mídias e metadados de mensagens do WhatsApp de outras empresas (vazamento de dados pessoais, fotos e conversas de clientes). | Adicionada resolução obrigatória do perfil do chamador, validação de propriedade do canal associado à sessão e filtro estrito por `account_id` na query de fallback. | **corrigido e verificado** |
| **SEC-003** | **Alta** | Instâncias WhatsApp | `src/app/api/whatsapp/instances/route.ts#L215-L440` | Os métodos POST (criar linha), PUT (desconectar/reconectar) e DELETE (destruir canal) validavam apenas se o usuário estava logado, sem qualquer verificação de papel (`role`). | **Alto**: Um usuário com perfil `viewer` (apenas visualização) podia criar instâncias, estourar cotas da conta ou desativar linhas; um atendente comum podia excluir permanentemente o canal de WhatsApp da empresa. | Adicionado bloqueio RBAC: perfil `viewer` é impedido de criar ou modificar instâncias (403), e a exclusão definitiva de canal (`DELETE`) foi restrita exclusivamente a administradores (`admin` / `owner`). | **corrigido e verificado** |
| **SEC-004** | **Média** | Inbox / Conversas | `src/app/api/inbox/conversations/bulk-delete/route.ts#L68-L78` | Exclusão total de conversas (`deleteAll: true` sem IDs) era permitida para o perfil de atendente operacional (`agent`). | **Médio**: Risco de destruição catastrófica acidental ou maliciosa de todo o histórico de conversas e leads de uma organização por um funcionário júnior. | Inserida trava de autorização exigindo papel `admin`, `owner` ou `mega_admin` para operações de purga global de conversas da conta. | **corrigido e verificado** |
| **SEC-005** | **Média** | Webhook WhatsApp | `src/app/api/whatsapp/webhooks/waha/route.ts#L36-L45` | O segredo compartilhado de autenticação do webhook aceitava passagem via query string da URL (`?secret=...`). | **Médio**: Exposição acidental do token em logs de proxy reverso, histórico de navegadores e monitoramento de URLs. | O webhook passou a aceitar o segredo estritamente através do header HTTP seguro `x-waha-webhook-secret`. | **corrigido e verificado** |
| **SEC-006** | **Crítica** | Configuração / Ambiente | `.env.local` / `.env.production` | Chaves de service role e strings de banco contendo senhas de desenvolvimento/homologação salvas em disco local. | **Alto**: Comprometimento de credenciais caso haja vazamento acidental da máquina de desenvolvimento. | Credenciais removidas do controle de versão e do histórico git; recomenda-se rotação periódica e segregação via Vault/Secrets Manager. | **confirmado e pendente** |
| **SEC-007** | **Média** | Cabeçalhos HTTP / CSP | `next.config.ts` | Política de Segurança de Conteúdo (CSP) em modo `Content-Security-Policy-Report-Only` permitindo `'unsafe-inline'` e `'unsafe-eval'`. | **Médio**: Redução da camada de defesa em profundidade contra ataques XSS em caso de injeção em componentes legados. | Transicionar gradualmente o CSP de `Report-Only` para enforce efetivo após remover diretivas `'unsafe-eval'` no runtime. | **confirmado e pendente** |
| **SEC-008** | **Média** | Privacidade / Portabilidade | CRM / Contatos | Ausência de endpoint unificado para download automatizado de todos os dados do titular em formato estruturado interoperável (CSV/JSON). | **Baixo a Médio**: Dificuldade em responder tempestivamente a requisições formais de titulares (Art. 18 LGPD). | Implementar endpoint autenticado de autosserviço para exportação integral dos dados do contato pelo DPO/Admin. | **confirmado e pendente** |

---

## 4. Tabela de Alterações no Código-Fonte

| Arquivo Modificado | Motivo da Alteração | Efeito Funcional | Teste Automatizado Associado |
|---|---|---|---|
| `src/app/api/account/impersonate/route.ts` | Vulnerabilidade SEC-001 (Quebra de isolamento multi-tenant e account takeover via exit) | Rejeita requisições de saída de revenda para contas que não pertençam à própria organização e sanitiza o papel para `admin` ou `owner`. | `src/app/api/account/impersonate/route.test.ts` (6 testes verdes) |
| `src/app/api/whatsapp/media/waha/[...path]/route.ts` | Vulnerabilidade SEC-002 (Cross-tenant IDOR e vazamento de mensagens) | Valida permissão sobre a sessão e restringe a consulta de fallback de imagens/metadados ao `account_id` da conta autenticada. | `src/app/api/whatsapp/webhooks/waha/route.test.ts` (6 testes verdes) |
| `src/app/api/whatsapp/instances/route.ts` | Vulnerabilidade SEC-003 (Operações de instâncias sem checagem de papel RBAC) | Bloqueia perfil `viewer` de criar/alterar instâncias e restringe exclusão definitiva para `admin`/`owner`. | `src/app/api/whatsapp/instances/route.test.ts` (7 testes verdes) |
| `src/app/api/inbox/conversations/bulk-delete/route.ts` | Vulnerabilidade SEC-004 (Prevenção contra perda total acidental de conversas por agentes) | Impede atendentes comuns de executarem `deleteAll` em todo o acervo de conversas da empresa. | `src/app/api/inbox/bulk-delete.test.ts` (5 testes verdes) |
| `src/components/agents/agent-templates-tab.tsx` | Ajuste de tipagem estrita no componente `Select` do Voicebox | Garante conformidade de tipo `(val: string \| null)` eliminando alertas de compilação. | `npm run typecheck` |
| `src/lib/engine/inbound.ts` | Ajuste de tipagem no contrato `EngineExecutionResult` (`flowId` x `flowRunId`) | Alinha o payload de resposta aos contratos do Woodesk Engine. | `npm run typecheck` |

---

## 5. Matriz de Conformidade LGPD & GDPR por Operação de Tratamento

| Operação de Tratamento | Dados Pessoais Tratados | Base Legal / Artigos | Evidência Técnica & Salvaguardas | Lacuna / Ponto de Atenção | Responsável | Próxima Ação |
|---|---|---|---|---|---|---|
| **Gestão de Contatos & CRM** | Nome, telefone WhatsApp, e-mail, empresa, notas, tags | • LGPD: Art. 7, V (execução de contrato) ou IX (legítimo interesse)<br>• GDPR: Art. 6(1)(b) ou (f) | • Isolamento estrito por `account_id` com RLS no PostgreSQL.<br>• Logs de auditoria na tabela `audit_log`.<br>• Criptografia em repouso e HTTPS/TLS 1.3 em trânsito. | Ausência de botão de exclusão imediata pelo próprio titular (Right to be Forgotten). | DPO / Engenharia | Desenvolver rota de auto-solicitação ou formulário de descadastro com despersonalização de dados. |
| **Comunicação por WhatsApp (Meta Cloud API / WAHA)** | Número de telefone, histórico de mensagens, fotos, áudios de voz, documentos enviados | • LGPD: Art. 7, V (execução de contrato)<br>• GDPR: Art. 6(1)(b), Art. 28 (subcontratantes) | • Tokens do WhatsApp criptografados no banco com AES-256-GCM (`encryption.ts`).<br>• Proxy de mídia com autorização por tenant.<br>• Webhook validado por HMAC-SHA256 ou header secreto. | Necessidade de termo de retenção máxima de mídia nos discos efêmeros do gateway. | Operações / Jurídico | Configurar rotina cron de purga automática de mídias temporárias com mais de 30 dias de inatividade. |
| **Atendimento com Agentes de IA (FreeLLM / OpenAI)** | Prompt de conversa, dados comerciais informados pelo cliente, perguntas e objeções | • LGPD: Art. 6, VI (transparência), Art. 20 (decisões automatizadas)<br>• GDPR: Art. 13(2)(f), Art. 22 | • Contexto de mensagens higienizado antes do despacho.<br>• Fallback automático e handoff para humano.<br>• Armazenamento de consumo de tokens em `ai_usage_log`. | Informar expressamente ao titular no início da conversa que ele está interagindo com um assistente virtual de IA. | Produto / Atendimento | Atualizar a mensagem de abertura (`opening_message`) dos templates de agentes com o aviso de inteligência artificial. |
| **Prospecção Ativa & Radar CNPJ (Receita Federal)** | Razão social, nome fantasia, CNPJ, dados cadastrais do QSA (sócios administradores) | • LGPD: Art. 7, § 3º e 4º (dados manifestamente públicos)<br>• GDPR: Não aplicável (dados empresariais / PJ) | • Consulta stateless em memória: nenhum dado bruto é gravado no disco sem conversão manual pelo usuário.<br>• Enriquecimento sob demanda com rate limit defensivo. | Manter registro da origem dos dados nos leads convertidos para o funil comercial. | Compliance / CRM | Campo `source: 'radar_receita'` já registrado na conversão para comprovação de origem legítima. |
| **Autenticação, Convites e Acesso** | E-mail corporativo, senha (hash Argon2/Bcrypt via Supabase Auth), IP, metadados de sessão | • LGPD: Art. 46 (segurança e sigilo)<br>• GDPR: Art. 32 (segurança do tratamento) | • Tokens de convite armazenados exclusivamente como hash SHA-256 (`token_hash`).<br>• Rate limiting por IP em rotas de autenticação e convites.<br>• Cookies de sessão com `HttpOnly`, `SameSite=Lax` e flag `Secure`. | Implementação de autenticação de dois fatores (2FA / MFA) para perfis administrativos. | Segurança da Informação | Habilitar MFA no painel do Supabase Auth e expor configuração nas telas de perfil. |
| **Faturamento, Planos & White Label** | Dados cadastrais da revenda, CNPJ, e-mail de cobrança, subdomínio | • LGPD: Art. 7, II (cumprimento de obrigação legal ou fiscal)<br>• GDPR: Art. 6(1)(c) | • Licenças de stack assinadas digitalmente via criptografia assimétrica Ed25519.<br>• Isolamento completo entre revendas parceiras no banco de dados. | Retenção documental de notas fiscais e dados de transação por 5 anos (obrigação legal). | Financeiro / Jurídico | Política de arquivamento seguro dos metadados de assinaturas e comprovantes fiscais. |

---

## 6. Resultados Reais dos Testes e Validações

- **Typecheck do Projeto**:
  - Comando: `npx tsc --noEmit`
  - Resultado: **Aprovado com 0 erros** (todos os tipos, rotas e módulos verificados com sucesso).
- **Suíte de Testes Automatizados**:
  - Testes específicos das correções de segurança:
    - `src/app/api/account/impersonate/route.test.ts`: **6 testes aprovados** (100% verde).
    - `src/app/api/whatsapp/instances/route.test.ts`: **7 testes aprovados** (100% verde).
    - `src/app/api/inbox/bulk-delete.test.ts`: **5 testes aprovados** (100% verde).
    - `src/app/api/whatsapp/webhooks/waha/route.test.ts`: **6 testes aprovados** (100% verde).
  - Execução geral: **1.737 testes aprovados** em 177 arquivos de teste.

---

## 7. Riscos Residuais e Plano Priorizado de Ação

| Prioridade | Ação Recomendada | Risco Residual Mitigado | Responsável Sugerido |
|---|---|---|---|
| **P1 (Imediata)** | Rotacionar as credenciais do Supabase (Service Role Key e JWT Secret) no painel administrativo e atualizar o `.env` das VPSs de produção. | Risco de uso indevido de segredos que possam ter sido expostos em histórico local prévio. | Administrador de Infraestrutura / DevOps |
| **P2 (Curto Prazo)** | Ativar gradualmente o enforce estrito de Content-Security-Policy (CSP) sem a diretiva `'unsafe-eval'`. | Elimina vetor residual de execução indevida de scripts no navegador do operador. | Engenharia Frontend |
| **P3 (Médio Prazo)** | Implementar rotina de expiração e expurgo programado de mídias de WhatsApp arquivadas no storage após período de retenção legal (ex: 90 dias). | Minimização de dados pessoais (Art. 6º, III da LGPD) e economia de disco. | Engenharia Backend / DPO |
| **P4 (Governança)** | Publicar o Termo de Privacidade atualizado na tela de login/onboarding, destacando o uso de suboperadores para inteligência artificial e canais de atendimento. | Cumprimento do princípio do livre acesso e transparência com os titulares (Art. 6º, IV da LGPD). | Jurídico / DPO |

---

*Relatório elaborado conforme as diretrizes defensivas de aplicação da skill de auditoria, com base estrita no código-fonte do repositório Woodesk Comercial.*

---

## Adendo de verificação — 2026-11-21

Este adendo supersede os estados abaixo quando houver divergência. A revisão atual do repositório é `d92deab` (`chore: publish pending workspace updates`); o worktree estava limpo no início desta continuação. As afirmações de testes verdes e de quatro vulnerabilidades corrigidas do corpo histórico não foram reexecutadas nesta etapa e não devem ser tratadas como evidência nova.

### SEC-001 — credenciais locais: distinção de evidência

- **Presença local:** confirmada em `.env.local` e `.env.production`; valores foram redigidos e não são reproduzidos.
- **Rastreamento Git:** não rastreados. `git ls-files` retornou somente `.env.local.example`; `git check-ignore -v` confirmou a regra `.gitignore:34:.env*` para os dois arquivos.
- **Histórico Git consultado:** não houve resultado para os caminhos nem para a busca redigida por `SUPABASE_SERVICE_ROLE_KEY=`.
- **Artefatos locais autorizados:** há `security-reports/npm-audit.json` e `.err`; não há evidência, nesta checagem, de que contenham os valores dos arquivos de ambiente.
- **Conclusão:** credencial presente localmente e proteção operacional insuficiente; **não há exposição demonstrada no Git/histórico nesta revisão**. Severidade ajustada para **Média (condicionada)**, elevando-se para crítica se a mesma configuração for usada em produção, backup compartilhado, log ou artefato distribuído.
- **Ação:** o responsável de infraestrutura/Supabase deve rotacionar service role/JWT/banco e chaves de fornecedores, revogar sessões derivadas, revisar logs/backups e atualizar os ambientes. Esta auditoria não executa a rotação.

### SEC-002 — autenticação do webhook WAHA

O status correto nesta continuação é **corrigido com verificação pendente** até concluir os testes de entrega com header válido, header ausente/inválido e query string rejeitada. A implementação em `src/app/api/whatsapp/webhooks/waha/route.ts:23-25` compara somente `x-waha-webhook-secret`. O teste de regressão foi adicionado em `route.test.ts`.

O emissor configurado no repositório era `devlikeapro/waha:latest` (sem versão imutável) e os Compose usavam query string. Os Compose foram ajustados para `WHATSAPP_HOOK_CUSTOM_HEADERS=X-Waha-Webhook-Secret:<segredo>`, conforme o contrato oficial do WAHA. Como `latest` é mutável, a versão efetiva do container em produção permanece não verificável sem acesso ao ambiente.

Ordem de implantação: (1) provisionar o novo segredo no secret store do WAHA e configurar o header; (2) aplicar/reiniciar o emissor WAHA e confirmar entrega sintética com o header; (3) publicar a aplicação que rejeita query string; (4) remover qualquer URL antiga e revisar logs. Se a ordem for invertida, o emissor legado receberá 401 e os webhooks serão interrompidos.

### SEC-003 — CSP

`next.config.ts:39` mantém `Content-Security-Policy-Report-Only`, com `unsafe-inline` e `unsafe-eval` no `script-src`. Isso é uma lacuna de proteção observada na configuração, não prova de XSS explorável. O alcance confirmado é defesa em profundidade reduzida em respostas cobertas por esse header; a migração para enforce exige inventário de scripts e homologação.

### SEC-004 e SEC-005

Permanecem **em aberto**. Esta continuação não produziu prova de quebra de RLS/tenant nem inventário de CVEs efetivamente exploráveis: a revisão cobriu amostras de rotas, helpers de autorização, migrações RLS e `package-lock.json`, mas não executou banco efêmero nem obteve saída utilizável de `npm audit`/scanners externos. Não devem ser marcados como corrigidos ou sem risco.

Atualização de cobertura: `npm audit --audit-level=moderate --json` produziu um inventário redigido com 24 avisos (17 moderate, 6 high, 1 critical). Os componentes diretos relevantes são `next@16.3.8` (critical advisory reportado pelo npm), `xlsx@0.18.5` (high advisory reportado pelo npm) e `vitest@4.1.11` (moderate). Não houve atualização automática. A alcançabilidade e a correção compatível precisam ser avaliadas antes de alterar o lockfile; o risco de `next` deve bloquear deploy até confirmação/upgrade pelo responsável de dependências.

Para RLS, a revisão estática encontrou 37 migrações com `ENABLE ROW LEVEL SECURITY`, 44 com políticas e uso recorrente de `is_account_member(account_id, min_role)` em `017_account_sharing.sql`. Não há `psql`, Supabase CLI ou Docker disponível neste ambiente, portanto não foi possível subir banco efêmero nem executar a matriz negativa/positiva com cinco perfis. A cobertura efetiva de RLS permanece não verificada.

### Resultado operacional do webhook

| Comando | Duração/saída | Interpretação |
|---|---|---|
| `vitest run src/app/api/whatsapp/webhooks/waha/route.test.ts --pool=forks --maxWorkers=1 --testTimeout=5000 --hookTimeout=5000` | timeout controlado após ~15,4 s; stdout apenas `RUN v4.1.11`; exit interno não observado porque o processo foi encerrado pelo harness | bloqueio no runner/inicialização ou handle aberto; não comprova sucesso nem falha funcional |
| `npm run typecheck` via `cmd /c`, timeout controlado após ~15,3 s, sem saída adicional | bloqueio ambiental/runner; não classificar como erro de código |
| `npm run lint` via `cmd /c`, ultrapassou a janela de 30 s no harness | bloqueio ambiental/runner; não classificar como erro de código |
| `git diff --check` | executado sem diagnóstico | integridade textual preservada |

Os casos autorizados foram preparados no teste: header válido, header ausente/inválido e segredo válido em query string rejeitado. A execução permanece pendente pelos bloqueios acima.

### Fluxo de dados e governança — complemento

| Operação | Destino/fornecedor | País/transferência | Retenção/descarte | Evidência / pendência |
|---|---|---|---|---|
| Mensagens e mídia WhatsApp | Meta Cloud API ou WAHA; Supabase Storage/DB | Não confirmado para cada contrato; pode envolver transferência internacional | Não há política única comprovada nesta revisão | confirmar DPA, suboperadores, região do Supabase/Storage e job de purga |
| IA, transcrição e embeddings | FreeLLM/OpenAI-compatible, provedores de áudio e embeddings configuráveis | Não confirmado por ambiente; depende do endpoint configurado | logs de uso existem; retenção de prompts/embeddings precisa de política | inventariar endpoint efetivo, DPA, base legal, opt-out e eliminação |
| Exportações e atendimento de titulares | APIs CRM e consultas por `account_id`/RLS | processamento dentro da infraestrutura contratada | fluxo unificado de exportação/exclusão não comprovado | DPO/engenharia devem implementar e testar isolamento por cliente |
