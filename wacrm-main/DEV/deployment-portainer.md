# Implantação no Portainer / Docker Swarm — Woodesk Comercial

Este documento fornece o modelo pronto de stack Docker Compose para implantação rápida do **Woodesk Comercial** (Wootech) em ambientes gerenciados via Portainer ou Docker Compose/Swarm.

---

## Modelo de Stack (Portainer App Template)

Cole o conteúdo abaixo no editor de stacks do Portainer:

```yaml
version: '3.8'

services:
  woodesk:
    image: ghcr.io/wootech/woodesk-comercial:latest
    restart: unless-stopped
    ports:
      - '3000:3000'
    environment:
      - NODE_ENV=production
      - PORT=3000
      - HOSTNAME=0.0.0.0

      # Supabase
      - NEXT_PUBLIC_SUPABASE_URL=https://seu-projeto.supabase.co
      - NEXT_PUBLIC_SUPABASE_ANON_KEY=sua-anon-key
      - SUPABASE_SERVICE_ROLE_KEY=sua-service-role-key

      # Segurança e Criptografia
      - ENCRYPTION_KEY=sua-chave-hex-de-64-caracteres
      - META_APP_SECRET=seu-meta-app-secret

      # Localização e Marca
      - NEXT_PUBLIC_APP_LOCALE=pt
      - NEXT_PUBLIC_BRAND_NAME=Woodesk Comercial
      - NEXT_PUBLIC_BRAND_SHORT=Woodesk
      - NEXT_PUBLIC_BRAND_ORG=Wootech
      - NEXT_PUBLIC_SITE_URL=https://crm.suaempresa.com.br

      # Automações e Cron
      - AUTOMATION_CRON_SECRET=seu-segredo-de-cron-aqui
    healthcheck:
      test: ["CMD", "node", "-e", "fetch('http://localhost:3000/api/health').then((r)=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
      interval: 30s
      timeout: 5s
      retries: 3
      start_period: 20s
```

---

## Recomendações de Produção
1. **Proxy Reverso com TLS**: Recomendado utilizar Traefik, Nginx Proxy Manager ou Cloudflare Tunnel à frente da porta `3000`.
2. **Webhook do WhatsApp**: Aponte a URL de retorno no Meta for Developers para `https://crm.suaempresa.com.br/api/whatsapp/webhook`.
3. **Agendamento de Cron**: Configure um scheduler HTTP para chamar `GET https://crm.suaempresa.com.br/api/automations/cron` a cada 1 minuto com o header `Authorization: Bearer <AUTOMATION_CRON_SECRET>`.
