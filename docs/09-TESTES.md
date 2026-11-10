# 09 - PLANO E MATRIZ DE TESTES (WOOTECH CRM)

## 1. Estratégia de Testes

```mermaid
graph TD
    UT[Testes Unitários - Vitest] --> IT[Testes de Integração & RLS]
    IT --> E2E[Testes de Ponta a Ponta - Playwright]
    E2E --> SecTest[Testes de Segurança & Cross-Tenant]
```

### 1.1. Pirâmide de Testes
1. **Testes Unitários:** Lógica pura de regras de papéis (`roles.test.ts`), normalização de números telefônicos E.164, formatação de moedas BRL, validação de schemas Zod e cálculos de SLA.
2. **Testes de Integração:** Rotas de API (`/api/account`, `/api/whatsapp`, `/api/telephony`, `/api/dialer`), garantia de persistência no Supabase e assinaturas criptográficas de webhook.
3. **Testes de Segurança (Negative Testing):** Tentativa intencional de um usuário da Empresa A acessar dados da Empresa B; tentativa de um Atendente executar ações restritas ao Supervisor ou Mega Admin.

---

## 2. Inventário de Suítes de Testes Existentes e Novas

| Arquivo de Teste | Camada | Objetivo |
|---|---|---|
| `src/lib/auth/roles.test.ts` | Unitário | Validação da hierarquia de papéis dos 5 perfis e predicados de capacidade. |
| `src/lib/whatsapp/webhook-signature.test.ts` | Unitário | Verificação criptográfica de integridade de webhooks HMAC-SHA256. |
| `src/lib/automations/engine.test.ts` | Unitário | Execução da máquina de estados e regras condicionais de automações. |
| `src/lib/flows/fallback.test.ts` | Unitário | Garantia de transbordo e fallback quando um nó falha. |
| `src/lib/telephony/state-machine.test.ts` | **NOVO** | Validação das transições de estados de chamada do softphone. |
| `src/lib/dialer/campaign.test.ts` | **NOVO** | Validação de regras de opt-out, tentativas máximas e janelas de contato. |
| `src/middleware.test.ts` | Integração | Validação de roteamento por papel e isolamento de domínios White Label. |

---

## 3. Critérios de Homologação (Quality Gates)
- **Gate 0 (Auditoria):** Baseline documentado, branch criada e decisões formalizadas.
- **Gate 1 (Fundação Visual & RBAC):** Testes de permissões e design system passando sem falhas.
- **Gate 2 (CRM & Inbox):** Fluxos de atendimento e Kanban validados com 100% de integridade referencial.
- **Gate 3 (Telefonia & Softphone):** Estado do softphone preservado durante roteamento e logs de chamadas registrados.
- **Gate 4 (Mega Admin & Revenda):** Testes de bloqueio entre tenants aprovados.

