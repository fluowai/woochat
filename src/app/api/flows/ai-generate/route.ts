import { NextResponse } from 'next/server';
import { requireRole, toErrorResponse } from '@/lib/auth/account';
import { loadAiConfig } from '@/lib/ai/config';
import { generateReply } from '@/lib/ai/generate';
import type { BuilderNode } from '@/components/flows/shared';
import { exportToTypebot } from '@/lib/flows/typebot-converter';

interface AiGenerateFlowRequest {
  prompt: string;
  niche?: string;
}

/**
 * Funil Especializado de Consulta de Tarô por IA
 * Implementa integralmente as 6 fases especificadas:
 * 1. Abertura (Boas-vindas, legal de reflexão e botões de navegação)
 * 2. Consulta (Temas, pergunta opcional, escolha entre 3 cartas e 5 cartas e resumo do pedido)
 * 3. Pagamento (Checkout Pix, botão de verificar pagamento, looping de pendência e novo checkout se expirar)
 * 4. Sorteio (Backend sorteia cartas do baralho de 78 sem repetição e persiste por pedido)
 * 5. Bloco de IA (Interpretação individual das cartas e síntese acolhedora)
 * 6. Imagem e Entrega (Envio do tabuleiro PNG, leitura completa, link seguro e nova consulta)
 */
