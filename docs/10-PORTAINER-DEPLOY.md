# 10 - GUIA DE DEPLOY VIA PORTAINER & DOCKER (WOOTECH CRM)

## 1. Visão Geral
O Wootech CRM foi conteinerizado em arquitetura multi-stage build (`Dockerfile`), otimizado para produção com Node.js 22 LTS em Alpine Linux, reduzindo o tamanho da imagem para menos de 180MB e com healthcheck nativo via `fetch`.

---

## 2. Deploy no Portainer (Stacks / Compose)

### 2.1. Passo a Passo no Portainer
1. Acesse o seu painel do **Portainer** (ex: `https://portainer.suaempresa.com.br`).
2. Vá em **Stacks** -> **Add stack**.
3. Nomeie a stack como `wootech-crm`.
4. Selecione **Web editor** ou **Repository**.
5. Cole o conteúdo de `docker-compose.yml`.
6. Na seção **Environment variables**, defina as variáveis obrigatórias:
   - `NEXT_PUBLIC_SUPABASE_URL`: URL do seu projeto Supabase (ex: `https://xyz.supabase.co`)
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`: Chave anônima pública do Supabase
   - `SUPABASE_SERVICE_ROLE_KEY`: Chave mestre de serviço do Supabase
   - `NEXT_PUBLIC_SITE_URL`: URL pública da plataforma (ex: `https://crm.wootech.com.br`)
   - `NEXT_PUBLIC_APP_LOCALE`: `pt`
   - `WHATSAPP_CALLING_ENABLED`: `false` (ou `true` se o sidecar WaCalls estiver ativo)
7. Clique em **Deploy the stack**.

---

## 3. Comandos CLI Diretos (Docker Compose)

```bash
# 1. Copie o arquivo de exemplo de variáveis de ambiente
cp .env.local.example .env.local

# 2. Preencha as credenciais do Supabase e chaves no .env.local
nano .env.local

# 3. Construa a imagem e suba os containers em background
docker compose up -d --build

# 4. Acompanhe os logs em tempo real
docker compose logs -f app
```

---

## 4. Verificação de Saúde (Healthcheck)
O container possui healthcheck nativo configurado:
- Intervalo: 30 segundos
- Timeout: 5 segundos
- Retentativas: 3
- Comando: checagem HTTP em `http://localhost:3000`
- Status no Portainer: `healthy`

