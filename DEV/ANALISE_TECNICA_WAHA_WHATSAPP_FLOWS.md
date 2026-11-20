# Relatório Técnico: Análise do WAHA e Viabilidade de Implementação de WhatsApp Flows no WACRM

**Data**: 20/11/2026  
**Status**: Análise Concluída & Roadmap Definido  
**Classificação**: Arquitetura de Integrações WhatsApp / Automações  
**Autor**: Orquestrador (para o Maestro)

---

## 1. Sumário Executivo

A presente análise avaliou a viabilidade técnica, arquitetural e operacional de implementar o recurso **WhatsApp Flows** utilizando o **WAHA (WhatsApp HTTP API)** como provedor no ecossistema **WACRM**.

### Conclusão Direta
* **WhatsApp Flows Nativos da Meta via WAHA (QR Code / Web)**: **INVIÁVEL TECNICAMENTE E NÃO RECOMENDADO**. O WhatsApp Flows é um recurso proprietário e exclusivo da API Oficial da Meta (Cloud API / On-Premises API). O WAHA emula uma conexão WhatsApp Web (multi-device via Baileys/Puppeteer), protocolo que **não possui autorização, infraestrutura nem suporte criptográfico** para renderizar telas nativas de Flow. Forçar stanzas dessa natureza em sessões Web acarreta falha de renderização no app do cliente e **altíssimo risco de banimento imediato** do número.
* **Cenário Real do WACRM**: O WACRM foi projetado com uma arquitetura **Dual-Provider** (`meta` para API Oficial e `waha` para conexão QR Code). Isso abre duas oportunidades de implementação de altíssimo valor e sem riscos.

### Caminhos Recomendados
1. **Para canais conectados via WAHA (QR Code)**: Implementar **Micro-Flows Webview (Hosted Form)** ou **Enquetes Nativas (Polls)**. O bot envia um link assinado que abre um formulário web instantâneo no navegador do celular (com visual idêntico ao WhatsApp / White-label Woodesk) e devolve as respostas em tempo real para o CRM.
2. **Para canais conectados via Provedor Oficial (`meta`)**: Implementar o suporte nativo a **Meta WhatsApp Flows** no `meta-api.ts` e no Flow Builder do WACRM, aproveitando a infraestrutura oficial que o sistema já possui.

---

## 2. Anatomia e Estado Atual do WAHA no WACRM

### 2.1. O que é o WAHA (`devlikeapro/waha`)
O WAHA é um gateway HTTP RESTful que estabelece conexões com o WhatsApp através do protocolo de dispositivos vinculados (WhatsApp Web Multi-Device), operando sobre três possíveis motores (*engines*):
1. **`NOWEB` (Baileys)**: Conexão direta via WebSockets TCP. É o motor padrão configurado no compose do WACRM (`docker-compose.waha.yml`). Baixo consumo de memória (~80MB a 120MB), porém sujeito a restrições de stanzas do protocolo Web.
2. **`WEBJS` (whatsapp-web.js)**: Executa uma instância headless do Chromium via Puppeteer. Consome mais recursos (~300MB-500MB por sessão).
3. **`GOWS` (Whatsmeow)**: Motor nativo em Go focado em alta vazão de mensagens.

### 2.2. Integração no WACRM Hoje
* **Contrato de Provedores (`src/lib/whatsapp/providers/types.ts`)**: O WACRM abstrai os provedores via interface `WhatsAppProvider`. No caso do WAHA (`waha-provider.ts`), os recursos declarados são:
  ```typescript
  const capabilities: ProviderCapabilities = {
    text: true,
    media: true,
    templates: false,
    qrConnect: true,
    reactions: true,
    typingIndicator: true,
    interactiveButtons: false, // Não suportado confiavelmente pelo WAHA
    interactiveLists: false,   // Não suportado confiavelmente pelo WAHA
    statusCallbacks: true,
    inboundWebhooks: true,
    requiresApprovedTemplates: false,
  };
  ```
* **Fallback Gracioso no Motor de Fluxos (`src/lib/flows/meta-send.ts`)**: Quando uma mensagem interativa com botões ou listas é disparada para um canal WAHA, o CRM faz a conversão automática para texto estruturado:
  ```text
  *Título do Menu*
  
  1️⃣ Opção A
  2️⃣ Opção B
  3️⃣ Opção C
  
  👉 Responda com o número ou título da opção desejada.
  ```
