# ROADMAP TÉCNICO & ESTRATÉGICO DE EVOLUÇÃO DO WOOCHAT (30, 60 E 90 DIAS)

**Documento:** Plano Diretor de Desenvolvimento, Mitigação de Riscos e Marcos de Entrega  
**Empresa:** Wootech  
**Horizonte:** 90 Dias (Ciclos Quinzenais)  
**Classificação de Prioridades:**  
- **P0 — Crítico (Segurança, Isolamento e Estabilidade):** Itens obrigatórios para evitar falhas em produção, riscos regulatórios ou furos de isolamento multitenant.  
- **P1 — Alto Valor Comercial:** Recursos que geram diferenciação imediata, aumentam conversão de vendas e receita média por cliente (ARPU).  
- **P2 — Expansão & Omnichannel:** Novos canais, telefonia avançada e automações que consolidam o WooChat como plataforma corporativa completa.  

---

## 1. MATRIZ DE PRIORIZAÇÃO MULTICRITÉRIO

| Iniciativa / Funcionalidade | Prioridade | Valor Comercial | Benefício para o Cliente | Esforço Técnico | Risco Técnico | Custo de Infra | Dependência Externa |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Persistência Real de Chamadas (`call_records`)** | **P0** | Alto | Alto | Baixo (1 sem) | Baixo | Baixo | Nenhuma |
| **Estabilização do WebRTC do WooCalls** | **P0** | Altíssimo | Altíssimo | Médio (2 sem) | Médio | Baixo | Servidor STUN/TURN |
| **Distribuição de Leads Round-Robin** | **P1** | Altíssimo | Altíssimo | Baixo (1 sem) | Baixo | Nulo | Nenhuma |
| **Microserviço Voicebox com Kokoro (PT-BR)** | **P1** | Altíssimo | Muito Alto | Médio (2 sem) | Baixo/Médio | Baixo (CPU) | Nenhuma (Open Source) |
| **Widget de Chat ao Vivo para Sites** | **P1** | Alto | Muito Alto | Médio (2 sem) | Baixo | Baixo | Nenhuma |
| **Gateway de Pagamento Stripe / Asaas Real** | **P1** | Crítico | Médio | Médio (2 sem) | Baixo | Nulo | Stripe / Asaas API |
| **Discador PSTN Comercial (Adapter Telnyx/SIP)** | **P2** | Alto | Alto | Alto (3 sem) | Médio | Médio | Telnyx / Tronco SIP |
| **WhatsApp Business Calling Oficial (Meta)** | **P2** | Altíssimo | Alto | Alto (3 sem) | Médio/Alto | Médio | Meta Cloud API WABA |
| **Omnichannel Telegram & E-mail** | **P2** | Médio | Alto | Médio (2 sem) | Baixo | Baixo | Telegram Bot / IMAP |

---

## 2. CICLO 1: PRIMEIROS 30 DIAS — ESTABILIDADE, BLINDAGEM & CORE OPERACIONAL

### Objetivo do Ciclo
Eliminar dados mockados remanescentes, criar o histórico persistente de chamadas com RLS, implementar o roteamento inteligente de leads (Round-Robin) e estabilizar o canal de voz WooCalls com pipeline WebRTC real.

```mermaid
gantt
    title Roadmap WooChat — 30 Dias (Ciclo 1)
    dateFormat  YYYY-MM-DD
    section P0 Crítico
    Migration call_records & RLS          :a1, 2026-10-23, 7d
    Pipeline WebRTC Real WooCalls (ICE/SDP):a2, 2026-10-28, 12d
    section P1 Alto Valor
    Distribuição Round-Robin de Leads     :b1, 2026-10-25, 7d
    Integrar Kokoro-TTS no Composer       :b2, 2026-11-02, 10d
    section Validação
    Testes de Carga & Homologação         :c1, 2026-11-12, 8d
```

