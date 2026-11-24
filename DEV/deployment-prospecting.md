# Stack de prospecção B2B

## O que sobe em container

- `woocrm-gmaps-scraper`: scraper interno usado pelo WooChat, sem porta pública.
- `woocrm-overpass`: API local do OpenStreetMap, também sem porta pública.

## O que permanece externo

CNPJ.Today e CNPJ.ws são APIs HTTP externas. O WooChat as consome no backend usando
`CNPJ_TODAY_API_KEY` ou as credenciais configuradas na Central de Integrações.
Não existe imagem oficial dessas APIs para execução local.

## Configuração no Portainer

1. Crie/seleciona a rede externa `woo-network`.
2. Defina as variáveis obrigatórias em Secrets/Environment, especialmente
   `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL`, `ENCRYPTION_KEY`, `CNPJ_TODAY_API_KEY`
   e `AUTOMATION_CRON_SECRET`.
3. Defina `GOSOM_SCRAPER_URL=http://woocrm-gmaps-scraper:8080`.
4. Defina `OVERPASS_URL=http://woocrm-overpass/api/interpreter` somente depois de
   inicializar o volume OSM; a imagem precisa de dados para responder consultas.
5. Defina `PROSPECTING_DISCOVERY_URL` apenas quando houver um serviço real de
   descoberta por CNAE/município. Sem ele, o Radar não exibe dados simulados.

## Segurança

O compose colado anteriormente continha chaves de Supabase, banco, Resend, WAHA,
MinIO e provisionamento de domínio. Essas credenciais devem ser revogadas e
rotacionadas antes do deploy. Elas não foram copiadas para esta stack.

O arquivo `docker-compose.portainer.yml` usa `${VAR:?required}` para impedir
deploy incompleto. Cadastre os novos valores em Portainer → Stack → Environment
ou Docker Secrets antes de clicar em Deploy.
