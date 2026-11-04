# RESUMO EXECUTIVO PARA DECISÃO EMPRESARIAL — WOOCHAT (WOOTECH)

**Para:** Diretoria Executiva, Liderança de Produto & Sócios-Fundadores da Wootech  
**De:** Arquiteto-Chefe de Software e Engenheiro Full-Stack  
**Data:** 22 de Outubro de 2026  
**Assunto:** Auditoria Técnica, Diagnóstico de Maturidade e Recomendações Estratégicas para o WooChat  

---

## 1. PARECER GERAL DO PRODUTO

O **WooChat** possui uma fundação arquitetural moderna, altamente profissional e bem estruturada. O sistema é baseado em **Next.js 16**, **React 19**, **Supabase PostgreSQL** com 61 migrações atômicas, isolamento rigoroso por RLS, suíte de 195+ testes automatizados (100% aprovados) e topologia robusta em **Docker Swarm**.

A plataforma já entrega com excelência:
1. Atendimento multiatendente unificado para WhatsApp (Meta Cloud API e QR Code Baileys).
2. CRM visual Kanban com histórico de transição de negócios e tarefas operacionais.
3. Motor de IA Hermes com auto-reply seguro, guardrails anti-alucinação e RAG híbrido com busca vetorial.
4. Funis visuais avançados via Typebot White-Label integrado (WooFunnel).
5. Módulo SaaS de Revenda White-Label com trava de licença criptográfica por domínio (Domain Lock via Ed25519) e suporte a bancos de dados Supabase e MinIO isolados por parceiro.

---

## 2. AS 5 MAIORES OPORTUNIDADES ESTRATÉGICAS

```mermaid
graph LR
    Op1[1. Voz & Áudio Humanizado com Kokoro-TTS] --> Crescimento[Crescimento do ARPU & Conversão Comercial]
    Op2[2. Roteamento Inteligente Round-Robin] --> Crescimento
    Op3[3. Discador Comercial Híbrido WhatsApp + PSTN] --> Crescimento
    Op4[4. Widget de Chat ao Vivo para Sites] --> Crescimento
    Op5[5. Monetização White-Label On-Premise] --> Crescimento
```

### 1. Transformar o WooChat na 1ª Plataforma de Vendas com Notas de Voz Humanizadas por IA
* **Oportunidade:** Integrar o motor **Kokoro-82M** (open source, Apache 2.0) para gerar áudios naturais em português em menos de 1 segundo sem custo de GPU. No Brasil, o consumidor prefere ouvir notas de voz a ler textos longos; vendedores que enviam áudios convertem até 3,2x mais leads imobiliários e de serviços.
* **Impacto Comercial:** Diferencial único de mercado contra Chatwoot, Kommo e RD Station.

### 2. Distribuição Automática de Leads (Round-Robin) com Zero Conflito
* **Oportunidade:** Ativar o rodízio equilibrado de novos leads recebidos via anúncios ou campanhas entre corretores e vendedores com status online.
* **Impacto Comercial:** Aumenta a velocidade de primeiro contato (Speed-to-Lead) para menos de 60 segundos e atrai grandes imobiliárias e concessionárias que hoje sofrem com vendedores disputando leads manualmente.

### 3. Discador Comercial Híbrido (Ligações WhatsApp + PSTN Telnyx/SIP)
* **Oportunidade:** Unificar chamadas telefônicas normais (0800, DDD celular a ~R$ 0,05/min via Telnyx) e chamadas diretas pelo WhatsApp no mesmo softphone embutido no navegador, com gravação de chamada salva no MinIO e resumo automático gerado pela IA.
* **Impacto Comercial:** Substitui discadores externos como Zenvia, TotalVoice ou centrais telefônicas antigas, consolidando todo o orçamento de comunicação do cliente na Wootech.

### 4. Captura Multicanal com Widget de Chat ao Vivo para Websites
* **Oportunidade:** Lançar um widget JavaScript leve para sites institucionais e landing pages que joga o lead diretamente no Inbox do WooChat.
* **Impacto Comercial:** Elimina a evasão de visitantes que não querem abrir o aplicativo do WhatsApp no desktop imediatamente, capturando o contato antes que ele saia da página.

### 5. Monetização e Expansão da Rede de Revendedores White-Label
* **Oportunidade:** A blindagem criptográfica por domínio e o wizard de onboarding recém-concluídos permitem vender licenças de "Franquia Digital" ou "Stack Portainer Dedicada" com faturamento recorrente garantido e zero risco de pirataria.
* **Impacto Comercial:** Escala de distribuição nacional B2B sem aumento proporcional na infraestrutura da Wootech, pois o revendedor arca com seu próprio servidor.

---

## 3. OS 5 PRINCIPAIS RISCOS & PLANO DE MITIGAÇÃO

| Risco Identificado | Gravidade | Diagnóstico Atual | Ação de Mitigação Obrigatória |
| :--- | :--- | :--- | :--- |
| **1. Softphone WooCalls com Áudio Simulado** | **Crítica** | O componente cliente `wacalls-client.ts` possui esqueleto com temporizadores simulados (`setTimeout`) e a tela consome dados mockados (`MOCK_RECENT_CALLS`). | Concluir o pipeline WebRTC ponto a ponto real (SDP/ICE) e criar a tabela `call_records` no Supabase antes de anunciar o recurso a clientes pagantes. |
| **2. Ausência de Daemon de Voz no Docker Compose** | **Alta** | A interface do Voicebox foi criada no Inbox, mas o contêiner do serviço não está no `docker-compose.portainer.yml`, gerando erro 500 ao tentar sintetizar áudios. | Provisionar o microserviço `woocrm-voice` rodando o Kokoro-82M com fila Redis BullMQ para evitar sobrecarga de CPU. |
| **3. Dependência de Gateway de Pagamento em Modo Sandbox** | **Alta** | O arquivo `src/lib/saas/gateway.ts` opera exclusivamente em modo mock (`'sandbox'`), impedindo faturamento de cartão de crédito e PIX em produção. | Implementar o driver de produção do Asaas (PIX/Boleto no Brasil) e Stripe (Cartão Internacional) com webhooks autenticados. |
| **4. Risco de Bloqueio de Números em Disparos sem Cadência** | **Média/Alta** | O motor de broadcast é potente, mas disparos frios em massa por chips não aquecidos geram denúncias no WhatsApp e banimento da linha. | Forçar delays randômicos (15s a 45s) entre mensagens no canal QR Code e restringir campanhas volumosas ao canal oficial Meta Cloud API com templates HSM. |
| **5. Ausência de Servidor STUN/TURN Dedicado para WebRTC** | **Média** | Ligações no navegador falham quando usuários estão em redes corporativas com NAT simétrico ou firewalls restritivos. | Adicionar um contêiner Coturn no cluster Swarm ou contratar credenciais TURN da Telnyx/Twilio com failover automático. |

---

## 4. DIRETRIZES DE DECISÃO PARA O MAESTRO (PRÓXIMOS PASSOS)

1. **Aprovação do Ciclo 1 do Roadmap (30 Dias):** Autorizar a execução das tarefas P0 (Persistência real de ligações, WebRTC pleno e distribuição Round-Robin).
2. **Homologação do Motor Kokoro-TTS:** Validar em laboratório a qualidade da voz masculina e feminina em português para ativar o botão de áudio humanizado no Inbox.
3. **Preservação Estrita da Arquitetura:** Manter o isolamento entre camadas e a soberania tecnológica sem introduzir bibliotecas desnecessárias.

O WooChat está a poucos passos de se consolidar como o produto mais competitivo e lucrativo do portfólio da Wootech.