### Entregas Detalhadas (30 Dias)
1. **Migration & API de Histórico de Chamadas (`call_records`):**
   * *Ação:* Criar a tabela `call_records` no Supabase com isolamento de `account_id`, registrando `phone`, `direction` (inbound/outbound), `status` (completed, missed, busy), `duration_seconds`, `started_at`, `ended_at`, `agent_id`, `recording_url` e `ai_summary`.
   * *Critério de Aceite:* Substituir o array estático `MOCK_RECENT_CALLS` em `src/app/(dashboard)/calls/page.tsx` por consulta paginada real no Supabase com RLS estrito.
2. **Motor de Distribuição de Leads Round-Robin:**
   * *Ação:* Criar algoritmo de rodízio equilibrado entre operadores com status online (`member_presence`), vinculando o lead recebido via `/api/v1/leads` ou WhatsApp webhook automaticamente a um atendente da conta.
   * *Critério de Aceite:* Ao entrar 10 leads simultâneos, nenhum atendente disponível recebe mais que o quociente proporcional de leads e o evento é logado em `deal_events`.
3. **WebRTC Softphone Real no WooCalls (`wacalls-client.ts`):**
   * *Ação:* Substituir a simulação de temporizadores (`setTimeout` de 1.5s e 3.5s) por instância ativa de `RTCPeerConnection`, negociação de SDP (Offer/Answer), coleta de candidatos ICE e renderização do stream de áudio remoto do interlocutor em elemento `<audio autoPlay />`.
   * *Critério de Aceite:* Fazer e receber chamadas reais de áudio bidirecional entre o navegador do operador e o dispositivo WhatsApp pareado no daemon WooCalls, com som claro e medição de latência.
4. **Ativação do Microserviço Kokoro-TTS (PT-BR) no Composer:**
   * *Ação:* Provisionar contêiner do Voicebox com Kokoro-82M no `docker-compose.portainer.yml` e conectar o modal `VoiceSynthesizerModal` à rota `/api/voice/tts`.
   * *Critério de Aceite:* O atendente digita uma frase em português no inbox, clica em "Sintetizar", escuta a prévia em menos de 1,2 segundo e envia a mensagem de áudio para o cliente via WhatsApp.

---

## 3. CICLO 2: DE 31 A 60 DIAS — CONVERSÃO, AUTOMAÇÃO & DIFERENCIAÇÃO

### Objetivo do Ciclo
Habilitar o widget de chat ao vivo para captação de leads em sites, ativar o faturamento automático SaaS via Asaas/Stripe, implementar resumo automático de ligações por IA e estender o assistente de qualificação Hermes.

```mermaid
gantt
    title Roadmap WooChat — 60 Dias (Ciclo 2)
    dateFormat  YYYY-MM-DD
    section P1 Conversão
    Widget de Live Chat para Websites     :d1, 2026-11-20, 14d
    Gateway Real Asaas (PIX/Boleto/Cartão):d2, 2026-11-25, 12d
    Resumo de Conversas & Ligações com IA :d3, 2026-12-05, 10d
    section P2 Expansão
    Adapter de Telefonia PSTN (Telnyx)    :e1, 2026-12-01, 15d
    section Homologação
    Testes de Faturamento & Stacks         :f1, 2026-12-15, 6d
```

### Entregas Detalhadas (60 Dias)
1. **Widget de Chat ao Vivo para Sites (Live Chat JS):**
   * *Ação:* Desenvolver script leve (`embed.js`) que qualquer cliente insere no cabeçalho de seu site (imobiliária, e-commerce, prestador de serviço). Os chats abertos no site caem diretamente na mesma caixa de entrada do WooChat com histórico unificado.
   * *Critério de Aceite:* Mensagens enviadas no widget aparecem em menos de 500ms no inbox do atendente e o operador responde direto pelo WooChat.
2. **Integração Real de Billing (Asaas / Stripe):**
   * *Ação:* Implementar os métodos de produção em `src/lib/saas/gateway.ts`, conectando cobranças recorrentes via PIX, Boleto e Cartão de Crédito pelo Asaas (foco no mercado brasileiro) e Stripe para assinaturas internacionais.
   * *Critério de Aceite:* O cliente escolhe o plano na tela de upgrade, o webhook de confirmação recebe o evento `PAYMENT_CONFIRMED` e os limites da conta (`usage_counters`) são atualizados de forma atômica e segura.