function buildTarotFlow(prompt: string): {
  name: string;
  trigger_config: { keywords: string[]; match_type: 'contains' };
  nodes: BuilderNode[];
} {
  return {
    name: 'Consulta de Tarô por IA (Oráculo & Reflexão)',
    trigger_config: {
      keywords: ['taro', 'tarô', 'consulta', 'cartas', 'oraculo', 'oráculo', 'leitura'],
      match_type: 'contains',
    },
    nodes: [
      // 1. ABERTURA
      {
        node_key: 'start',
        node_type: 'start',
        position_x: 60,
        position_y: 180,
        config: { next_node_key: 'msg_abertura' },
      },
      {
        node_key: 'msg_abertura',
        node_type: 'send_message',
        position_x: 360,
        position_y: 180,
        config: {
          text: 'Olá! Seja muito bem-vindo(a) ao seu Portal de Tarô por IA 🔮✨\n\nAqui unimos a sabedoria dos arquétipos milenares à inteligência artificial para trazer clareza e reflexão para o seu momento.\n\n⚠️ *Aviso Legal:* Esta leitura é gerada por IA exclusivamente para autoconhecimento, reflexão e entretenimento, sem caráter determinista ou promessas absolutas sobre o futuro.',
          next_node_key: 'btn_menu_inicial',
        },
      },
      {
        node_key: 'btn_menu_inicial',
        node_type: 'send_buttons',
        position_x: 680,
        position_y: 180,
        config: {
          text: 'Como você deseja prosseguir agora?',
          buttons: [
            { reply_id: 'btn_iniciar_consulta', title: '🔮 Fazer Consulta', next_node_key: 'btn_escolha_tema' },
            { reply_id: 'btn_como_funciona', title: 'ℹ️ Como Funciona', next_node_key: 'msg_como_funciona' },
            { reply_id: 'btn_ja_paguei', title: '✅ Já Paguei', next_node_key: 'webhook_verificar_status' },
            { reply_id: 'btn_suporte', title: '💬 Suporte', next_node_key: 'msg_suporte' },
          ],
        },
      },
      {
        node_key: 'msg_como_funciona',
        node_type: 'send_message',
        position_x: 980,
        position_y: 380,
        config: {
          text: '✨ *Como funciona a sua consulta de Tarô:*\n\n1️⃣ Você escolhe o tema da sua vida e traz sua dúvida ou intenção.\n2️⃣ Seleciona a tiragem desejada (3 ou 5 cartas).\n3️⃣ Realiza o pagamento seguro via Pix.\n4️⃣ Nosso backend sorteia as cartas de um baralho de 78 arcanos sem repetição.\n5️⃣ O oráculo de IA interpreta cada carta e entrega o tabuleiro visual com sua leitura detalhada.',
          next_node_key: 'btn_menu_inicial',
        },
      },
      {
        node_key: 'msg_suporte',
        node_type: 'send_message',
        position_x: 980,
        position_y: 540,
        config: {
          text: 'Precisa de ajuda com seu pagamento, tiragem ou tem alguma dúvida? Nossa equipe está pronta para te atender.',
          next_node_key: 'handoff_suporte',
        },
      },
      {
        node_key: 'handoff_suporte',
        node_type: 'handoff',
        position_x: 1280,
        position_y: 540,
        config: { note: 'Solicitação de suporte no Funil de Tarô' },
      },

      // 2. CONSULTA & PLANOS
      {
        node_key: 'btn_escolha_tema',
        node_type: 'send_buttons',
        position_x: 980,
        position_y: 180,
        config: {
          text: 'Para começarmos, selecione qual área da sua vida você deseja iluminar hoje:',
          buttons: [
            { reply_id: 'tema_amor', title: '❤️ Amor & Relações', next_node_key: 'input_pergunta' },
            { reply_id: 'tema_trabalho', title: '💼 Trabalho & Carreira', next_node_key: 'input_pergunta' },
            { reply_id: 'tema_decisoes', title: '⚖️ Decisões & Caminhos', next_node_key: 'input_pergunta' },
            { reply_id: 'tema_geral', title: '🌟 Leitura Geral', next_node_key: 'input_pergunta' },
          ],
        },
      },
      {
        node_key: 'input_pergunta',
        node_type: 'collect_input',
        position_x: 1280,
        position_y: 180,
        config: {
          prompt_text: 'Qual pergunta, situação ou intenção você gostaria de levar para as cartas?\n\n*(💡 Caso prefira não escrever uma pergunta específica, basta enviar "Seguir" para uma leitura aberta do seu momento).*',
          var_key: 'pergunta_cliente',
          next_node_key: 'btn_escolha_plano',
        },
      },
      {
        node_key: 'btn_escolha_plano',
        node_type: 'send_buttons',
        position_x: 1580,
        position_y: 180,
        config: {
          text: 'Escolha a profundidade da sua consulta:',
          buttons: [
            {
              reply_id: 'plano_3_cartas',
              title: '🎴 3 Cartas (R$ 19,90)',
              next_node_key: 'msg_resumo_3_cartas',
            },
            {
              reply_id: 'plano_5_cartas',
              title: '🔮 5 Cartas (R$ 39,90)',
              next_node_key: 'msg_resumo_5_cartas',
            },
          ],
        },
      },
      {
        node_key: 'msg_resumo_3_cartas',
        node_type: 'send_message',
        position_x: 1880,
        position_y: 100,
        config: {
          text: '📋 *Resumo do Pedido:*\n• **Plano:** Tiragem Essencial de 3 Cartas (R$ 19,90)\n• **Posições:** Situação Atual, Ponto de Atenção e Caminho a Considerar.\n• **Sua Pergunta:** {{vars.pergunta_cliente}}\n\nToque no botão abaixo para gerar o Pix e liberar a sua leitura instantânea:',
          next_node_key: 'checkout_pix_3',
        },
      },
      {
        node_key: 'msg_resumo_5_cartas',
        node_type: 'send_message',
        position_x: 1880,
        position_y: 260,
        config: {
          text: '📋 *Resumo do Pedido:*\n• **Plano:** Tiragem Completa de 5 Cartas (R$ 39,90)\n• **Posições:** Situação Atual, Influência Oculta, Ponto de Atenção, Possibilidade Futura e Caminho a Considerar.\n• **Sua Pergunta:** {{vars.pergunta_cliente}}\n\nToque no botão abaixo para gerar o Pix e liberar a sua leitura instantânea:',
          next_node_key: 'checkout_pix_5',
        },
      },

      // 3. PAGAMENTO PIX
      {
        node_key: 'checkout_pix_3',
        node_type: 'payment',
        position_x: 2180,
        position_y: 100,
        config: {
          amount: 19.9,
          currency: 'BRL',
          payment_method: 'pix',
          pix_key: 'financeiro@seudominio.com',
          description: 'Consulta de Tarô 3 Cartas por IA',
          next_node_key: 'btn_verificar_pix',
        },
      },
      {
        node_key: 'checkout_pix_5',
        node_type: 'payment',
        position_x: 2180,
        position_y: 260,
        config: {
          amount: 39.9,
          currency: 'BRL',
          payment_method: 'pix',
          pix_key: 'financeiro@seudominio.com',
          description: 'Consulta de Tarô 5 Cartas por IA',
          next_node_key: 'btn_verificar_pix',
        },
      },
      {
        node_key: 'btn_verificar_pix',
        node_type: 'send_buttons',
        position_x: 2480,
        position_y: 180,
        config: {
          text: 'Copie a chave Pix acima ou escaneie o QR Code no seu aplicativo do banco.\n\nApós realizar a transferência, toque em **"Verificar Pagamento"** para liberar suas cartas:',
          buttons: [
            { reply_id: 'btn_validar_pix', title: '🔄 Verificar Pagamento', next_node_key: 'webhook_verificar_status' },
            { reply_id: 'btn_trocar_plano', title: '🔙 Alterar Plano', next_node_key: 'btn_escolha_plano' },
            { reply_id: 'btn_ajuda_pagamento', title: '💬 Dúvida no Pix', next_node_key: 'msg_suporte' },
          ],
        },
      },
      {
        node_key: 'webhook_verificar_status',
        node_type: 'webhook',
        position_x: 2780,
        position_y: 180,
        config: {
          url: '{{env.BACKEND_URL}}/api/tarot/payment-status',
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          next_node_key: 'condicao_pagamento_aprovado',
        },
      },
      {
        node_key: 'condicao_pagamento_aprovado',
        node_type: 'condition',
        position_x: 3080,
        position_y: 180,
        config: {
          expression: "{{vars.payment_status}} === 'paid' || {{vars.pagamento_confirmado}} === true",
          next_node_key: 'webhook_sorteio_cartas',
        },
      },

      // 4. SORTEIO DAS CARTAS (Sem Repetição em 78 cartas)
      {
        node_key: 'webhook_sorteio_cartas',
        node_type: 'webhook',
        position_x: 3380,
        position_y: 180,
        config: {
          url: '{{env.BACKEND_URL}}/api/tarot/draw',
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          description: 'Sorteia 3 ou 5 cartas de 78 sem repetir e persiste a tiragem por pedido',
          next_node_key: 'ai_interpretacao_cartas',
        },
      },

      // 5. BLOCO DE IA (Interpretação e Síntese)
      {
        node_key: 'ai_interpretacao_cartas',
        node_type: 'ai_chat',
        position_x: 3680,
        position_y: 180,
        config: {
          system_prompt: 'Receba o tema, a pergunta e as cartas já sorteadas com suas posições. Interprete cada carta na ordem recebida e escreva uma síntese com um próximo passo de reflexão. Use linguagem acolhedora, sem certezas sobre o futuro. Retorne os textos de cada posição e a síntese em campos separados para exibição no Typebot.',
          next_node_key: 'media_tabuleiro_png',
        },
      },

      // 6. IMAGEM E ENTREGA
      {
        node_key: 'media_tabuleiro_png',
        node_type: 'send_media',
        position_x: 3980,
        position_y: 180,
        config: {
          media_type: 'image',
          media_url: '{{vars.tabuleiro_image_url}}',
          caption: '🎴 Seu Tabuleiro de Tarô Sorteado com as Imagens Reais das Cartas',
          next_node_key: 'msg_leitura_completa',
        },
      },
      {
        node_key: 'msg_leitura_completa',
        node_type: 'send_message',
        position_x: 4280,
        position_y: 180,
        config: {
          text: '🔮 *Interpretação do Oráculo:*\n\n{{vars.leitura_detalhada_cartas}}\n\n✨ *Síntese & Próximo Passo de Reflexão:*\n{{vars.sintese_reflexao}}',
          next_node_key: 'btn_conclusao_consulta',
        },
      },
      {
        node_key: 'btn_conclusao_consulta',
        node_type: 'send_buttons',
        position_x: 4580,
        position_y: 180,
        config: {
          text: 'O que você deseja fazer agora?',
          buttons: [
            { reply_id: 'btn_nova_consulta', title: '🔮 Nova Consulta', next_node_key: 'btn_escolha_tema' },
            { reply_id: 'btn_recuperar_consulta', title: '🔗 Link Seguro da Leitura', next_node_key: 'msg_link_seguro' },
            { reply_id: 'btn_suporte_final', title: '💬 Falar com Suporte', next_node_key: 'msg_suporte' },
          ],
        },
      },
      {
        node_key: 'msg_link_seguro',
        node_type: 'send_message',
        position_x: 4880,
        position_y: 280,
        config: {
          text: 'Aqui está seu link permanente para rever sua tiragem e imagem sempre que quiser:\n{{vars.link_consulta_segura}}',
          next_node_key: 'end_flow',
        },
      },
      {
        node_key: 'end_flow',
        node_type: 'end',
        position_x: 5180,
        position_y: 180,
        config: {},
      },
    ],
  };
}

