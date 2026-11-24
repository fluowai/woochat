# Pipeline de CNPJ & Prospecção — Wootech CRM

Esta pasta conecta todos os repositórios da stack de prospecção B2B ao WooChat / Wootech CRM:

1. **`alexjesustech/dados-abertos-cnpj` (Teste Local / SQLite)**
   - Script auxiliar: `services/cnpj-pipeline/run-local-sqlite.ps1`
   - Baixa os dados da Receita Federal para SQLite com retomada parcial, permite filtrar por cidade, CNAE e situação cadastral (`02 = ATIVA`) e exportar CSV para importar diretamente em **Prospecção → Importar Planilha**.
2. **`jonathands/dados-abertos-receita-cnpj` (Atalho de Releases)**
   - Disponibiliza compilações na aba Releases para acelerar a ingestão. Confira sempre a competência do release comparando com a base oficial em `dados.gov.br`.
3. **`caiopizzol/cnpj-data-pipeline` (Portainer / PostgreSQL Dedicado)**
   - Definido no `docker-compose.prospecting.yml` como `woocrm-cnpj-db` + `woocrm-cnpj-pipeline` (`--profile etl`).
   - Quando `CNPJ_DATABASE_URL` é configurado no `woocrm-app`, o **Radar CNPJ** e a **Consulta CNPJ** consultam esse PostgreSQL dedicado diretamente em tempo real.
4. **`drolbr/Overpass-API` (`wiktorn/overpass-api`)**
   - Definido no `docker-compose.prospecting.yml` como `woocrm-overpass`.
   - Conectado ao app via `OVERPASS_URL=http://woocrm-overpass/api/interpreter`. Sem essa variável, o app usa os endpoints públicos gratuitos da Overpass API.
5. **`gosom/google-maps-scraper`**
   - Definido no `docker-compose.portainer.yml` e `docker-compose.prospecting.yml` como `woocrm-gmaps-scraper`, conectado via `GOSOM_SCRAPER_URL=http://woocrm-gmaps-scraper:8080`.
   - Se o container estiver offline em modo `auto`, o WooChat faz fallback automático para OpenStreetMap/Overpass.
