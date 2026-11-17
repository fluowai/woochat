# Plano de migração para WAHA

## Estado atual

O motor não oficial anterior foi removido do código ativo. A aplicação permanece sem um conector QR até a implementação do WAHA; a API de instâncias responde `410` durante essa transição.

## Objetivo

Adicionar um provider WAHA isolado, mantendo o provider Meta e reutilizando o contrato atual de envio, recebimento, mídia e canais multiempresa.

## Escopo proposto

1. Fixar a versão/imagem do WAHA e definir o engine suportado (`WEBJS`, `NOWEB` ou `GOWS`) após um teste de estabilidade e consumo.
2. Provisionar o serviço WAHA no compose/Portainer com autenticação, volume persistente por ambiente, rede interna e healthcheck.
3. Criar `waha-provider.ts` implementando o contrato `WhatsAppProvider`, com timeout, retry seguro, normalização de erros e idempotência.
4. Criar adaptadores de sessão: criar, iniciar, parar, obter status, QR/screenshot e logout; persistir o vínculo em `whatsapp_channels` sem guardar sessão no frontend.
5. Criar webhook WAHA autenticado, validando assinatura/origem, normalizando mensagens, contatos, grupos, mídias e status para o modelo CRM.
6. Reativar a tela Canais com estados loading, QR, conectado, desconectado, erro e reconexão; remover qualquer fallback mock em produção.
7. Adicionar testes unitários do provider, testes de contrato dos payloads, integração com webhook e um smoke test E2E de sessão + envio.

## Decisões que precisam ser confirmadas antes da implementação

- Engine WAHA inicial e política de upgrade.
- WAHA compartilhado por tenant ou uma instância por stack/reseller.
- Persistência: volume Docker, S3/MinIO ou armazenamento próprio do WAHA.
- Estratégia de mídia e retenção.
- Contrato de webhook e autenticação entre WAHA e CRM.

## Critérios de aceite

- Uma sessão consegue ser criada, pareada por QR, consultada e encerrada pelo CRM.
- Mensagens recebidas entram em `messages`/`conversations` com `account_id` correto e sem duplicação.
- Texto, imagem, áudio, vídeo e documento enviados pelo CRM retornam erro normalizado e persistem o resultado.
- Uma falha/reinício do WAHA não expõe credenciais nem mistura sessões de tenants.
- `npm run typecheck`, `npm run lint` e `npm test` passam; o smoke test documenta o ambiente necessário.

## Referência

O repositório oficial descreve o WAHA como uma API HTTP para WhatsApp, com múltiplos engines e múltiplas sessões por container: https://github.com/devlikeapro/waha
