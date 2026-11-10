# SEGURANÇA, PRIVACIDADE E CONFORMIDADE COM A LGPD
## PLATAFORMA INTEGRADA WOOTECH (WOOCHAT / WOODESK)

**Data da Política Técnica:** 09 de Novembro de 2026  
**Finalidade:** Estabelecer as salvaguardas arquiteturais, criptográficas e jurídicas que garantem conformidade com a Lei Geral de Proteção de Dados Pessoais (Lei nº 13.709/2018 - LGPD), segurança contra vazamentos e isolamento entre empresas.

---

## 1. BASES LEGAIS PARA PROSPECÇÃO B2B (OUTBOUND)

Na prospecção ativa voltada exclusivamente a empresas (B2B), a coleta e o tratamento de contatos corporativos fundamentam-se nas seguintes bases legais da LGPD:

1. **Legítimo Interesse (Art. 7º, IX da LGPD):**
   - Aplicável ao contato comercial inicial com decisores de pessoas jurídicas (diretores, gerentes, sócios), desde que a oferta guarde relação estrita com a atividade econômica da empresa prospectada.
   - **Teste de Balanceamento (LIA - Legitimate Interest Assessment):** O contato deve ser profissional, sem teor invasivo, utilizando canais de comunicação comerciais da empresa (e-mail corporativo, telefone público da sede).
2. **Dados Manifestamente Públicos pelo Titular (Art. 7º, § 4º da LGPD):**
   - Dados disponibilizados publicamente pela própria empresa ou pelo titular em seu site corporativo, cadastro na Receita Federal (CNPJ público) e redes profissionais abertas.
3. **Direito de Oposição e Opt-out Obrigatório (Art. 18, IX da LGPD):**
   - É mandatório fornecer ao titular um canal simples, gratuito e instantâneo para solicitar o descadastro de suas informações e a interrupção imediata de qualquer comunicação.

---

## 2. MECANISMOS DE PRIVACIDADE E DESCADASTRO (OPT-OUT)

### 2.1 Lista de Supressão Universal por Tenant (`suppression_list`)
- O sistema mantém uma tabela relacional de supressão por empresa:
  ```sql
  CREATE TABLE suppression_list (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    phone_normalized TEXT,
    email_normalized TEXT,
    reason TEXT NOT NULL DEFAULT 'user_opt_out',
    created_at TIMESTAMPTZ DEFAULT now(),
    UNIQUE(account_id, phone_normalized),
    UNIQUE(account_id, email_normalized)
  );
  ```
- **Bloqueio em Nível de Motor (Pre-flight Check):** Antes de disparar qualquer e-mail, mensagem de WhatsApp ou criar tarefa de cadência, o worker consulta a lista de supressão. Se o destinatário constar na lista, o disparo é cancelado com status `suppressed_opt_out`.

### 2.2 Descadastro no E-mail (Link One-Click)
- Todos os e-mails enviados pelo motor de cadências incluem no cabeçalho e no rodapé:
  - Header padrão RFC 8058: `List-Unsubscribe: <https://crm.dominio.com.br/api/public/opt-out?token=...>`
  - Rodapé legível: *"Caso não queira mais receber nossos comunicados corporativos, clique aqui para cancelar o recebimento."*
  - O clique adiciona o e-mail imediatamente à lista de supressão sem exigir login ou preenchimento de formulários extensos.

### 2.3 Descadastro no WhatsApp (Comandos Textuais)
- Se o destinatário responder à mensagem com palavras-chave de recusa (ex: *"parar"*, *"descadastrar"*, *"não tenho interesse"*, *"remova meu número"*), o middleware de NLP marca a cadência como interrompida e adiciona o número à lista de supressão.

---

## 3. ARQUITETURA DE SEGURANÇA E PROTEÇÃO DE DADOS

### 3.1 Criptografia de Credenciais no Banco de Dados (AES-256)
- Atendendo à exigência de cadastro de chaves e variáveis pelo frontend por cada empresa, o banco de dados armazena segredos usando criptografia simétrica AES-256-GCM:
  - A chave mestra de encriptação (`ENCRYPTION_KEY`) fica isolada em variável de ambiente do servidor e nunca é salva no banco.
  - Campos sensíveis (senhas SMTP, tokens de API de IA, chaves do Google Places) são cifrados antes da escrita (`INSERT/UPDATE`) e decifrados apenas em memória durante a execução do worker.
  - Ao serem exibidos na interface do usuário, os valores são mascarados (`sk-****`).

### 3.2 Isolamento Multi-Tenant via Row-Level Security (RLS)
- O PostgreSQL aplica RLS nativo em 100% das tabelas.
- Um usuário da **Empresa A** sob nenhuma circunstância consegue consultar, modificar ou apagar dados da **Empresa B**, mesmo que tente forjar chamadas de API ou alterar identificadores no frontend.
- Todas as queries geradas pela aplicação injetam o contexto do tenant através do JWT assinado do Supabase Auth.

### 3.3 Trilha de Auditoria Imutável (`audit_log`)
- Todas as operações sensíveis são registradas em log de auditoria permanente:
  - Quem executou (`user_id`, `actor_role`).
  - O que foi feito (`action: export_leads, delete_contact, update_keys, view_license`).
  - Qual entidade foi afetada (`target_id`, `details`).
  - IP de origem e timestamp ISO 8601.
- Os logs de auditoria não possuem permissão de `UPDATE` ou `DELETE` para nenhum usuário regular.

### 3.4 Rate Limiting e Prevenção contra Abuso
- Endpoints de autenticação, webhooks e consultas públicas possuem limitadores de requisição baseados em janela deslizante em memória e Redis para conter ataques de força bruta ou negação de serviço (DoS).

---

## 4. DIRETRIZES DE RETENÇÃO E EXCLUSÃO DE DADOS
1. **Direito ao Esquecimento (Art. 18, VI da LGPD):**
   - O sistema oferece ao Administrador da conta a funcionalidade de anonimização ou exclusão definitiva de contatos.
   - Ao executar a exclusão, os dados pessoais (nome, telefone, e-mail) são removidos ou substituídos por hash unidirecional em todas as tabelas vinculadas (`contacts`, `conversations`, `messages`, `deals`), preservando apenas métricas financeiras agregadas.
2. **Backups e Recuperação de Desastres:**
   - Snapshots diários automatizados do PostgreSQL com retenção em múltiplos data centers.
   - Criptografia em repouso (at-rest) habilitada no cluster de banco de dados e nos buckets do MinIO S3.

