# Arquitetura de integração WooChat

## Objetivo

O WooChat mantém o WACRM como camada de identidade, CRM, tenancy, planos,
white-label e experiência de marca. Os produtos externos entram como módulos:

- **ChatbotX**: atendimento omnichannel, inbox, fluxos, agentes de IA e sequências.
- **Postiz**: calendário editorial, agendamento, publicação e analytics de conteúdo.

## Contrato de integração

Cada módulo deve ser conectado por API/eventos, sempre com `organization_id` do
WooChat como contexto. Não duplicar autenticação, contatos, permissões ou cobrança.

## Isolamento de WhatsApp

O WhatsApp do ChatbotX/Engine fica deliberadamente isolado e não deve receber
credenciais, sessões, webhooks ou números próprios. Meta Cloud API e WAHA são
operados exclusivamente pelo WACRM. O Engine recebe eventos de entrada do WACRM
e devolve comandos; quando precisa enviar uma mensagem, o callback contém
`conversation_id` e o WACRM executa o envio pelo provedor oficial ou não oficial
já configurado para aquela conversa.

Não configurar no Engine integrações ou tokens de WhatsApp. O contrato de
transporte é: WACRM = canal e persistência; Engine = orquestração.

Eventos mínimos:

- `contact.created` / `contact.updated`
- `conversation.created` / `conversation.message.created`
- `lead.qualified`
- `content.scheduled` / `content.published`
- `campaign.completed`

## Variáveis de ambiente

```env
CHATBOTX_BASE_URL=http://chatbotx:3000
CHATBOTX_API_TOKEN=
POSTIZ_BASE_URL=http://postiz:5000
POSTIZ_API_TOKEN=
```

As URLs são opcionais no WACRM. A ausência delas não pode impedir o CRM ou o
atendimento humano de funcionar.

## Ordem de implantação

1. Subir o WACRM na porta 1609 e validar login, CRM e inbox.
2. Subir o ChatbotX como serviço separado e validar canais/webhooks.
3. Subir o Postiz como serviço separado e validar publicação/agendamento.
4. Criar adaptadores autenticados e idempotentes no WACRM.
5. Sincronizar contatos e eventos por organização.
6. Homologar permissões, isolamento RLS, retries e observabilidade.

## Licenciamento

O Postiz é AGPL-3.0 e o ChatbotX combina MIT com áreas enterprise comerciais.
Antes de distribuir uma versão modificada, manter os avisos legais, publicar o
código correspondente exigido pela AGPL e separar qualquer código enterprise.