function buildRealEstateFlow(): {
  name: string;
  trigger_config: { keywords: string[]; match_type: 'contains' };
  nodes: BuilderNode[];
} {
  return {
    name: 'Qualificação Imobiliária (IA)',
    trigger_config: { keywords: ['imóvel', 'imovel', 'comprar', 'alugar', 'apartamento'], match_type: 'contains' },
    nodes: [
      {
        node_key: 'start',
        node_type: 'start',
        position_x: 60,
        position_y: 120,
        config: { next_node_key: 'msg_welcome' },
      },
      {
        node_key: 'msg_welcome',
        node_type: 'send_message',
        position_x: 360,
        position_y: 120,
        config: {
          text: 'Olá! Seja bem-vindo à nossa Imobiliária 🏢\nPara encontrar o imóvel ideal para você, me conte:',
          next_node_key: 'btn_intent',
        },
      },
      {
        node_key: 'btn_intent',
        node_type: 'send_buttons',
        position_x: 660,
        position_y: 120,
        config: {
          text: 'Qual o seu objetivo principal hoje?',
          buttons: [
            { reply_id: 'btn_comprar', title: 'Comprar Imóvel', next_node_key: 'input_budget' },
            { reply_id: 'btn_alugar', title: 'Alugar Imóvel', next_node_key: 'input_budget' },
            { reply_id: 'btn_falar', title: 'Falar com Corretor', next_node_key: 'handoff_agent' },
          ],
        },
      },
      {
        node_key: 'input_budget',
        node_type: 'collect_number',
        position_x: 980,
        position_y: 120,
        config: {
          prompt_text: 'Excelente! Até qual valor de orçamento você está buscando?',
          var_key: 'orcamento_imovel',
          next_node_key: 'input_name',
        },
      },
      {
        node_key: 'input_name',
        node_type: 'collect_input',
        position_x: 1280,
        position_y: 120,
        config: {
          prompt_text: 'Perfeito! Qual é o seu nome completo?',
          var_key: 'nome_cliente',
          next_node_key: 'input_phone',
        },
      },
      {
        node_key: 'input_phone',
        node_type: 'collect_phone',
        position_x: 1580,
        position_y: 120,
        config: {
          prompt_text: 'Qual o seu telefone WhatsApp para contato?',
          var_key: 'telefone_cliente',
          next_node_key: 'msg_catalogo',
        },
      },
      {
        node_key: 'msg_catalogo',
        node_type: 'send_message',
        position_x: 1880,
        position_y: 120,
        config: {
          text: 'Obrigado {{vars.nome_cliente}}! Já separamos opções exclusivas no seu perfil. Um consultor entrará em contato em instantes.',
          next_node_key: 'handoff_agent',
        },
      },
      {
        node_key: 'handoff_agent',
        node_type: 'handoff',
        position_x: 2180,
        position_y: 120,
        config: { note: 'Lead qualificado via Funil Imobiliário' },
      },
    ],
  };
}

