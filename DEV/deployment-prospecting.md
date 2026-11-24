# Stack de Prospecção B2B — Wootech CRM / WooChat

## Arquitetura dos 5 repositórios + ferramentas gratuitas

### 1. Containers no Portainer (`docker-compose.prospecting.yml`)
- **`woocrm-gmaps-scraper`** (`gosom/google-maps-scraper:latest`): motor interno de extração Google Maps / sites (`GOSOM_SCRAPER_URL=http://woocrm-gmaps-scraper:8080`). Em modo `auto`, caso o container esteja offline, o WooChat faz fallback automático para OpenStreetMap / Overpass API.
- **`woocrm-overpass`** (`wiktorn/overpass-api:latest`, motor `drolbr/Overpass-API`): instância local da Overpass API inicializada com extrato Geofabrik (`sul-latest.osm.bz2` por padrão, configurável via `OVERPASS_PLANET_URL`). Conectada via `OVERPASS_URL=http://woocrm-overpass/api/interpreter`.
- **`woocrm-cnpj-db`** (`postgres:16-alpine`) + **`woocrm-cnpj-pipeline`** (`services/cnpj-pipeline/Dockerfile`, baseado em `caiopizzol/cnpj-data-pipeline`): banco PostgreSQL dedicado aos dados abertos da Receita Federal, conectado ao app via `CNPJ_DATABASE_URL`.

### 2. Execução local & atalho de compilações
- **`alexjesustech/dados-abertos-cnpj`**: script em `services/cnpj-pipeline/run-local-sqlite.ps1` para testar localmente em SQLite com retomada parcial, filtrar por cidade/CNAE/situação cadastral e exportar CSV para importar em **Prospecção → Importar Planilha**.
- **`jonathands/dados-abertos-receita-cnpj`**: atalho para obter compilações na aba Releases (conferir a competência comparando com a base oficial em `dados.gov.br`).

### 3. APIs e ferramentas gratuitas integradas na aba Prospecção
- **Overpass API / Overpass Turbo**: consulta gratuita em dados abertos OSM por município e categoria.
- **CNPJ.ws (`https://publica.cnpj.ws/cnpj/{cnpj}`)**: enriquecimento gratuito (até 3 req/min por IP) com suporte a chave comercial.
- **CNPJ.Today**, **Google Maps** e **LinkedIn**: atalhos contextuais em cada lead e pesquisa para validação de presença local, fotos, horários, avaliações e identificação de sócios/decisores.

## Configuração no Portainer

1. Crie/selecione a rede externa `woo-network`.
2. Defina as variáveis obrigatórias em Secrets/Environment, especialmente `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL`, `ENCRYPTION_KEY`, `AUTOMATION_CRON_SECRET` e `CNPJ_DB_PASSWORD`.
3. Defina `GOSOM_SCRAPER_URL=http://woocrm-gmaps-scraper:8080`.
4. Defina `OVERPASS_URL=http://woocrm-overpass/api/interpreter` após a inicialização do volume `overpass-db`.
5. Defina `CNPJ_DATABASE_URL=postgresql://cnpj:<SENHA>@woocrm-cnpj-db:5432/cnpj` após executar o perfil ETL (`docker compose -f docker-compose.prospecting.yml --profile etl run --rm woocrm-cnpj-pipeline`).