3. **Resumo Automático e Próximos Passos de Conversas e Ligações com IA:**
   * *Ação:* Conectar o pipeline de áudio gravado e o histórico de mensagens ao motor Hermes para gerar automaticamente um cartão de resumo comercial anexado ao contato e ao negócio: *"Resumo: Cliente interessado no imóvel de 3 quartos, orçamento de até R$ 800 mil. Próximo passo: Enviar fotos do empreendimento até amanhã às 10h"*.
   * *Critério de Aceite:* Redução do tempo administrativo dos corretores/vendedores em pelo menos 70%.
4. **Adapter de Telefonia Comercial PSTN (Telnyx Voice):**
   * *Ação:* Desenvolver o driver de integração `TelnyxProvider` no discador, permitindo que o operador faça ligações telefônicas tradicionais para telefones celulares e fixos com click-to-call dentro do CRM, com tarifa competitiva de ~R$ 0,05/min.
   * *Critério de Aceite:* Ligação realizada do navegador para um celular comum com gravação salva automaticamente no MinIO S3.

---

## 4. CICLO 3: DE 61 A 90 DIAS — EXPANSÃO OMNICHANNEL & TELEFONIA AVANÇADA

### Objetivo do Ciclo
Consolidar a presença omnichannel com canais de Telegram e E-mail integrados, viabilizar a adesão técnica ao WhatsApp Business Calling oficial da Meta e habilitar orquestração de campanhas de voz automatizadas.

### Entregas Detalhadas (90 Dias)
1. **Integração com WhatsApp Business Calling (Meta Cloud API Oficial):**
   * *Ação:* Integrar com o protocolo oficial de Calling da Meta via WebRTC / SIP over TLS (`wa.meta.vc`), permitindo que a conta comercial oficial WABA receba chamadas de voz diretamente do aplicativo do cliente.
   * *Critério de Aceite:* Chamada recebida do WhatsApp toca no softphone do atendente no navegador com áudio em alta definição em codec Opus.
2. **Canais Telegram e E-mail Unificados na Caixa de Entrada:**
   * *Ação:* Adicionar drivers de canal para Telegram Bot API e sincronizador IMAP/SMTP para suporte por e-mail corporativo.
   * *Critério de Aceite:* O operador atende WhatsApp, Web Chat, Telegram e E-mail sem sair da tela do WooChat, com identificação clara do canal de origem por ícone visual.
3. **Vozes Personalizadas com Clonagem Zero-Shot Verificada:**
   * *Ação:* Habilitar o motor Chatterbox Multilingual ou Qwen3-TTS para que vendedores possam clonar sua própria voz com termo de consentimento LGPD gravado, gerando áudios personalizados em escala para campanhas de follow-up.
   * *Critério de Aceite:* Geração de notas de voz personalizadas com semelhança tímbrica auditável e registro de consentimento criptografado no banco de dados.

---

## 5. DEPENDÊNCIAS, RISCOS & PLANO DE CONTINGÊNCIA

| Risco Identificado | Impacto | Probabilidade | Estratégia de Mitigação |
| :--- | :--- | :--- | :--- |
| **Gargalo de CPU na síntese de voz (TTS)** | Alto | Média | Priorizar o motor ultraleve **Kokoro-82M** (350MB, execução rápida em CPU) antes de ligar modelos maiores de 1.7B parâmetros. |
| **Bloqueios de chips por disparos em massa no WhatsApp** | Altíssimo | Alta | Impor limites de cadência (delay aleatório entre disparos de 15 a 45s), limitar disparos frios ao canal Meta Cloud API oficial com templates HSM aprovados e educar clientes sobre opt-in prévio. |
| **Instabilidade de WebRTC por firewalls corporativos (Symmetric NAT)** | Médio | Alta | Provisionar contêiner do servidor Coturn (STUN/TURN) no cluster Swarm da Wootech para garantir relay de mídia quando o P2P direto for bloqueado. |
| **Vazamento ou perda de chaves de revenda white-label** | Crítico | Baixa | Manter a rotina de envelopamento DEK com a chave mestra da plataforma e exigir rotação semestral de segredos. |