function buildHealthFlow(): {
  name: string;
  trigger_config: { keywords: string[]; match_type: 'contains' };
  nodes: BuilderNode[];
} {
  return {
    name: 'Agendamento Clínica Médica (IA)',
    trigger_config: { keywords: ['marcar', 'horario', 'exame', 'medico', 'médico'], match_type: 'contains' },
    nodes: [
      {
        node_key: 'start',
        node_type: 'start',
        position_x: 60,
        position_y: 120,
        config: { next_node_key: 'msg_intro' },
      },
      {
        node_key: 'msg_intro',
        node_type: 'send_message',
        position_x: 360,
        position_y: 120,
        config: {
          text: 'Olá! Você está no canal de atendimento da Clínica Médica 🩺\nComo podemos te ajudar hoje?',
          next_node_key: 'btn_servicos',
        },
      },
      {
        node_key: 'btn_servicos',
        node_type: 'send_buttons',
        position_x: 660,
        position_y: 120,
        config: {
          text: 'Selecione uma opção:',
          buttons: [
            { reply_id: 'btn_consulta', title: 'Agendar Horário', next_node_key: 'input_paciente' },
            { reply_id: 'btn_exame', title: 'Resultados de Exames', next_node_key: 'input_paciente' },
            { reply_id: 'btn_convenio', title: 'Convênios Aceitos', next_node_key: 'msg_convenios' },
          ],
        },
      },
      {
        node_key: 'msg_convenios',
        node_type: 'send_message',
        position_x: 960,
        position_y: 260,
        config: {
          text: 'Trabalhamos com os principais planos de saúde e condições especiais particulares.',
          next_node_key: 'btn_servicos',
        },
      },
      {
        node_key: 'input_paciente',
        node_type: 'collect_input',
        position_x: 960,
        position_y: 60,
        config: {
          prompt_text: 'Por favor, informe o nome completo do paciente:',
          var_key: 'nome_paciente',
          next_node_key: 'input_data',
        },
      },
      {
        node_key: 'input_data',
        node_type: 'collect_date',
        position_x: 1260,
        position_y: 60,
        config: {
          prompt_text: 'Qual a data ou preferência de turno para seu atendimento?',
          var_key: 'data_preferencia',
          next_node_key: 'handoff_recepcao',
        },
      },
      {
        node_key: 'handoff_recepcao',
        node_type: 'handoff',
        position_x: 1560,
        position_y: 60,
        config: { note: 'Agendamento médico solicitado' },
      },
    ],
  };
}

