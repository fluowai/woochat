# Integração com n8n — Woodesk Comercial

O **Woodesk Comercial** tem integração nativa com o **n8n**: cada conta
regista a sua **própria instância** (URL + chave de API) e escolhe
**quais fluxos** reagem aos eventos do CRM. Não há chave n8n global — cada
cliente usa a sua.

---

## 1. Ligar a sua instância n8n

**No n8n** (a sua instância):

1. Definições → **n8n API** → **Create an API key**.
2. Copie a chave. A API key herda as permissões do utilizador que a criou —
   crie-a com um utilizador que possa listar os fluxos.

**No Woodesk Comercial** (Configurações → **n8n**):

| Campo | O que é |
|---|---|
| **URL da instância** | O endereço base do seu n8n, ex. `https://n8n.suaempresa.com.br` |
| **Chave de API** | A chave criada no passo 1 (é guardada cifrada e nunca é mostrada outra vez) |
| **URL de webhooks** | *Opcional.* Preencha apenas se o n8n servir webhooks noutro endereço (variável `WEBHOOK_URL`) |

Depois de guardar, use **Testar ligação**. A verificação faz um
`GET /api/v1/workflows` — confirma que o host responde **e** que a chave
foi aceite.

> A chave é guardada cifrada (AES-256-GCM) e nunca é devolvida ao browser.
> Se a perder, crie outra no n8n e cole-a aqui de novo.

---

## 2. Escolher os seus fluxos

No painel **Configurações → n8n**, o cartão **Fluxos** lista os fluxos da
sua instância (botão **Sincronizar** para atualizar). Clique em
**Selecionar** num fluxo para escolher os eventos do CRM que o devem
iniciar.

Só fluxos com um nó **Webhook** podem ser iniciados pelo Woodesk — a
API pública do n8n não tem um endpoint para "executar fluxo", por isso o
gatilho é o que corre. O Woodesk deteta o tipo de gatilho sozinho:

| Gatilho no n8n | Pode ser iniciado pelo Woodesk? |
|---|---|
| `Webhook` | Sim — via `POST <base>/webhook/<caminho>` |
| `Schedule Trigger` | Não — corre no próprio n8n, no horário do n8n |
| `Manual Trigger` | Não — só o alguém no editor do n8n |
| `Execute Workflow` / outros | Não — não têm superfície HTTP |

### Eventos disponíveis

| Evento | Quando acontece |
|---|---|
| `message.received` | Chegou uma mensagem nova de um contacto |
| `message.status_updated` | Uma mensagem que enviou mudou de estado (entregue/lida/falhou) |
| `conversation.created` | Foi aberta uma conversa nova |

---

## 3. O que chega no seu n8n

O payload é **o mesmo** dos webhooks de saída do Woodesk, para poder
reaproveitar o código que já tenha:

```json
{
  "id": "0f6b0f0e-6f1a-4a9a-9a0a-0a2f7c1d4b21",
  "event": "message.received",
  "occurred_at": "2026-10-21T15:00:00.000Z",
  "account_id": "uuid-da-conta",
  "data": {
    "conversation_id": "uuid",
    "contact_id": "uuid",
    "whatsapp_message_id": "uuid",
    "content_type": "text",
    "text": "Olá!"
  }
}
```

Num nó **Code** do n8n, `$input.item.json` é exatamente este objeto.

### Autenticação do webhook

Se o seu nó Webhook pedir autenticação por cabeçalho (em vez de
`None`), preencha **Cabeçalho extra** (nome + valor) no diálogo de
seleção. O valor é guardado cifrado e enviado em cada disparo.

O nome do cabeçalho fica visível no formulário (o valor não). Se
apagar o nome, o cabeçalho é removido; se deixar o valor em branco
ao editar os eventos, o valor guardado é mantido.

> O webhook de produção do n8n só responde quando o fluxo está **ativo**
> no n8n. Se o fluxo estiver inativo, o disparo devolve 404 — o cartão
> "Fluxos" mostra o estado *Ativo no n8n* / *Inativo no n8n*.

---

## 4. Disparos manuais e histórico

- **Testar** num fluxo envia um evento de exemplo (`event:
  "woodesk.test"`) — útil para confirmar que o fluxo chegou a correr.
- O cartão **Execuções recentes** mostra cada tentativa de envio
  (data, evento, código HTTP, duração e erro, quando falhou).

---

## 5. Do n8n para o Woodesk (sentido inverso)

O n8n age sobre o Woodesk pela **API Pública v1**. Crie uma chave em
**Configurações → Chaves de API** (prefixo `woodesk_live_…`) e use-a
como `Authorization: Bearer` nas suas requisições.

### Enviar mensagem de WhatsApp

- **Method**: `POST`
- **URL**: `https://crm.suaempresa.com.br/api/v1/messages`
- **Headers**: `Authorization: Bearer woodesk_live_sua_chave_aqui`
- **Body**:

```json
{
  "to": "5511999998888",
  "text": "Olá! Sua consulta foi processada com sucesso."
}
```

### Criar ou atualizar contacto

- **Method**: `POST`
- **URL**: `https://crm.suaempresa.com.br/api/v1/contacts`
- **Body**:

```json
{
  "name": "João da Silva",
  "phone": "+5511999998888",
  "tags": ["Lead", "Imobiliário"]
}
```

Documentação completa da API: [`docs/public-api.md`](../public-api.md).

---

## 6. Notas de operação (self-hosted / on-premise)

A URL do n8n é fornecida por cada conta, e o servidor faz a requisição —
por isso, por omissão, **endereços privados e link-local são bloqueados**
(evita que uma conta use a integração para sondar a rede interna do
servidor). O operador do Woodesk liberta o que precisar:

```bash
# apenas a sua instância interna
N8N_ALLOWED_PRIVATE_HOSTS=n8n.internal,10.0.0.12

# ou toda a rede privada (on-premise)
N8N_ALLOW_PRIVATE_HOSTS=true
```

O endereço de metadados da cloud (`169.254.169.254`) continua bloqueado
mesmo no modo "toda a rede privada".
