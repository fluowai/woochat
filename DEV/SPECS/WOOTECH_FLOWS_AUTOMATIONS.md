# Plano de implementação — Wootech Flows

## Objetivo

Transformar a aba Automações em um centro de automações nativo da Wootech, aproveitando o editor e o motor Hermes já existentes.

## Escopo da primeira entrega

- Painel com busca, filtro por estado e resumo de execução.
- Biblioteca de modelos brasileiros.
- Modelo persistido de versão/publicação para automações.
- Variáveis documentadas e usadas pelo editor existente.
- Histórico operacional acessível a partir da listagem.
- Nenhuma alteração destrutiva no motor atual.

## Fases posteriores

1. Nodes de PIX, Voicebox, Typebot e integrações externas.
2. Subfluxos, versionamento completo e modo de teste.
3. Fila dedicada com retry/idempotência por efeito externo.
4. Bridge opcional para n8n.

## Critérios de aceite

- Busca filtra pelo nome e descrição sem nova requisição.
- Filtros mostram todas, ativas, pausadas e rascunhos corretamente.
- O painel informa total, ativas, execuções e falhas recentes.
- Modelos brasileiros podem iniciar uma automação existente.
- A migração é aditiva e idempotente.
- Lint, typecheck, testes e build passam.