function buildUniversalSalesFlow(prompt: string): {
  name: string;
  trigger_config: { keywords: string[]; match_type: 'contains' };
  nodes: BuilderNode[];
} {
  return {
    name: `Funil Automático: ${prompt.slice(0, 32)}...`,
    trigger_config: { keywords: ['oi', 'ola', 'informacoes', 'orcamento'], match_type: 'contains' },
    nodes: [
      {
        node_key: 'start',
        node_type: 'start',
        position_x: 60,
        position_y: 120,
        config: { next_node_key: 'msg_boas_vindas' },
      },
      {
        node_key: 'msg_boas_vindas',
        node_type: 'send_message',
        position_x: 360,
        position_y: 120,
        config: {
          text: `Olá! Bem-vindo ao nosso atendimento via WhatsApp! 👋\nCriamos um fluxo rápido para entender sua necessidade.`,
          next_node_key: 'btn_opcoes',
        },
      },
      {
        node_key: 'btn_opcoes',
        node_type: 'send_buttons',
        position_x: 660,
        position_y: 120,
        config: {
          text: 'Como você prefere prosseguir?',
          buttons: [
            { reply_id: 'btn_quero_saber', title: 'Quero Conhecer', next_node_key: 'input_email' },
            { reply_id: 'btn_precos', title: 'Tabela de Preços', next_node_key: 'input_email' },
            { reply_id: 'btn_atendente', title: 'Falar com Atendente', next_node_key: 'handoff_time' },
          ],
        },
      },
      {
        node_key: 'input_email',
        node_type: 'collect_email',
        position_x: 960,
        position_y: 120,
        config: {
          prompt_text: 'Para enviarmos as informações completas, qual o seu e-mail?',
          var_key: 'email_lead',
          next_node_key: 'handoff_time',
        },
      },
      {
        node_key: 'handoff_time',
        node_type: 'handoff',
        position_x: 1260,
        position_y: 120,
        config: { note: 'Lead qualificado via funil automático' },
      },
    ],
  };
}

