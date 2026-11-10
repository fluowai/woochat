# TESTES AUTOMATIZADOS E CRITÉRIOS DE ACEITE
## PLATAFORMA INTEGRADA WOOTECH (WOOCHAT / WOODESK)

**Data de Atualização:** 09 de Novembro de 2026  
**Status Atual da Suíte:** **143 arquivos de teste, 1.570 testes, 100% aprovados** no Vitest (`npm test`).  
**Padrão de Qualidade:** Política de **Zero Regressão**. Nenhuma nova funcionalidade pode quebrar os testes pré-existentes.

---

## 1. PIRÂMIDE DE TESTES E METODOLOGIA

O projeto adota uma pirâmide de testes automatizados rigorosa dividida em três camadas:

1. **Testes Unitários de Baixo Nível (Fast Feedback - < 5 segundos):**
   - Funções puras de cálculo de pontuação de ICP, parsing de CNPJ, normalização de telefone E.164, templates de texto, criptografia AES-256 e validação de esquemas Zod.
2. **Testes de Integração de Serviços (Mocking de I/O externo):**
   - Rotação de Round-Robin, simulação de chamadas ao Supabase com políticas RLS, processamento de filas de cadência, webhooks de WhatsApp (Whatsmeow e Meta) e simulação de responses da LLM.
3. **Testes de Contrato de APIs e Rotas Next.js:**
   - Teste de chamadas HTTP aos Route Handlers (`/api/v1/leads`, `/api/whatsapp/send`, `/api/platform/licenses`) validando headers de autenticação, respostas JSON e códigos de status HTTP (200, 400, 401, 403, 404, 500).

---

## 2. MATRIZ DE TESTES AUTOMATIZADOS PARA AS NOVAS FUNCIONALIDADES

| Módulo | Arquivo de Teste Previsto | Escopo e Cenários Cobertos | Critério de Aceite |
| :--- | :--- | :--- | :--- |
| **Credenciais Tenant** | `src/lib/integrations/tenant-integrations.test.ts` | 1. Criptografia e decriptografia AES-256 de chaves.<br>2. Mascaramento visual em respostas.<br>3. Isolamento estrito entre tenants distintos. | Nenhuma chave pode ser retornada em texto claro em consultas regulares. |
| **Consulta CNPJ** | `src/lib/prospecting/cnpj-service.test.ts` | 1. Parsing correto de resposta de CNPJ da Receita.<br>2. Identificação de sócios administradores (QSA).<br>3. Reutilização de cache relacional sem nova chamada. | CNPJs repetidos na mesma conta não podem gerar requisição de rede externa. |
| **Importação XLSX** | `src/lib/contacts/parse-xlsx.test.ts` | 1. Leitura de arquivos `.xlsx` binários.<br>2. Mapeamento de colunas com acentos e variações.<br>3. Deduplicação por telefone e e-mail. | Rejeição graciosa de arquivos corrompidos sem derrubar a aplicação. |
| **Scoring de ICP** | `src/lib/icp/scoring-engine.test.ts` | 1. Ponderação de regras fiscais (CNAE, Porte, UF).<br>2. Combinação com nota semântica da IA.<br>3. Atribuição de Tier A (80+), B (50-79) e C (<50). | A pontuação deve ser determinística para dados estruturados iguais. |
| **Motor de Cadências** | `src/lib/cadences/engine.test.ts` | 1. Cálculo de delay entre etapas em dias úteis.<br>2. Respeito às janelas de horário comercial.<br>3. Limite diário máximo de envios por conta. | Nenhuma mensagem pode ser enviada fora da janela de horário permitida. |
| **Stop on Reply** | `src/lib/cadences/stop-on-reply.test.ts` | 1. Recebimento de mensagem inbound de lead em cadência.<br>2. Transição imediata de status para `responded`.<br>3. Cancelamento automático de todos os passos futuros. | Zero disparos posteriores após o recebimento comprovado da resposta. |
| **E-mail Outbound** | `src/lib/email/outbound-provider.test.ts` | 1. Formatação de headers RFC e encadeamento em thread.<br>2. Inserção de link de descadastro (Opt-out).<br>3. Validação de credenciais SMTP/IMAP. | E-mails devem conter cabeçalho `List-Unsubscribe` obrigatório. |
| **Agente SDR** | `src/lib/ai/sdr-agent.test.ts` | 1. Extração de sinais BANT (Budget, Authority, Need, Timing).<br>2. Identificação de objeções comerciais.<br>3. Inserção correta de link de agenda. | O agente nunca pode prometer preços ou condições não existentes na base RAG. |

---

## 3. PROCEDIMENTO DE EXECUÇÃO E VALIDAÇÃO TÉCNICA

### 3.1 Executar a Suíte Completa de Testes
```bash
npm test
# ou via Vitest diretamente:
npx vitest run
```

### 3.2 Executar Testes em Modo Observador Durante o Desenvolvimento (Watch Mode)
```bash
npx vitest src/lib/prospecting/
```

### 3.3 Checagem Estrita de Tipagem TypeScript
```bash
npm run typecheck
```

### 3.4 Checagem de Linting e Formatação
```bash
npm run lint
```

---

## 4. CRITÉRIOS DE ACEITE PARA MERGE E DEPLOY EM PRODUÇÃO

Antes de qualquer entrega ou migração de ambiente para produção, a alteração deve satisfazer 100% dos seguintes requisitos:
1. **Passagem sem Erros:** Todos os testes unitários e de integração executados com status verde (`pass`).
2. **Zero Erros de Tipagem:** `tsc --noEmit` executando com zero erros.
3. **Migração Idempotente:** Todas as migrations SQL no PostgreSQL devem usar `IF NOT EXISTS`, `ON CONFLICT` e constraints bem definidas, sem perda de dados existentes.
4. **Respeito aos Perfis de Acesso:** Testes comprovando que o Operador não acessa rotas de Admin, e o Admin não acessa rotas globais de Mega Admin.
5. **Compatibilidade com Docker:** O build do contêiner `docker build` deve finalizar com sucesso sem dependências ausentes.

