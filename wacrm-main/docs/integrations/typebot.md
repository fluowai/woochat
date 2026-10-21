# Integração com Typebot — Woodesk Comercial

Integre fluxos conversacionais inteligentes criados no **Typebot** com a caixa de entrada do **Woodesk Comercial**.

---

## Arquitetura Recomendada

1. **Triagem no Typebot**: O cliente inicia a conversa via WhatsApp, o bot do Typebot coleta as preferências (tipo de imóvel, faixa de preço, localização).
2. **Transferência para o Woodesk**: Quando a triagem termina ou o cliente solicita atendente, o Typebot dispara um webhook HTTP para o Woodesk Comercial via API v1 (`POST /api/v1/contacts` e `POST /api/v1/conversations`).
3. **Atendimento Humano no Woodesk**: A conversa aparece na Caixa de Entrada com a tag "Triado por IA/Bot" e todas as respostas do formulário anexadas às notas internas do contato.

---

## Bloco de Webhook no Typebot

No nó de Webhook do Typebot, envie o payload:
- **URL**: `https://crm.suaempresa.com.br/api/v1/contacts`
- **Method**: `POST`
- **Headers**:
  - `Authorization`: `Bearer woodesk_live_sua_chave`
- **Body**:
```json
{
  "name": "{{Nome do Lead}}",
  "phone": "{{Telefone}}",
  "notes": "Preferência: {{Tipo de Imóvel}} | Orçamento: R$ {{Faixa de Valor}}",
  "tags": ["Typebot", "Qualificado"]
}
```