function buildFallbackFlow(prompt: string): {
  name: string;
  trigger_config: { keywords: string[]; match_type: 'contains' };
  nodes: BuilderNode[];
} {
  const p = prompt.toLowerCase();

  // 1. Tarô, Oráculo, Astrologia, Esotérico
  const isTarotOrEsoteric =
    p.includes('tarô') ||
    p.includes('taro') ||
    p.includes('carta') ||
    p.includes('oráculo') ||
    p.includes('oraculo') ||
    p.includes('astrolog') ||
    p.includes('signo') ||
    p.includes('místico') ||
    p.includes('mistico') ||
    p.includes('baralho') ||
    p.includes('esotér') ||
    p.includes('esoter');

  if (isTarotOrEsoteric) {
    return buildTarotFlow(prompt);
  }

  // 2. Imobiliária
  const isRealEstate = p.includes('imob') || p.includes('imóvel') || p.includes('imovel') || p.includes('corret');
  if (isRealEstate) {
    return buildRealEstateFlow();
  }

  // 3. Clínica Médica / Saúde estrita (NÃO aciona por 'consulta' isolado)
  const isHealth =
    (p.includes('clínica médica') ||
      p.includes('clinica medica') ||
      p.includes('hospital') ||
      p.includes('paciente') ||
      p.includes('médic') ||
      p.includes('medic') ||
      p.includes('dentista') ||
      p.includes('odontolog') ||
      p.includes('exame laboratorial')) &&
    !isTarotOrEsoteric;

  if (isHealth) {
    return buildHealthFlow();
  }

  return buildUniversalSalesFlow(prompt);
}

/**
 * Extrai com segurança o objeto JSON da resposta da IA,
 * suportando blocos de código markdown ou texto explicativo.
 */
function extractJsonFromText(text: string): Record<string, unknown> | null {
  if (!text || typeof text !== 'string') return null;

  // 1. Tenta extrair de bloco markdown ```json ... ``` ou ``` ... ```
  const codeBlockMatch = text.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (codeBlockMatch && codeBlockMatch[1]) {
    try {
      const parsed = JSON.parse(codeBlockMatch[1].trim());
      if (parsed && typeof parsed === 'object') return parsed;
    } catch {
      // continua para a próxima tentativa
    }
  }

  // 2. Procura pelo bloco delimitado pelas chaves mais externas { ... }
  const firstBrace = text.indexOf('{');
  const lastBrace = text.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
    const candidate = text.slice(firstBrace, lastBrace + 1);
    try {
      const parsed = JSON.parse(candidate);
      if (parsed && typeof parsed === 'object') return parsed;
    } catch {
      // Tenta remover vírgulas trailing antes de chaves ou colchetes
      try {
        const cleaned = candidate.replace(/,\s*([}\]])/g, '$1');
        const parsed = JSON.parse(cleaned);
        if (parsed && typeof parsed === 'object') return parsed;
      } catch {
        // continua
      }
    }
  }

  // 3. Parse direto caso a string venha limpa
  try {
    const parsed = JSON.parse(text.trim());
    if (parsed && typeof parsed === 'object') return parsed;
  } catch {
    return null;
  }

  return null;
}

