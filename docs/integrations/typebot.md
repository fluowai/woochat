# WooCRM Flows (Motor Typebot 100% White-label) — Wootech

Integração oficial de funis de atendimento e vendas utilizando o motor do Typebot 100% auto-hospedado e com a marca **WooCRM / Wootech**, sem nenhum vestígio visual ou técnico do software original.

---

## 1. Topologia de Domínios e Rede

Todos os serviços operam a partir do domínio canônico da empresa:
* **CRM / Painel de Atendimento:** `https://woocrm.wootech.com.br`
* **Criador Visual de Funis (Builder):** `https://builder.woocrm.wootech.com.br` (alias: `flows.woocrm.wootech.com.br`)
* **Motor de Execução / Webchat (Viewer):** `https://bot.woocrm.wootech.com.br`

Os containers rodam dentro da rede privada `woo-network` no Docker Swarm gerenciado pelo Portainer, com terminação SSL automática via Traefik e Let's Encrypt.

---

## 2. Ingestão Direta de Leads no Pipeline do CRM

Quando um lead conversa no WhatsApp ou no webchat e conclui o funil (ou atinge uma etapa de qualificação), o funil aciona o endpoint público do CRM para cadastrar o lead diretamente no pipeline de vendas:

* **Endpoint:** `POST https://woocrm.wootech.com.br/api/v1/leads`
* **Autenticação:** Header `Authorization: Bearer woodesk_live_...` (requer escopo `deals:write` ou `contacts:write`)
* **Headers:**
  * `Authorization`: `Bearer woodesk_live_SUA_CHAVE_AQUI`
  * `Content-Type`: `application/json`

### Exemplo de Payload no Bloco Webhook do Funil:
```json
{
  "name": "{{Nome}}",
  "phone": "{{Telefone}}",
  "email": "{{Email}}",
  "deal_title": "Lead Funil: {{Nome}} - {{Interesse}}",
  "value": {{Valor}},
  "currency": "BRL",
  "origin": "WooCRM Flows / WhatsApp",
  "tags": ["WooCRM Flows", "Qualificado"],
  "notes": "Interesse: {{Interesse}} | Orçamento: R$ {{Valor}}",
  "pipeline_id": "opcional-uuid-do-pipeline",
  "stage_id": "opcional-uuid-da-etapa"
}
```

### O que o CRM faz automaticamente:
1. **Deduplicação de Contato:** Localiza o contato pelo número internacional de telefone (ou cria um novo se não existir).
2. **Sincronização de Tags:** Atribui as tags especificadas (ex: `['WooCRM Flows', 'Qualificado']`).
3. **Resolução de Pipeline e Etapa:** Se você não informar `pipeline_id` ou `stage_id`, o sistema **automaticamente aloca o lead no pipeline principal da conta e na primeira etapa** ("Novo Lead"), garantindo que nenhum lead seja perdido por falta de configuração.
4. **Criação do Negócio (Deal):** Cria o negócio aberto no pipeline, atribuído à equipe, com valores, notas e origem rastreada.

---

## 3. Consultar Pipelines e Etapas Disponíveis

Para obter os IDs de pipelines e etapas configurados na sua conta para mapear no construtor de funis:
* **Método:** `GET https://woocrm.wootech.com.br/api/v1/leads`
* **Header:** `Authorization: Bearer woodesk_live_...` (requer `deals:read` ou `contacts:read`)

**Resposta:**
```json
{
  "ok": true,
  "data": {
    "pipelines": [
      {
        "id": "c7a8...",
        "name": "Funil Comercial",
        "stages": [
          { "id": "e1...", "name": "Novo Lead", "position": 0 },
          { "id": "e2...", "name": "Qualificado", "position": 1 },
          { "id": "e3...", "name": "Proposta Enviada", "position": 2 }
        ]
      }
    ]
  }
}
```

---

## 4. Script de Higienização e Geração de Imagens White-label

Para compilar imagens privadas do Typebot sem qualquer menção à marca original:
1. Acesse o diretório `scripts/typebot-whitelabel/`.
2. Execute o script de build:
   * **Linux/Mac:** `./build-images.sh`
   * **Windows:** `powershell -ExecutionPolicy Bypass -File .\build-images.ps1`
3. O script executa `rebrand.js`, removendo logos, favicons, menções "Typebot", desativando scripts de telemetria externa (PostHog) e compilando as imagens:
   * `ghcr.io/fluowai/woocrm-flows-builder:latest`
   * `ghcr.io/fluowai/woocrm-flows-viewer:latest`

---

## 5. Template de Funil Pronto para Uso

Um modelo completo em JSON pronto para importação direta no builder está disponível em:
[`docs/integrations/typebot/woocrm-lead-funnel-template.json`](./typebot/woocrm-lead-funnel-template.json)

Ele já vem estruturado com:
- Mensagens de boas-vindas;
- Coleta validada de nome, WhatsApp e e-mail;
- Botões interativos de escolha de interesse;
- Campo numérico de orçamento pretendido;
- Bloco final Webhook pré-configurado disparando para `/api/v1/leads`.
