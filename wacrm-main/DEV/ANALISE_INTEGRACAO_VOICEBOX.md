# ANÁLISE DE INTEGRAÇÃO DO VOICEBOX — ECOSSISTEMA WOOTECH

**Documento:** Parecer Arquitetural, Licenciamento, Infraestrutura e Viabilidade Técnica  
**Projeto de Referência:** Voicebox ([https://github.com/jamiepine/voicebox](https://github.com/jamiepine/voicebox))  
**Documentação Oficial:** [https://docs.voicebox.sh/](https://docs.voicebox.sh/)  
**Website:** [https://voicebox.sh/](https://voicebox.sh/)  
**Autor do Projeto:** Jamie Pine  
**Status da Avaliação:** Concluída com Auditoria de Licenças de Código, Pesos de Modelos e Arquitetura de Serviço  

---

## 1. CONFIRMAÇÃO DO PROJETO & NATUREZA TÉCNICA

Confirmamos que o repositório oficial sob avaliação é `jamiepine/voicebox`. Trata-se de um estúdio de voz baseado em inteligência artificial voltado para operação local-first, concebido como uma alternativa autohospedada e privada a plataformas de nuvem proprietárias como ElevenLabs e WisprFlow.

### 1.1 Stack e Componentes Internos do Voicebox
O Voicebox não é um modelo de IA único ou monolítico. Ele atua como um **orquestrador unificado de modelos estado-da-arte (SOTA)** composto por:
* **Interface Desktop:** Construída em Rust utilizando o framework **Tauri v2** para garantir footprint mínimo de memória no lado cliente.
* **Frontend Web:** Desenvolvido em **Bun + Vite + React**, servido estaticamente quando operado em modo servidor ou contêiner.
* **Backend de Inferência:** Desenvolvido em **Python com FastAPI**, servindo endpoints REST com documentação interativa automática OpenAPI/Swagger.
* **Servidor MCP Integrado:** Expõe ferramentas para agentes de inteligência artificial através do padrão Model Context Protocol (`voicebox.speak`).
* **Suporte a Hardware:** Aceleração via **NVIDIA CUDA** (Linux/Docker) e **Apple Silicon MLX** (macOS).

---

## 2. AUDITORIA RIGOROSA DE LICENÇAS E USO COMERCIAL

A regra fundamental desta auditoria é não confundir a licença do código do repositório com as licenças individuais dos pesos dos modelos e das amostras de áudio.

```mermaid
graph TD
    VBApp[Repositório jamiepine/voicebox] -->|Código-fonte: Licença MIT| OKComApp[Uso Comercial Permitido]
    
    VBApp --> Engines[Motores de Inferência TTS / STT]
    
    Engines --> Qwen[Qwen3-TTS: Alibaba Cloud]
    Engines --> Kokoro[Kokoro-82M: hexgrad]
    Engines --> Chatterbox[Chatterbox Multilingual: Resemble AI]
    Engines --> Whisper[Whisper: OpenAI]
    
    Qwen -->|Apache License 2.0| OKCom1[Comercial Permitido com Atribuição]
    Kokoro -->|Apache License 2.0| OKCom2[Comercial Permitido com Atribuição]
    Chatterbox -->|MIT License| OKCom3[Comercial Permitido]
    Whisper -->|MIT License| OKCom4[Comercial Permitido]
```

### 2.1 Análise Detalhada das Licenças
1. **Aplicação Voicebox (Código-fonte):**
   * **Licença:** **MIT License**.
   * **Permissão Comercial:** Totalmente livre para uso comercial, modificação, distribuição e encapsulamento em infraestrutura privada, mantendo o aviso de copyright original.
2. **Qwen3-TTS (`Qwen/Qwen3-TTS-12Hz-*-Base`):**
   * **Desenvolvedor:** Alibaba Cloud.
   * **Licença:** **Apache License 2.0**.
   * **Permissão Comercial:** Permitido para uso comercial. Exige a preservação dos avisos de direitos autorais e indicação de modificações.
3. **Kokoro-82M (`hexgrad/Kokoro-82M`):**
   * **Desenvolvedor:** hexgrad.
   * **Licença:** **Apache License 2.0**.
   * **Permissão Comercial:** 100% permissivo para uso comercial em produtos e serviços.
4. **Chatterbox Multilingual (`ResembleAI/chatterbox`):**
   * **Desenvolvedor:** Resemble AI.
   * **Licença:** **MIT License**.
   * **Permissão Comercial:** Permitido para uso comercial irrestrito.
5. **Whisper STT (`openai/whisper`):**
   * **Desenvolvedor:** OpenAI.
   * **Licença:** **MIT License**.
   * **Permissão Comercial:** Permitido para uso comercial irrestrito.

> **Conclusão Jurídico-Técnica:** O Voicebox e o quarteto principal de motores avaliados (**Qwen3-TTS, Kokoro, Chatterbox e Whisper**) são **juridicamente viáveis para monetização e implantação comercial no ecossistema Wootech**, sem risco de copyleft viral (não utilizam licenças GPL/AGPL).

---

## 3. COMPATIBILIDADE DE INFRAESTRUTURA & REQUISITOS DE HARDWARE

### 3.1 Compatibilidade com o Ambiente WooChat
* **Ambiente Atual da Wootech:** Servidor Linux com orquestração Docker Swarm, Traefik como proxy reverso com certificados SSL automáticos Let's Encrypt e rede overlay interna `woo-network`.
* **Modo de Operação do Voicebox:** O repositório oficial fornece suporte a **Docker Compose / Headless Deployment** através de compilação multi-stage (FastAPI + Frontend Web).
* **Compatibilidade:** **Alta**. O Voicebox pode ser acoplado diretamente à rede `woo-network` como um serviço interno independente, sem necessidade de expor sua porta diretamente à internet pública.

### 3.2 Tabela de Requisitos de Hardware por Motor de Voz

| Motor TTS / STT | Repositório Hugging Face | Tamanho em Disco | VRAM Mínima (GPU) | RAM Mínima (CPU) | Viabilidade Sem GPU (Apenas CPU) | Suporte a Português (PT-BR) |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Kokoro-82M** | `hexgrad/Kokoro-82M` | ~350 MB | ~150 MB VRAM | ~1.5 GB RAM | **Excelente** (Inferência em tempo real mesmo em CPUs modestas) | Sim (Presets multilíngues e variantes PT-BR) |
| **Qwen3-TTS 0.6B** | `Qwen/Qwen3-TTS-12Hz-0.6B-Base` | ~1.2 GB | ~2.5 GB VRAM | ~4 GB RAM | **Moderada** (Latência perceptível em mensagens longas) | **Nativo** (10 idiomas oficiais incluindo Português) |
| **Qwen3-TTS 1.7B** | `Qwen/Qwen3-TTS-12Hz-1.7B-Base` | ~3.5 GB | ~6.5 GB VRAM | ~8 GB RAM | **Inviável** (Gargalo de CPU; exige placa de vídeo dedicada) | **Nativo** (Altíssima fidelidade e naturalidade em PT-BR) |
| **Chatterbox Multilingual** | `ResembleAI/chatterbox` | ~3.2 GB | ~4.0 GB VRAM | ~6 GB RAM | **Baixa** (Requer aceleração para evitar fila acumulada) | **Nativo** (23 idiomas incluindo Português do Brasil) |
| **Whisper-Turbo (STT)** | `openai/whisper-large-v3-turbo` | ~1.6 GB | ~2.0 GB VRAM | ~3 GB RAM | **Alta** (Excelente para transcrição rápida de notas de voz) | **Nativo** (Excelente acurácia para PT-BR falado) |

---

## 4. ANÁLISE DE FUNCIONALIDADES DE VOZ PARA O WOOCHAT

Para evitar desvios de escopo e expectativas irreais de produto, é fundamental diferenciar as quatro modalidades de voz:
1. **Síntese de Fala (Text-to-Speech - TTS):** Conversão de texto em arquivo de áudio pré-gravado. É o foco primário do Voicebox.
2. **Reconhecimento de Fala (Speech-to-Text - STT):** Transcrição de mensagens de voz recebidas para texto (atendida via Whisper no Voicebox ou Groq/OpenAI em nuvem).
3. **Clonagem de Voz (Zero-Shot Voice Cloning):** Replicação tímbrica a partir de 5 a 15 segundos de áudio de referência (suportada por Chatterbox e Qwen3-TTS no Voicebox).
4. **Conversação Bidirecional em Tempo Real (Duplex Voice):** Diálogo falado de baixíssima latência (< 400ms) com interrupção simultânea. **O Voicebox NÃO resolve este cenário isoladamente**, pois a arquitetura HTTP REST gera latência de 800ms a 2.500ms por bloco de áudio sintetizado.

### 4.1 Aplicação das Funcionalidades no WooChat

```mermaid
flowchart LR
    A[Agente de IA / Atendente Humano] -->|Digita ou Gera Texto| B(WooChat Inbox / Hermes)
    B -->|POST /api/voice/tts| C[WooVoice Gateway Microservice]
    C -->|Fila Redis & Quota Check| D[Voicebox Headless API]
    D -->|Inferência Kokoro / Qwen| E[(Áudio Opus OGG)]
    E -->|Upload Presignado| F[(Bucket MinIO / S3)]
    F -->|Entrega via WhatsApp| G[Cliente Final no Celular]
```

* **Mensagens de Áudio Assistidas para Atendentes:** O operador digita uma resposta longa no inbox, clica no botão Voicebox, seleciona a voz institucional da empresa e insere o áudio `.ogg` no chat como nota de voz humana (PTT).
* **Respostas Faladas de Agentes de IA:** Quando um lead envia uma mensagem de áudio, o WooChat transcreve via Whisper, o LLM formula a resposta e o Voicebox gera uma réplica em voz humanizada, elevando a percepção de atendimento humanizado.
* **Clonagem de Voz de Corretores/Vendedores:** O vendedor grava uma amostra de consentimento de 30 segundos; o Voicebox gera o perfil e os áudios automáticos saem com o timbre do próprio profissional.

---

## 5. ARQUITETURA RECOMENDADA: MICROSERVIÇO DEDICADO (`woocrm-voice`)

### 5.1 Por que Não Conectar o Frontend Diretamente ao Voicebox?
Conectar o WooChat diretamente à API do Voicebox seria um erro arquitetural pelos seguintes motivos:
* **Falta de Multitenancy Nativo:** O Voicebox foi concebido como um estúdio local de usuário único; ele não possui isolamento de clientes, chaves de API por empresa ou limitação de taxa por tenant.
* **Risco de Denial of Service (DoS):** Modelos de IA pesados travam se receberem 10 requisições simultâneas sem fila de concorrência.
* **Segurança de Dados e LGPD:** O áudio de referência de clonagem de um cliente da Imobiliária X não pode vazar para a Imobiliária Y.

### 5.2 Desenho da Arquitetura Segura

```mermaid
graph TD
    subgraph "WooChat Core"
        UI[Navegador / App Next.js] -->|JWT do Atendente| CoreAPI[WooChat /api/voice/tts]
    end
    
    subgraph "Camada de Proteção e Fila (Voice Gateway)"
        CoreAPI -->|Service-to-Service Secret| VoiceGW[woocrm-voice-gateway]
        VoiceGW --> Auth[Validação de Quota & Tenant]
        VoiceGW --> Queue[(Redis BullMQ: Fila de Tarefas)]
        VoiceGW --> Cache[(Cache de Áudios Repetidos)]
    end
    
    subgraph "Motor de Inferência (Isolado da Internet)"
        Queue --> Worker[Voicebox Worker :8000]
        Worker --> TTS[Motor Kokoro / Qwen3-TTS]
    end
    
    subgraph "Persistência Segura"
        TTS --> S3[(MinIO S3 Bucket: audio-synthesized)]
    end
```

### 5.3 Regras de Governança do Serviço de Voz
1. **Autenticação Inter-Serviços:** Comunicação interna protegida por `VOICE_GATEWAY_SECRET`.
2. **Controle de Concorrência:** O gateway limita a inferência no Voicebox a no máximo `N` jobs paralelos (conforme a capacidade da VRAM do host), enfileirando os excedentes no Redis.
3. **Fallback Automático em Duas Camadas:**
   * *Camada 1 (Local):* Qwen3-TTS (alta fidelidade) -> Kokoro-82M (modo ultrarrápido de contingência).
   * *Camada 2 (Nuvem):* Se o servidor local estiver sobrecarregado ou sem GPU, fallback transparente para Groq Whisper / ElevenLabs API.
4. **Armazenamento e Sanitização:** O áudio gerado é salvo no bucket MinIO sob a pasta isolada do tenant (`tenants/<account_id>/voice/<hash>.ogg`), com expiração configurável (TTL de 30 dias para otimização de disco).

---

## 6. PROTOCOLO DE TESTES DE VIABILIDADE TÉCNICA (POC)

Os testes reais com inferência local dependem da disponibilização de contêiner com aceleração de hardware no cluster de homologação. Abaixo estabelecemos o procedimento padronizado:

### 6.1 Roteiro de Testes Reproduzíveis
1. **Teste 1 — Naturalidade e Pronúncia em Português Brasileiro (PT-BR):**
   * *Entrada:* Texto de 15 palavras com gírias corporativas e termos imobiliários: *"Olá Carlos, tudo bem? Separei o apartamento no Jardins com 3 suítes que você pediu. Podemos agendar a visita amanhã às 14h?"*
   * *Critério de Sucesso:* Pronúncia correta de números, horários, pontuação e cadência humana sem ruídos robóticos.
2. **Teste 2 — Latência e Tempo até o Primeiro Áudio (Time-to-First-Audio):**
   * *Métrica:* Medição do tempo transcorrido entre a requisição HTTP e a disponibilidade do arquivo de áudio. Meta: < 1.800ms em hardware com GPU dedicada e < 900ms para o motor Kokoro em CPU.
3. **Teste 3 — Estresse de Concorrência e Isolamento:**
   * *Cenário:* Disparo de 20 requisições concorrentes de 5 tenants distintos.
   * *Critério de Sucesso:* O Voice Gateway deve serializar via BullMQ sem estouro de memória (OOM), sem misturar perfis de áudio entre tenants e mantendo isolamento absoluto dos arquivos gerados.
4. **Teste 4 — Conformidade com LGPD e Consentimento Biométrico:**
   * *Validação:* Todo cadastro de voz personalizada deve exigir upload obrigatório de termo assinado ou áudio de consentimento formal do titular da voz: *"Eu, [Nome], autorizo o uso da minha voz para atendimento digital na plataforma WooChat."*

> **Status Atual da Validação:** Procedimento técnico especificado e documentado. Execução em laboratório aguardando provisionamento do contêiner no cluster de homologação.