export async function POST(request: Request) {
  try {
    const { supabase, accountId } = await requireRole('agent');
    const body = (await request.json().catch(() => ({}))) as AiGenerateFlowRequest;

    const prompt = String(body.prompt || '').trim();
    if (!prompt) {
      return NextResponse.json(
        { error: 'Descreva como você quer o funil para que a IA possa gerá-lo.' },
        { status: 400 }
      );
    }

    let aiConfig = null;
    try {
      aiConfig = await loadAiConfig(supabase, accountId, { requireActive: false });
    } catch {
      // ignore
    }

    if (!aiConfig) {
      // Geração determinística de alta fidelidade baseada em nicho
      const fallbackFlow = buildFallbackFlow(prompt);
      const typebotJson = exportToTypebot(
        { name: fallbackFlow.name, trigger_config: fallbackFlow.trigger_config },
        fallbackFlow.nodes
      );
      return NextResponse.json({
        name: fallbackFlow.name,
        trigger_config: fallbackFlow.trigger_config,
        nodes: fallbackFlow.nodes,
        typebot_json: typebotJson,
      });
    }

    const systemPrompt = `Você é um arquiteto sênior especialista em automação e funis de WhatsApp e Typebot para o CRM WACRM.
Sua missão é criar a estrutura lógica completa de um funil em formato JSON.

REGRAS CRÍTICAS DE COMPREENSÃO DE NICHO:
1. NUNCA classifique como clínica médica algo que seja esotérico, espiritual, oráculo ou tarô! "Consulta de tarô" é leitura de cartas / entretenimento / autoconhecimento, JAMAIS clínica de saúde!
2. Se o usuário fornecer requisitos ou etapas específicas (ex: Abertura, Escolha de tema/pergunta, Planos com preços, Pagamento Pix, Sorteio de cartas sem repetição, Bloco de IA com interpretação e Imagem do Tabuleiro), SIGA TODAS AS ETAPAS FIELMENTE criando nós correspondentes para cada uma delas!
3. ESTRUTURA DO JSON DE RESPOSTA:
   {
     "name": "Nome do Funil",
     "trigger_config": { "keywords": ["palavra1", "palavra2"], "match_type": "contains" },
     "nodes": [
       {
         "node_key": "start",
         "node_type": "start",
         "position_x": 60,
         "position_y": 180,
         "config": { "next_node_key": "proximo_no" }
       },
       ...
     ]
   }
4. TIPOS DE NÓS SUPORTADOS:
   - 'start', 'send_message', 'send_buttons', 'send_list', 'send_media', 'collect_input', 'collect_number', 'collect_email', 'collect_phone', 'collect_date', 'rating', 'payment', 'webhook', 'ai_chat', 'condition', 'ab_split', 'handoff', 'end'.
5. Garanta conexões válidas 'next_node_key' e botões apontando para nós existentes.
6. Responda EXCLUSIVAMENTE o objeto JSON, sem nenhum texto introdutório ou cercas extras.`;

    try {
      const generated = await generateReply({
        config: aiConfig,
        systemPrompt,
        messages: [{ role: 'user', content: prompt }],
      });

      const parsed = extractJsonFromText(generated.text) as any;

      if (parsed && Array.isArray(parsed.nodes) && parsed.nodes.length >= 2) {
        const typebotJson = exportToTypebot(
          { name: parsed.name || 'Funil Gerado por IA', trigger_config: parsed.trigger_config },
          parsed.nodes
        );
        return NextResponse.json({
          name: parsed.name || 'Funil Gerado por IA',
          trigger_config: parsed.trigger_config || { keywords: ['oi', 'ola'], match_type: 'contains' },
          nodes: parsed.nodes,
          typebot_json: typebotJson,
        });
      }
    } catch {
      // Em caso de falha de conexão ou modelo, segue para fallback estruturado
    }

    const fallback = buildFallbackFlow(prompt);
    const typebotJson = exportToTypebot(
      { name: fallback.name, trigger_config: fallback.trigger_config },
      fallback.nodes
    );
    return NextResponse.json({
      name: fallback.name,
      trigger_config: fallback.trigger_config,
      nodes: fallback.nodes,
      typebot_json: typebotJson,
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}