* **Webhook e Normalização (`src/app/api/whatsapp/webhooks/waha/route.ts`)**: O WACRM já normaliza o identificador canônico (`remoteJidAlt` para resolver `@lid`), baixa e espelha mídias no Supabase Storage e encaminha os eventos para a engine de fluxos (`dispatchInboundToFlows`) e IA (`dispatchInboundToAiReply`).

---

## 3. O que é o WhatsApp Flow (Meta WhatsApp Flows)?

O **WhatsApp Flows** é a tecnologia lançada pela Meta para permitir formulários ricos e multi-telas diretamente dentro do aplicativo de WhatsApp dos usuários (Android, iOS e Web).

```mermaid
sequenceDiagram
    autonumber
    actor Cliente as Cliente (App WhatsApp)
    participant Meta as Meta Cloud API
    participant CRM as Servidor WACRM (Flow Endpoint)

    CRM->>Meta: POST /v21.0/{phone_number_id}/messages (interactive.type = "flow")
    Meta->>Cliente: Mensagem Interativa com Botão CTA (ex: "Preencher Formulário")
    Cliente->>Meta: Abre Flow (Disparo de tela)
    Meta->>CRM: POST /api/whatsapp/flows/endpoint (Payload criptografado RSA/AES)
    CRM->>Meta: Resposta com dados da tela (Campos, Dropdowns, DatePicker)
    Meta->>Cliente: Renderiza formulário nativo na tela do WhatsApp
    Cliente->>Meta: Conclui envio do formulário
    Meta->>CRM: Webhook com "interactive.nfm_reply" (JSON com todas as respostas)
    CRM->>CRM: Atualiza Lead / Deal no Pipeline do WACRM
```

### Componentes Obrigatórios do Meta Flows:
1. **Flow JSON**: Especificação declarativa de telas, componentes (`TextInput`, `Dropdown`, `DatePicker`, `Checkbox`, `RadioButtons`) e navegação.
2. **Registro WABA**: O fluxo deve ser registrado na conta oficial de negócios (WhatsApp Business Account) via Graph API (`POST /v21.0/{waba_id}/flows`).
3. **Data Exchange Endpoint com Criptografia Assimétrica**:
   - Chave RSA de 2048 bits cadastrada na Meta.
   - Cada requisição do usuário chega ao servidor criptografada com chave de sessão AES-128-GCM protegida pela chave pública RSA.
   - O servidor deve decodificar, processar e re-criptografar a resposta.
4. **Mensagem Interativa e NFM Reply**: Mensagem enviada com payload específico de `flow` e retorno através de `messages[0].interactive.nfm_reply`.

---

## 4. Análise de Viabilidade: WAHA vs WhatsApp Flows

### Por que NÃO é viável rodar Meta WhatsApp Flows via WAHA?

| Pilar de Avaliação | Requisito do WhatsApp Flows | Realidade no WAHA | Diagnóstico |
| :--- | :--- | :--- | :--- |
| **Protocolo de Rede** | Meta Graph API (Cloud API) | WhatsApp Web Multi-Device Socket | **Incompatível**: O protocolo Web não possui o endpoint de orquestração de Flows. |
| **Autenticação** | WABA ID verificado pela Meta | Número de telefone/chip físico (QR Code) | **Incompatível**: Flows pertencem a uma WABA registrada no Meta Business Suite. |
| **Suporte na API do WAHA** | Envio de mensagens tipo `flow` | Suporta texto, arquivos, mídias e polls | **Inexistente**: O WAHA não possui rota nem parsing para mensagens do tipo `flow`. |
| **Renderização no App** | O app do WhatsApp decodifica o `flow_id` e valida com a Meta | Clientes Web não são autorizados a disparar telas corporativas | **Falha de UX**: No destinatário, aparece a mensagem: *"Mensagem não suportada nesta versão"*. |
| **Segurança da Conta** | 100% oficial e homologado | Protocolo não oficial sujeito a detecção antispam | **Alto Risco de Ban**: Injeção forçada de stanzas de fluxo em sockets web acarreta suspensão do número. |

> [!CAUTION]
> **Risco de Banimento**: Tentativas de contornar a API oficial e forçar o envio de stanzas de `InteractiveMessage.Flow` em bibliotecas não-oficiais como Baileys causam banimento quase imediato do número pelo sistema de detecção de anomalias da Meta.

---

## 5. Matriz de Soluções para o WACRM

Para atender à necessidade do usuário de coletar informações estruturadas de clientes no WhatsApp, comparamos as abordagens viáveis:

| Critério | 1. Micro-Flows Webview (WACRM) | 2. Meta Flows Oficial (`meta`) | 3. WACRM Flow Builder (Chatbot) |
| :--- | :--- | :--- | :--- |
| **Compatível com WAHA (QR Code)** | **Sim (100%)** | Não (Exclusivo Cloud API) | **Sim (100%)** |
| **Compatível com Meta Cloud API** | **Sim (100%)** | **Sim (100%)** | **Sim (100%)** |
| **Experiência Visual (UX)** | Telas ricas no navegador mobile | Telas nativas dentro do app | Conversa passo a passo no chat |
| **Validação de Campos Complexos** | Instantânea (CPF, Data, Máscaras) | Boa (regras do Flow JSON) | Via lógica de bot e regex |
| **Risco de Banimento** | **Zero** (envia mensagem de texto/link) | **Zero** (API Oficial) | **Zero** |
| **Custo de Mensagens** | Apenas custo da sessão WAHA (Grátis) | Taxa de conversa Meta | Conforme o provedor utilizado |
| **Esforço de Implementação** | Baixo/Médio (1 a 2 sprints) | Médio (2 sprints: RSA + Flow JSON) | **Já existente no WACRM** |

---

## 6. Arquitetura das Soluções Propostas

### Proposta A: Micro-Flows Webview (A Melhor Solução para Canais WAHA)
Permite que o WACRM ofereça formulários de alta conversão sem depender das restrições da Meta:

1. **Disparo no WhatsApp**:
   O bot do WAHA envia uma mensagem personalizada:
   ```text
   Olá {{nome}}! Para darmos continuidade ao seu atendimento, por favor confirme alguns dados no link abaixo:
   👉 https://app.woocrm.com/f/sec_9a8f7b6c5d4e
   ```
2. **Interface do Usuário (Mobile-First)**:
   * Abre no navegador nativo do celular instantaneamente.
   * Interface limpa, com a paleta de cores e logotipo da empresa (White-label Woodesk/Wootech).
   * Suporte a campos de agendamento (calendário), upload de fotos/documentos, CPF/CNPJ com máscara e validação.
3. **Sincronização em Tempo Real com o WACRM**:
   * O formulário submete os dados direto na API `/api/flows/public/submit`.
   * Atualiza os campos do contato (`contacts`) e move o deal para o estágio correto no funil (`deals`).
   * A conversa no WhatsApp recebe automaticamente a notificação: *"Perfeito! Recebemos suas informações. Em instantes um consultor falará com você."*

### Proposta B: WhatsApp Flows Oficial no Provedor Meta
Para contas oficiais com API da Meta configurada no WACRM:

1. **`src/lib/whatsapp/meta-api.ts`**:
   Adicionar a função `sendFlowMessage`:
   ```typescript
   export async function sendFlowMessage(args: {
     phoneNumberId: string;
     accessToken: string;
     to: string;
     flowId: string;
     flowToken: string;
     flowCta: string;
     bodyText: string;
     screenName?: string;
   }): Promise<MetaSendResult>;
   ```
2. **Rota do Data Exchange Endpoint (`src/app/api/whatsapp/flows/endpoint/route.ts`)**:
   Implementar a descriptografia RSA (com `crypto.privateDecrypt` e AES-GCM) para responder às requisições dinâmicas de telas enviadas pela Meta.
3. **Novo Bloco no Flow Builder (`src/components/flows/flow-builder.tsx`)**:
   Adicionar o nó `"WhatsApp Flow (Meta)"`, permitindo que o gestor selecione um `flow_id` criado no Meta Business e mapeie as respostas para os campos do lead.

---

## 7. Recomendações e Próximos Passos para o Maestro

1. **Não tentar forçar o WhatsApp Flows da Meta dentro do container WAHA**:
   Manter a estabilidade operacional do WAHA no WACRM, evitando riscos desnecessários de banimento de chips.
2. **Implementar a Solução A (Micro-Flows Webview)** se a demanda for coletar formulários em massa em números conectados por QR Code / WAHA.
3. **Implementar a Solução B (Meta Flows Oficial)** se o objetivo for habilitar formulários nativos em clientes que utilizam a WhatsApp Cloud API Oficial.
4. **Habilitar Enquetes Nativas (`sendPoll`) no WAHA**:
   Para opções rápidas de 1 toque (1 a 12 opções), utilizar o endpoint de enquetes do WAHA, que é 100% suportado em chats normais sem risco de ban.
