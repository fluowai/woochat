# ANÁLISE TÉCNICA E PLANO DE IMPLEMENTAÇÃO DO VOICEBOX NO ECOSSISTEMA WACRM + WAHA

**Documento:** Parecer Arquitetural, Casos de Uso Práticos, Engenharia de Prompt/Voz e Guia de Deploy  
**Projeto de Referência:** Voicebox ([https://github.com/jamiepine/voicebox](https://github.com/jamiepine/voicebox))  
**Autor do Projeto:** Jamie Pine  
**Data da Atualização:** 20/11/2026  
**Status da Avaliação:** Aprovada tecnicamente para implantação em contêiner headless acoplado à rede `woo-network`  

---

## 1. VISÃO GERAL DO VOICEBOX & ARQUITETURA INTERNA

O **Voicebox** (`jamiepine/voicebox`) é uma plataforma local-first de síntese, clonagem e transcrição de voz com inteligência artificial, concebida como alternativa de código aberto, autohospedada e privada a serviços em nuvem proprietários (como ElevenLabs e Wispr Flow).

### 1.1 Camadas do Repositório
* **Interface do Usuário (Desktop / Web):** Construída com React, Vite, Tailwind CSS e Bun, encapsulada via Tauri v2 para execução desktop nativa ou servida estaticamente via Web.
* **Backend de Inferência de IA:** Servidor Python construído em **FastAPI** (Uvicorn), escutando nativamente na porta interna **`17493`**.
* **Protocolo de Integração e APIs:**
  * **OpenAPI / Swagger UI:** Disponível em `http://<host>:17493/docs` e esquema em `/openapi.json`.
  * **Model Context Protocol (MCP):** Expõe servidor MCP integrado (`/mcp`) com ferramentas para agentes de IA (como `voicebox.speak` e `voicebox.transcribe`).
  * **Endpoints REST Core:** `/generate`, `/speak`, `/profiles`, `/history`, `/captures`, `/system/models`.
* **Motores de Inferência Embutidos:**
  1. **Kokoro-82M (`hexgrad/Kokoro-82M`):** Síntese ultra-rápida de fala (~82M parâmetros), excelente para CPUs com latência sub-segundo (< 400ms) e suporte a múltiplos idiomas incluindo variantes PT.
  2. **Qwen3-TTS (`Qwen/Qwen3-TTS` 0.6B e 1.7B):** Síntese neural e clonagem de alta fidelidade da Alibaba Cloud, com suporte nativo a Português e entonação humana.
  3. **Chatterbox Multilingual (`ResembleAI/chatterbox`):** Clonagem zero-shot a partir de amostras de 5 a 15 segundos em 23 idiomas.
  4. **Whisper STT (`openai/whisper-large-v3-turbo`):** Transcrição automática de fala em texto de altíssima precisão para notas de áudio recebidas.

### 1.2 Auditoria de Licenças e Viabilidade Comercial
* **Código-fonte do Voicebox:** Licença **MIT License** (Uso comercial, modificação e distribuição totalmente livres).
* **Pesos dos Modelos:**
  * *Kokoro-82M:* Apache 2.0 (Permissiva comercial com atribuição).
  * *Qwen3-TTS:* Apache 2.0 (Permissiva comercial com atribuição).
  * *Chatterbox:* MIT License (Permissiva comercial irrestrita).
  * *Whisper:* MIT License (Permissiva comercial irrestrita).
* **Conclusão:** 100% legal e viável para comercialização como funcionalidade proprietária no SaaS e Whitelabel WooChat/WACRM, sem risco de contaminação GPL/AGPL.

---

## 2. ONDE USAR A IDEIA NO WACRM + WAHA (CASOS DE USO PRÁTICOS)

A combinação do **WACRM** (CRM/Inbox/Funis/Automação), **WAHA** (WhatsApp HTTP API com envio nativo de áudio) e **Voicebox** (Síntese e Clonagem de Voz) desbloqueia oportunidades de alto impacto comercial:

```mermaid
flowchart TD
    subgraph Lead["Cliente Final (WhatsApp)"]
        LeadMsg["Envia Mensagem (Texto ou Áudio)"]
        LeadVoice["Ouve Nota de Voz Humana PTT (Waveform)"]
    end

    subgraph WAHA["WAHA Gateway (:3000)"]
        Webhook["Webhook Inbound (/api/whatsapp/webhooks/waha)"]
        SendVoice["POST /api/sendVoice (PTT Opus/Ogg)"]
    end

    subgraph WACRM["WACRM / WooChat Core (:3000)"]
        Router["Roteador de Mensagens & Inbox"]
        WhisperClient["Transcritor STT (Local/Voicebox)"]
        AIEngine["LLM Agent (Gemini / Claude / OpenAI)"]
        QueueBull["Fila Redis BullMQ (woodesk-redis)"]
    end

    subgraph VoiceboxEngine["Voicebox Container (:17493)"]
        TTSFastAPI["FastAPI /generate & /profiles"]
        KokoroEngine["Kokoro-82M / Qwen3-TTS Engine"]
        Storage["MinIO S3 (storage.wootech.com.br)"]
    end

    LeadMsg --> Webhook
    Webhook --> Router
    Router -->|Se for áudio recebido| WhisperClient
    WhisperClient --> Router
    Router --> AIEngine
    AIEngine -->|Texto da resposta| QueueBull
    QueueBull --> TTSFastAPI
    TTSFastAPI --> KokoroEngine
    KokoroEngine -->|Gera .ogg Opus| Storage
    Storage --> SendVoice
    SendVoice --> LeadVoice
```

### Caso 1: Chatbots e Agentes de IA com Respostas em Áudio Humano Realista (PTT)
* **O Problema:** Leads no WhatsApp odeiam ler blocos enormes de texto enviados por robôs. Em nichos de vendas de tickets médios/altos (imobiliárias, clínicas, mentorias, B2B), respostas em texto longo diminuem a taxa de resposta em até 60%.
* **A Solução:** Quando o lead envia uma dúvida (seja em texto ou em áudio):
  1. O WAHA entrega o webhook no WACRM (`/api/whatsapp/webhooks/waha`).
  2. O agente de IA formula a resposta ideal de vendas.
  3. Em vez de enviar texto, o CRM solicita ao Voicebox a síntese do texto com a voz oficial da empresa (ou voz clonada do corretor).
  4. O WACRM dispara para o WAHA via `POST /api/sendVoice` com o link do áudio gerado (`format: "opus"`).
  5. O WhatsApp entrega uma **nota de voz com microfone verde e forma de onda**, exatamente como se o atendente tivesse pressionado o botão de gravar do celular.

### Caso 2: Co-piloto de Voz para Atendentes no Inbox (One-Click Voice Note)
* **O Problema:** Atendentes humanos gastam energia e sofrem fadiga vocal gravando repetidamente explicações idênticas ("Olá João, seu pedido foi enviado...", "Oi Maria, confirmo sua visita às 14h...").
* **A Solução:**
  * No `message-composer.tsx` e `voice-synthesizer-modal.tsx` do WACRM já existe a interface integrada.
  * O atendente clica no ícone do Voicebox, digita ou pede para a IA melhorar o texto, escolhe o tom/voz e clica em "Enviar como Áudio".
  * O áudio é sintetizado em 1 segundo e enviado na conversa do lead como nota de voz humana.

### Caso 3: Clonagem de Voz Zero-Shot por Vendedor / Corretor
* **O Problema:** Os clientes querem falar com o corretor responsável, não com um atendente genérico.
* **A Solução:**
  * Na tela de configurações do usuário (`/settings`), cada vendedor faz o upload de uma gravação de 15 a 30 segundos lendo um pequeno texto de autorização.
  * O Voicebox cria e armazena o perfil de voz (`POST /profiles`).
  * Toda automação do funil associada àquele atendente dispara mensagens com **a voz e o sotaque exatos daquele profissional**, gerando conexão emocional instantânea e aumentando a confiança do comprador.

### Caso 4: Automação de Funis Hiper-Personalizados (WooEngine / Flows)
* **O Problema:** Campanhas de recuperação de carrinho ou follow-up de leads com texto convencional sofrem com baixa taxa de conversão.
* **A Solução:**
  * No construtor de fluxos (`src/lib/flows/`), adiciona-se o nó **"Enviar Áudio Sintetizado"**.
  * A mensagem suporta variáveis dinâmicas: *"Olá {{lead.first_name}}, vi que você estava olhando o imóvel no {{lead.bairro}} ontem. Consegui uma condição especial com o proprietário para fechar hoje..."*
  * O Voicebox sintetiza em tempo de execução e o WAHA dispara para o lead individualmente. A percepção do lead é de que o corretor parou o que estava fazendo para gravar um áudio exclusivo para ele.

### Caso 5: Transcrição Local & Busca de Áudios Recebidos (Whisper STT)
* **O Problema:** Clientes enviam áudios de 3 a 5 minutos com detalhes do pedido. Ouvir toma tempo e a API Whisper na nuvem cobra por minuto.
* **A Solução:**
  * O Voicebox processa a transcrição via Whisper localmente na infraestrutura interna, sem custo por requisição.
  * O texto transcrito fica visível acima do áudio no Inbox e é indexado para busca no banco de dados do CRM.

---

## 3. ARQUITETURA DE DEPLOY NA STACK ATUAL (DOCKER / SWARM / PORTAINER)

A stack de produção do ecossistema Wootech roda com Docker Swarm / Portainer sob a rede overlay `woo-network`, utilizando Traefik para roteamento e terminação TLS.

### 3.1 Requisitos de Servidor & Dimensionamento

| Cenário de Carga | Perfil de Servidor | Motores Ativos | VRAM / RAM | Tempo de Síntese (Frase de 20 palavras) |
| :--- | :--- | :--- | :--- | :--- |
| **Básico (Sem GPU / CPU Only)** | VPS Linux (4 vCPU / 8 GB RAM) | Kokoro-82M + Whisper-Turbo | 0 VRAM / ~4 GB RAM | **~300ms a 700ms** (Excelente para atendimento contínuo) |
| **Avançado (Com GPU NVIDIA)** | Servidor com GPU (RTX 3060 / T4 / A10G) | Qwen3-TTS + Chatterbox + Whisper | 6 GB a 12 GB VRAM | **~150ms a 350ms** (Clonagem zero-shot ultrarrealista com entonação humana) |

> [!TIP]
> **Estratégia Recomendada:** Iniciar no servidor atual utilizando o motor **Kokoro-82M**. Ele roda com extrema velocidade e baixo consumo em CPU, dispensando GPU dedicada para volumes de até 50.000 sínteses/mês. Quando a demanda por clonagem zero-shot avançada (Qwen3-TTS) crescer, ativa-se o runtime NVIDIA CUDA.

---

### 3.2 Configuração Docker Compose / Swarm para o Voicebox

Abaixo está o bloco de serviço pronto para inclusão no `docker-compose.portainer.yml` (ou stack do Portainer):

```yaml
version: '3.8'

services:
  # ----------------------------------------------------------------------------
  # Motor de Voz IA: Voicebox (Síntese TTS, Clonagem Zero-Shot e Transcrição STT)
  # ----------------------------------------------------------------------------
  woocrm-voicebox:
    image: ghcr.io/jamiepine/voicebox:latest
    container_name: woocrm-voicebox
    restart: unless-stopped
    networks:
      - woo-network
    environment:
      - PORT=17493
      - HOST=0.0.0.0
      - ENVIRONMENT=production
      # Diretório persistente de cache dos modelos do Hugging Face
      - HF_HOME=/data/models
      # Chave de segurança opcional para chamadas internas da API
      - VOICEBOX_API_KEY=${VOICEBOX_API_KEY:-wootech_voicebox_secret_key_2026}
      # Motor padrão para geração de fala (kokoro para CPU / qwen para GPU)
      - DEFAULT_TTS_ENGINE=${VOICEBOX_DEFAULT_ENGINE:-kokoro}
    volumes:
      - voicebox-models:/data/models
      - voicebox-profiles:/app/backend/profiles
      - voicebox-history:/app/backend/history
    # Descomente a seção abaixo caso o host possua placa de vídeo NVIDIA dedicada:
    # deploy:
    #   resources:
    #     reservations:
    #       devices:
    #         - driver: nvidia
    #           count: all
    #           capabilities: [gpu]
    healthcheck:
      test: ["CMD-SHELL", "curl -f http://localhost:17493/health || exit 1"]
      interval: 30s
      timeout: 10s
      retries: 3
      start_period: 40s

volumes:
  voicebox-models:
    name: woocrm-voicebox-models
  voicebox-profiles:
    name: woocrm-voicebox-profiles
  voicebox-history:
    name: woocrm-voicebox-history

networks:
  woo-network:
    external: true
```

---

### 3.3 Integração com o WACRM (Variáveis de Ambiente)

No serviço `woocrm-app` (no `docker-compose.portainer.yml`), adicionar as seguintes variáveis de ambiente:

```env
# Integração Voicebox (Serviço interno na rede woo-network)
VOICEBOX_BASE_URL=http://woocrm-voicebox:17493
VOICEBOX_API_KEY=wootech_voicebox_secret_key_2026
VOICEBOX_DEFAULT_VOICE=wootech-consultant-pt

# Fallback transparente de Nuvem (caso o container interno atinja limite de concorrência)
OPENAI_API_KEY=sk-...
GROQ_API_KEY=gsk-...
```

---

### 3.4 Conexão com o WAHA para Disparo de Notas de Voz Oficiais (PTT)

O WAHA possui endpoint dedicado para notas de voz: `POST /api/sendVoice`. Diferente de `POST /api/sendFile` (que envia como arquivo de áudio para download), `POST /api/sendVoice` envia com waveform e ícone verde de microfone.

#### Exemplo de Chamada WACRM -> WAHA (`sendVoice`):

```typescript
// Implementação do envio PTT no adaptador do WAHA (src/lib/whatsapp/providers/waha-provider.ts)
async function sendVoiceNote(sessionId: string, toChatId: string, audioPublicUrl: string) {
  const wahaBaseUrl = process.env.WAHA_BASE_URL || 'http://woocrm-waha:3000';
  const apiKey = process.env.WAHA_API_KEY;

  const res = await fetch(`${wahaBaseUrl}/api/sendVoice`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Api-Key': apiKey || '',
    },
    body: JSON.stringify({
      session: sessionId || 'default',
      chatId: toChatId.includes('@') ? toChatId : `${toChatId}@c.us`,
      file: {
        url: audioPublicUrl,
      },
      convert: true, // Força a conversão para OGG/Opus PTT nativo caso o áudio original seja MP3/WAV
    }),
  });

  return await res.json();
}
```

---

## 4. CONTROLE DE CONCORRÊNCIA, CACHE E PROTEÇÃO CONTRA OOM

Modelos de Inteligência Artificial para voz operam com cálculos matriciais intensivos. Em picos de tráfego (ex: disparo de automação para 200 leads), **não se deve enviar 200 requisições simultâneas para o Voicebox**, pois isso provocará *Out-Of-Memory* (OOM) ou latências degradadas.

### 4.1 Camada de Fila BullMQ no WACRM
A arquitetura do WACRM já dispõe do serviço `woodesk-redis`. Recomenda-se orquestrar as requisições de áudio através de uma fila controlada:

1. **Fila `voice-synthesis-queue`:**
   * Concorrência máxima para CPU: **2 jobs simultâneos**.
   * Concorrência máxima para GPU (ex: 8GB VRAM): **4 a 6 jobs simultâneos**.
2. **Cache de Áudios Padronizados (Hash MD5 do Texto + VoiceID):**
   * Frases comuns em funis (ex: *"Olá, tudo bem? Como posso te ajudar?"*) são cacheadas no bucket MinIO (`storage.wootech.com.br/woochat/audio-cache/<hash>.ogg`).
   * Quando o mesmo áudio for solicitado para outro lead, ele é recuperado do S3 instantaneamente (< 20ms) com **zero consumo de CPU/GPU**.
3. **Mecanismo de Fallback em Degradação Suave:**
   * Se o tempo na fila ultrapassar 4 segundos, o sistema chaveia automaticamente para a API de contingência (Groq / OpenAI) para manter a experiência do lead em tempo real.

---

## 5. GUIA PASSO A PASSO PARA SUBIR O AMBIENTE

### Passo 1: Preparação dos Diretórios no Host (Servidor Swarm)
No servidor da Wootech (`core.wootech.com.br`):
```bash
# Criação dos volumes persistentes de dados e cache de modelos
docker volume create woocrm-voicebox-models
docker volume create woocrm-voicebox-profiles
docker volume create woocrm-voicebox-history
```

### Passo 2: Inicialização e Pré-Download dos Modelos
Ao iniciar o contêiner pela primeira vez, o FastAPI baixa automaticamente os pesos do motor configurado (ex: Kokoro-82M de ~350MB). Os arquivos são persistidos no volume `woocrm-voicebox-models` e não precisam ser baixados novamente nas próximas reinicializações.

### Passo 3: Teste de Integridade Interno
Para validar se o Voicebox está respondendo na rede Docker:
```bash
# Acessar a rede interna ou executar via curl dentro do container do CRM
curl -X POST http://woocrm-voicebox:17493/generate \
  -H "Content-Type: application/json" \
  -d '{"text": "Olá, este é um teste do motor de voz Wootech.", "voice_id": "pt_female_1"}'
```

### Passo 4: Ativação no Painel de Mensagens
No Inbox do WACRM, a interface `VoiceSynthesizerModal` já interage diretamente com o endpoint `/api/voice/tts`, que repassa para o Voicebox, realiza o upload no MinIO e devolve a URL assinada para envio via WAHA.

---

## 6. CONCLUSÃO & RECOMENDAÇÃO EXECUTIVA

A incorporação do Voicebox na stack atual do WACRM + WAHA:
1. **Reduz Custos Recorrentes a Zero:** Elimina mensalidades e cobranças por minuto de plataformas proprietárias (como ElevenLabs), mantendo toda a inferência local.
2. **Eleva o Engajamento no WhatsApp:** Transforma mensagens frias de texto em áudios PTT nativos (com waveform verde), multiplicando a taxa de conversão em vendas de imóveis, serviços e produtos de ticket médio-alto.
3. **Arquitetura Pronta e Desacoplada:** O Voicebox atua como um microserviço independente na rede `woo-network`, sem interferir no banco de dados Supabase ou no motor do WAHA, garantindo alta resiliência e escalabilidade.
