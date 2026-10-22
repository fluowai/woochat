# CATÁLOGO DE INTEGRAÇÕES E BIBLIOTECAS OPEN SOURCE — WOOCHAT

**Documento:** Levantamento Estratégico de Tecnologias Livres e Autohospedáveis  
**Versão:** 1.0 (Focado em Baixo Custo Operacional, Licenças Comerciais Permissivas e Zero Duplicação)  
**Critério de Seleção:** Componentes autohospedáveis com licenças amigáveis (MIT, Apache 2.0, BSD) para evitar taxas recorrentes por minuto, por mensagem ou por assento, preservando a soberania tecnológica da Wootech.

---

## 1. TELEFONIA, SIP & DISCADOR COMERCIAL

| Tecnologia / Repositório | Funcionalidade | Problema que Resolve no WooChat | Licença | Stack | Método de Integração | Complexidade | Recomendação |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Jambonz**<br>[`jambonz/jambonz-community-edition`](https://github.com/jambonz/jambonz-community-edition) | Plataforma de voz programável aberta para SIP, WebRTC, STT/TTS e webhooks. | Conecta o WooChat a qualquer tronco SIP convencional (PSTN Brasil) e orquestra chamadas telefônicas via JSON/WebSockets como um Twilio self-hosted. | **MIT** | Node.js, WebRTC, Drachtio, FreeSWITCH | Serviço Docker Separado via REST / Webhook | **Média** | **TESTAR EM LABORATÓRIO** (Excelente alternativa aberta ao Twilio) |
| **Asterisk PBX**<br>[`asterisk/asterisk`](https://github.com/asterisk/asterisk) | Central telefônica SIP, roteamento de ramais, gravação de chamadas e filas. | Permite integrar troncos SIP brasileiros ultrabaratos (Datora, TotalConnect, Iunigo) a R$ 0,03/min com gravação de chamadas em disco. | **GPLv2** *(uso em contêiner de rede não contamina o app)* | C, Linux | Serviço Docker Isolado via AMI (Asterisk Manager Interface) ou ARI | **Alta** | **ACOMPANHAR** (Exige manutenção pesada de Linux/telefonia) |
| **LiveKit**<br>[`livekit/livekit`](https://github.com/livekit/livekit) | Infraestrutura WebRTC moderna para áudio/vídeo em tempo real e agentes de voz. | Substitui a necessidade de manter servidores WebRTC legados, oferecendo SDK oficial para React com cancelamento de ruído e baixa latência. | **Apache 2.0** | Go, WebRTC, SFU | Serviço Docker Separado + SDK Client `@livekit/components-react` | **Média** | **INTEGRAR (FASE 2)** (Padrão ouro para voz WebRTC no navegador) |

---

## 2. VOZ, TTS & TRANSCRIÇÃO (STT)

| Tecnologia / Repositório | Funcionalidade | Problema que Resolve no WooChat | Licença | Stack | Método de Integração | Complexidade | Recomendação |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Kokoro-TTS**<br>[`hexgrad/kokoro`](https://github.com/hexgrad/kokoro) | Motor de síntese de voz ultraleve (82M parâmetros) com velocidade de inferência em tempo real em CPU. | Permite gerar áudios falados pelo WhatsApp sem exigir placas de vídeo GPU caras, com custo computacional quase zero. | **Apache 2.0** | Python, PyTorch / ONNX | Biblioteca Python em Microserviço ou Contêiner REST | **Baixa** | **INTEGRAR (P1)** (Motor padrão ideal para produção com baixo custo) |
| **Faster-Whisper**<br>[`SYSTRAN/faster-whisper`](https://github.com/SYSTRAN/faster-whisper) | Reimplementação do Whisper da OpenAI usando CTranslate2, até 4x mais rápida e com 50% menos memória. | Transcreve áudios do WhatsApp localmente no servidor em menos de 1 segundo sem depender de APIs externas pagas. | **MIT** | C++, Python, CTranslate2 | Microserviço REST interno | **Baixa** | **INTEGRAR (P1)** (Garante privacidade total e redução drástica de custos) |
| **Piper TTS**<br>[`rhasspy/piper`](https://github.com/rhasspy/piper) | Sintetizador de voz local ultra-rápido otimizado para Raspberry Pi e servidores CPU simples. | Alternativa de contingência para áudios curtos e robóticos quando a carga do servidor estiver crítica. | **MIT** | C++, ONNX | Binário ou biblioteca de suporte | **Baixa** | **ACOMPANHAR** (Vozes menos naturais que Kokoro) |

---

## 3. CANAIS OMNICHANNEL & ATENDIMENTO AO VIVO

| Tecnologia / Repositório | Funcionalidade | Problema que Resolve no WooChat | Licença | Stack | Método de Integração | Complexidade | Recomendação |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Chatwoot Live Chat Widget**<br>[`chatwoot/chatwoot`](https://github.com/chatwoot/chatwoot) *(Componente Widget)* | Widget de chat ao vivo leve para incorporação em websites com sincronização de mensagens. | Resolve a ausência de Live Chat no WooChat. Em vez de instalar o Chatwoot inteiro, aproveita-se a interface de widget ou adota-se o Papercups. | **MIT** (Widget) | JavaScript / Preact | Script embutível via `<script>` que conversa com a API do WooChat | **Média** | **INTEGRAR (P1)** (Permite atender visitantes de sites no mesmo Inbox) |
| **Evolution API**<br>[`EvolutionAPI/evolution-api`](https://github.com/EvolutionAPI/evolution-api) | Gateway de WhatsApp multidevice baseado em Baileys com suporte a instâncias múltiplas. | Pode atuar como motor alternativo ou secundário ao WA-AKG/WooHub para instâncias QR Code de alta resiliência. | **Apache 2.0** | Node.js, TypeScript | Serviço Docker Separado via REST Webhooks | **Baixa** | **ACOMPANHAR** (O WooChat já possui o WA-AKG e WooHub nativos) |
| **GramJS / Telethon**<br>[`gram-js/gramjs`](https://github.com/gram-js/gramjs) | Biblioteca cliente oficial do protocolo MTProto do Telegram. | Adiciona o canal Telegram ao Inbox do WooChat sem custos de terceiros, permitindo receber e responder chats do Telegram. | **MIT** | TypeScript / Node.js | Módulo interno em `src/lib/telegram/` | **Média** | **INTEGRAR (P2)** (Cria canal de contingência para quando o WhatsApp oscilar) |

---

## 4. E-MAIL TRANSACIONAL & ATENDIMENTO

| Tecnologia / Repositório | Funcionalidade | Problema que Resolve no WooChat | Licença | Stack | Método de Integração | Complexidade | Recomendação |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **ImapFlow & Nodemailer**<br>[`nodemailer/imapflow`](https://github.com/nodemailer/imapflow) | Cliente IMAP moderno e biblioteca SMTP de alto rendimento para Node.js. | Permite sincronizar caixas postais corporativas (como `contato@imobiliaria.com.br`), transformando e-mails em tickets na mesma caixa de entrada do WhatsApp. | **MIT** | Node.js, TypeScript | Biblioteca interna em Worker agendado | **Média** | **INTEGRAR (P2)** (Fecha o ciclo de atendimento omnichannel unificado) |
| **Postal Mail Server**<br>[`postalserver/postal`](https://github.com/postalserver/postal) | Servidor de envio e recebimento de e-mails corporativos (alternativa completa ao SendGrid/Resend). | Elimina os custos de APIs pagas de envio de e-mails transacionais e de marketing para grandes bases de contatos. | **GPLv3** | Ruby, MariaDB, RabbitMQ | Serviço Docker Separado | **Alta** | **DESCARTAR** (Complexidade de entrega de e-mail e reputação de IP não compensa) |

---

## 5. RELATÓRIOS, ANALYTICS & OBSERVABILIDADE

| Tecnologia / Repositório | Funcionalidade | Problema que Resolve no WooChat | Licença | Stack | Método de Integração | Complexidade | Recomendação |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Tremor & Recharts**<br>*(Já presentes no projeto)* | Componentes React para dashboards de métricas comerciais e conversão. | Já estão instalados no `package.json`. Devem ser aproveitados para construir telas de tempo de resposta, conversão de funil e produtividade de corretores. | **Apache 2.0 / MIT** | React, Tailwind CSS | Componentes de UI internos | **Baixa** | **INTEGRAR (P0/P1)** (Reaproveitamento 100% de ativos já existentes) |
| **Prometheus + Grafana**<br>[`prometheus/prometheus`](https://github.com/prometheus/prometheus) | Coleta de métricas de contêineres, latência de webhooks, filas e consumo de memória. | Monitora a estabilidade do Docker Swarm, identificando gargalos antes que os clientes percebam lentidão no recebimento de mensagens. | **Apache 2.0** | Go, TS | Stack Portainer Adicional | **Média** | **INTEGRAR (P1)** (Essencial para a operação de revendas com SLA garantido) |

---

## 6. COMPARATIVO DETALHADO: TELEFONIA COMERCIAL (PROVEDORES & CUSTOS)

A tabela abaixo compara as principais opções para disponibilizar ligações no WooChat, diferenciando chamadas tradicionais (PSTN) das novas chamadas via WhatsApp:

| Fornecedor / Tecnologia | Tipo de Chamada | Custo Estimado (Brasil) | SDK Navegador (WebRTC) | Gravação de Chamada | Transcrição Automática por IA | Complexidade de Implantação | Veredito Estratégico |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Twilio Voice** | PSTN / Fixo / Celular | ~US$ 0,013 a 0,035 / min (~R$ 0,08 a 0,20) | Excelente (`@twilio/voice-sdk`) | Sim (Nativa em nuvem) | Sim (Add-on pago) | **Baixa** | **Excelente para MVP** com ativação rápida, porém caro em alto volume. |
| **Telnyx Voice** | PSTN / Fixo / Celular | ~US$ 0,007 a 0,018 / min (~R$ 0,04 a 0,11) | Excelente (`@telnyx/webrtc`) | Sim (Armazenamento S3) | Sim (Via Webhook) | **Baixa/Média** | **MELHOR CUSTO-BENEFÍCIO NUVEM** (Até 50% mais econômico que Twilio). |
| **Tronco SIP Local + Asterisk / Jambonz** | PSTN Brasileiro (0800, DDD Local) | ~R$ 0,02 a 0,06 / min | Exige gateway WebRTC (ex: SIP.js ou Jambonz) | Sim (Gravado no próprio MinIO) | Sim (Integrado ao Faster-Whisper local) | **Alta** | **MELHOR MARGEM PARA WHITE-LABEL** (Tarifas locais sem IOF ou variação cambial). |
| **WhatsApp Business Calling (Meta Cloud API)** | VoIP WhatsApp 1:1 Oficial | Recebidas: Gratuitas.<br>Realizadas: Tarifadas por minuto. | WebRTC ou SIP over TLS | Não nativa (grava-se no gateway SBC) | Sim (Encaminhando fluxo para Whisper) | **Média/Alta** | **DIFERENCIAL EXCLUSIVO** (Receber ligação direta dentro da janela do WhatsApp). |

> **Recomendação de Arquitetura Wootech:** Adotar o padrão **Provider Adapter Pattern** no módulo de telefonia. O WooChat deve expor uma interface unificada `TelephonyProvider` (`initiateCall`, `endCall`, `mute`, `getCallRecord`), permitindo ao cliente ou revendedor plugar Telnyx, Twilio ou Tronco SIP local sem alterar uma linha da interface do usuário.
