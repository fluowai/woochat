# 08 - PLANO DE MIGRAÇÃO E REVERSIBILIDADE (WOOTECH CRM)

## 1. Princípios de Migração
1. **Zero Downtime:** Nenhuma migração deve travar tabelas inteiras ou remover colunas existentes que quebrem código em produção.
2. **Adição Progressiva:** Novos campos e tabelas são criados inicialmente com valores padrão ou nulos opcionais.
3. **Compatibilidade Reversa:** O código TypeScript continuará compatível com as contas criadas no WACRM anterior; a migração promove automaticamente contas existentes para o tipo `company` com role `company_admin`.
4. **Scripts de Rollback:** Toda migração SQL incremental possui seu respectivo script de reversão (`.down.sql`).

---

## 2. Estratégia de Migração do Esquema de Banco de Dados

### 2.1. Nova Migração `060_wootech_roles_and_resellers.sql`
- **Operações:**
  - Criação da tabela `resellers` se não existir.
  - Adição segura de valores ao enum `account_role_enum`:
    ```sql
    ALTER TYPE account_role_enum ADD VALUE IF NOT EXISTS 'mega_admin';
    ALTER TYPE account_role_enum ADD VALUE IF NOT EXISTS 'reseller_admin';
    ALTER TYPE account_role_enum ADD VALUE IF NOT EXISTS 'company_admin';
    ALTER TYPE account_role_enum ADD VALUE IF NOT EXISTS 'supervisor';
    ```
  - Adição de colunas opcionais em `accounts`:
    - `reseller_id UUID REFERENCES resellers(id) ON DELETE SET NULL`
    - `account_type TEXT DEFAULT 'company'`
    - `status TEXT DEFAULT 'active'`
    - `max_agents INT DEFAULT 10`
    - `max_channels INT DEFAULT 2`
  - Atualização retrocompatível da função `is_account_member(account_id, min_role)` para considerar o ranking hierárquico ampliado.

### 2.2. Script de Rollback (`060_wootech_roles_and_resellers.down.sql`)
- Remoção das colunas adicionadas e restauração da definição de função anterior se necessário.

---

## 3. Estratégia de Migração de Interface e Design
1. Os tokens de cores em `src/app/globals.css` são atualizados para os valores corporativos do Wootech CRM.
2. As classes semânticas (`bg-primary`, `text-primary`, `bg-background`) passam a refletir o novo padrão visual instantaneamente em todas as telas existentes, sem necessidade de editar manualmente cada componente React.
3. A barra de navegação passa a inspecionar as permissões do usuário logado e exibe seções contextuais de acordo com o papel.

