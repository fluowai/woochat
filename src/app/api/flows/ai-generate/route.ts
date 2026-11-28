import { NextResponse } from 'next/server';
import { requireRole, toErrorResponse } from '@/lib/auth/account';
import { loadAiConfig } from '@/lib/ai/config';
import { generateReply } from '@/lib/ai/generate';
import type { BuilderNode } from '@/components/flows/shared';
import { exportToTypebot } from '@/lib/flows/typebot-converter';

interface AiGenerateFlowRequest {
  prompt: string;
  niche?: string;
  mode?: 'strategy' | 'generate';
  strategy?: FunnelStrategy;
}

export interface FunnelStrategy {
  segment: string;
  audience: string;
  objective: string;
  architecture: 'qualification' | 'scheduling' | 'direct_sale' | 'diagnosis' | 'support';
  offer: string;
  qualificationCriteria: string[];
  primaryCta: string;
  leadRouting: string;
}

function inferStrategy(prompt: string): FunnelStrategy {
  const p = prompt.toLowerCase();
  const isMarketing = /(marketing|assessoria|agênc|agenc|tráfego|trafego|consultoria|software b2b)/i.test(p);
  const isRealEstate = /(imob|imóv|imov|corret|apartamento|casa)/i.test(p);
  const isHealth = /(clín|clinic|médic|medic|dent|odonto|paciente)/i.test(p);
  const isScheduling = /(agend|marcar|consulta|horário|horario|visita|demonstração|demonstracao)/i.test(p);
  const isSale = /(vender|venda|comprar|checkout|pagamento|pix|preço|preco|orçamento|orcamento)/i.test(p);
  const segment = isMarketing ? 'Serviços B2B' : isRealEstate ? 'Mercado imobiliário' : isHealth ? 'Saúde e serviços' : 'Negócios e atendimento';
  const audience = isMarketing ? 'Donos, gestores e decisores da empresa-alvo' : isRealEstate ? 'Compradores, locatários ou proprietários em potencial' : isHealth ? 'Pacientes e responsáveis pelo atendimento' : 'Leads interessados na oferta';
  const architecture = isScheduling ? (isMarketing ? 'diagnosis' : 'scheduling') : isSale ? 'direct_sale' : 'qualification';
  const objective = isScheduling ? 'Qualificar e conduzir o lead para um agendamento' : isSale ? 'Converter interesse em oportunidade comercial' : 'Identificar necessidade e separar leads por potencial';
  const criteria = isMarketing ? ['tamanho da equipe', 'investimento atual', 'principal gargalo', 'poder de decisão'] : isRealEstate ? ['tipo de interesse', 'região', 'faixa de investimento', 'prazo de decisão'] : isHealth ? ['necessidade', 'urgência', 'preferência de horário', 'convênio'] : ['necessidade principal', 'momento de compra', 'faixa de investimento'];
  return {
    segment,
    audience,
    objective,
    architecture,
    offer: isMarketing ? 'Diagnóstico ou consultoria personalizada' : isSale ? 'Oferta principal com próximo passo claro' : 'Atendimento consultivo com orientação inicial',
    qualificationCriteria: criteria,
    primaryCta: isScheduling ? 'Agendar atendimento' : isSale ? 'Avançar para compra ou proposta' : 'Falar com especialista',
    leadRouting: 'Leads quentes recebem atendimento humano prioritário; demais recebem tag e follow-up.',
  };
}

function commercialReview(strategy: FunnelStrategy, nodes: BuilderNode[]) {
  const text = JSON.stringify(nodes).toLowerCase();
  const checks = [
    ['objetivo definido', Boolean(strategy.objective)],
    ['qualificação presente', strategy.qualificationCriteria.some((item) => text.includes(item.split(' ')[0]))],
    ['captura de contato', /(collect_phone|collect_email|telefone|whatsapp|e-mail|email)/i.test(text)],
    ['próximo passo', /(handoff|agendar|proposta|comprar|pagamento|crm_lead)/i.test(text)],
  ] as const;
  const passed = checks.filter(([, ok]) => ok).length;
  return {
    score: Math.round((passed / checks.length) * 100),
    issues: checks.filter(([, ok]) => !ok).map(([label]) => `Revisar: ${label}.`),
    passed: checks.filter(([, ok]) => ok).map(([label]) => label),
  };
}

/**
 * Funil Especializado de Assessoria de Marketing & Tráfego B2B (Especial para Imobiliárias, Clínicas ou Negócios)
 * Qualifica o DONO / GESTOR da empresa (ex: Imobiliária) para contratação de serviços de marketing.
 * NUNCA confunde prestação de serviço de marketing com a venda do produto final (ex: venda de apartamentos).
 */
function buildMarketingAgencyFlow(prompt: string): {
  name: string;
  trigger_config: { keywords: string[]; match_type: 'contains' };
  nodes: BuilderNode[];
} {
  const p = prompt.toLowerCase();
  const isRealEstate = p.includes('imob') || p.includes('imóvel') || p.includes('imovel') || p.includes('corret');
  const isHealth = p.includes('clínic') || p.includes('clinic') || p.includes('médic') || p.includes('medic') || p.includes('odonto');

  const segmentTitle = isRealEstate
    ? 'Mercado Imobiliário'
    : isHealth
    ? 'Saúde & Clínicas'
    : 'Negócios & Empresas';

  const flowName = isRealEstate
    ? 'Assessoria de Marketing Imobiliário (IA)'
    : isHealth
    ? 'Assessoria de Marketing para Clínicas (IA)'
    : 'Qualificação - Assessoria de Marketing (IA)';

  return {
    name: flowName,
    trigger_config: {
      keywords: isRealEstate
        ? ['marketing', 'assessoria', 'imobiliaria', 'leads', 'vendas']
        : ['marketing', 'assessoria', 'agencia', 'consultoria', 'crescimento'],
      match_type: 'contains',
    },
    nodes: [
      {
        node_key: 'start',
        node_type: 'start',
        position_x: 60,
        position_y: 180,
        config: { next_node_key: 'msg_boas_vindas' },
      },
      {
        node_key: 'msg_boas_vindas',
        node_type: 'send_message',
        position_x: 360,
        position_y: 180,
        config: {
          text: `Olá! Bem-vindo(a) à nossa Assessoria de Marketing Especializada no ${segmentTitle} 🚀\n\nAjudamos gestores e equipes a gerarem um fluxo previsível de leads qualificados e acelerarem suas vendas todos os meses.\n\nPara entendermos se o seu negócio tem o perfil para nossa assessoria, vamos fazer um diagnóstico rápido de 1 minuto.`,
          next_node_key: 'btn_inicio',
        },
      },
      {
        node_key: 'btn_inicio',
        node_type: 'send_buttons',
        position_x: 680,
        position_y: 180,
        config: {
          text: 'Como você deseja começar?',
          buttons: [
            { reply_id: 'btn_escalar', title: 'Quero Escalar', next_node_key: 'input_nome_empresa' },
            { reply_id: 'btn_como_funciona', title: 'Como Funciona', next_node_key: 'msg_como_funciona' },
            { reply_id: 'btn_falar_especialista', title: 'Falar com Equipe', next_node_key: 'handoff_especialista' },
          ],
        },
      },
      {
        node_key: 'msg_como_funciona',
        node_type: 'send_message',
        position_x: 980,
        position_y: 380,
        config: {
          text: '📈 *Nossa Metodologia de Aceleração:*\n\n1️⃣ **Tráfego Hiper-Segmentado:** Captação de clientes com real poder de compra.\n2️⃣ **Atendimento Rápido via WhatsApp:** Funis automáticos para engajar leads em menos de 2 minutos.\n3️⃣ **Treinamento Comercial:** Estruturação para seu time converter mais visitas em negócios fechados.',
          next_node_key: 'btn_inicio',
        },
      },
      {
        node_key: 'input_nome_empresa',
        node_type: 'collect_input',
        position_x: 980,
        position_y: 180,
        config: {
          prompt_text: isRealEstate
            ? 'Excelente! Para começarmos, qual é o nome da sua Imobiliária ou imobiliária/equipe que você representa?'
            : 'Excelente! Para começarmos, qual é o nome da sua empresa ou negócio?',
          var_key: 'nome_empresa',
          next_node_key: 'btn_porte_equipe',
        },
      },
      {
        node_key: 'btn_porte_equipe',
        node_type: 'send_buttons',
        position_x: 1280,
        position_y: 180,
        config: {
          text: isRealEstate
            ? 'Quantos corretores fazem parte da sua equipe hoje?'
            : 'Qual é o tamanho atual da sua equipe comercial ou de corretores?',
          buttons: [
            { reply_id: 'porte_1_5', title: '1 a 5 corretores', next_node_key: 'btn_investimento_anuncios' },
            { reply_id: 'porte_6_15', title: '6 a 15 corretores', next_node_key: 'btn_investimento_anuncios' },
            { reply_id: 'porte_mais_15', title: '+15 corretores', next_node_key: 'btn_investimento_anuncios' },
          ],
        },
      },
      {
        node_key: 'btn_investimento_anuncios',
        node_type: 'send_buttons',
        position_x: 1580,
        position_y: 180,
        config: {
          text: 'Qual a faixa de investimento mensal da sua empresa em anúncios e marketing?',
          buttons: [
            { reply_id: 'invest_ate_2k', title: 'Até R$ 2.000/mês', next_node_key: 'lista_gargalos' },
            { reply_id: 'invest_2k_5k', title: 'R$ 2k a R$ 5k/mês', next_node_key: 'lista_gargalos' },
            { reply_id: 'invest_acima_5k', title: 'Acima de R$ 5k/mês', next_node_key: 'lista_gargalos' },
          ],
        },
      },
      {
        node_key: 'lista_gargalos',
        node_type: 'send_list',
        position_x: 1880,
        position_y: 180,
        config: {
          text: 'Qual é o principal desafio comercial do seu negócio hoje?',
          button_label: 'Ver Desafios',
          sections: [
            {
              title: 'Principais Gargalos',
              rows: [
                {
                  reply_id: 'desafio_leads_frios',
                  title: 'Leads Desqualificados',
                  description: 'Muitos contatos curiosos que não compram e desmotivam a equipe',
                  next_node_key: 'input_responsavel',
                },
                {
                  reply_id: 'desafio_pouco_volume',
                  title: 'Baixo Volume',
                  description: 'Falta de leads diários para manter os corretores aquecidos',
                  next_node_key: 'input_responsavel',
                },
                {
                  reply_id: 'desafio_conversao',
                  title: 'Taxa de Conversão',
                  description: 'Dificuldade em transformar contatos em visitas e propostas',
                  next_node_key: 'input_responsavel',
                },
                {
                  reply_id: 'desafio_processo',
                  title: 'Atendimento Lento',
                  description: 'Sem automação de WhatsApp e CRM estruturado',
                  next_node_key: 'input_responsavel',
                },
              ],
            },
          ],
        },
      },
      {
        node_key: 'input_responsavel',
        node_type: 'collect_input',
        position_x: 2180,
        position_y: 180,
        config: {
          prompt_text: 'Perfeito! Com quem temos o prazer de falar? (Por favor, digite seu nome e cargo na imobiliária/empresa):',
          var_key: 'nome_responsavel',
          next_node_key: 'input_whatsapp_lead',
        },
      },
      {
        node_key: 'input_whatsapp_lead',
        node_type: 'collect_phone',
        position_x: 2480,
        position_y: 180,
        config: {
          prompt_text: 'Qual o seu melhor WhatsApp direto para enviarmos o diagnóstico personalizado?',
          var_key: 'whatsapp_responsavel',
          next_node_key: 'msg_conclusao',
        },
      },
      {
        node_key: 'msg_conclusao',
        node_type: 'send_message',
        position_x: 2780,
        position_y: 180,
        config: {
          text: 'Muito obrigado {{vars.nome_responsavel}}! Analisamos as informações da {{vars.nome_empresa}} e identificamos oportunidades imediatas para acelerar sua geração de novos clientes.\n\nUm dos nossos estrategistas seniores entrará em contato em instantes no seu WhatsApp para apresentar o diagnóstico personalizado.',
          next_node_key: 'handoff_especialista',
        },
      },
      {
        node_key: 'handoff_especialista',
        node_type: 'handoff',
        position_x: 3080,
        position_y: 180,
        config: { note: `Lead B2B qualificado: Assessoria de Marketing (${segmentTitle})` },
      },
    ],
  };
}

/**
 * Funil Especializado de Consulta de Tarô por IA
 * 100% aderente aos limites estritos do WhatsApp e Typebot:
 * - Botões: máximo 3 por mensagem, títulos com até 20 caracteres
 * - Listas interativas para 4+ opções (ex: temas de consulta)
 * - Consulta realizada diretamente pela IA (nó ai_chat)
 * - Zero erros de validação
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
          text: 'Olá! Seja bem-vindo(a) ao Portal de Tarô por IA 🔮✨\n\nAqui unimos a sabedoria dos arquétipos à inteligência artificial para trazer reflexão e clareza para o seu momento.\n\n⚠️ *Aviso Legal:* Esta leitura é gerada por IA exclusivamente para reflexão, autoconhecimento e entretenimento, sem previsões deterministas sobre o futuro.',
          next_node_key: 'btn_menu_inicial',
        },
      },
      {
        node_key: 'btn_menu_inicial',
        node_type: 'send_buttons',
        position_x: 680,
        position_y: 180,
        config: {
          text: 'Como você deseja iniciar sua experiência?',
          buttons: [
            { reply_id: 'btn_iniciar_consulta', title: '🔮 Fazer Consulta', next_node_key: 'lista_temas' },
            { reply_id: 'btn_como_funciona', title: 'ℹ️ Como Funciona', next_node_key: 'msg_como_funciona' },
            { reply_id: 'btn_suporte', title: '💬 Suporte / Ajuda', next_node_key: 'msg_suporte' },
          ],
        },
      },
      {
        node_key: 'msg_como_funciona',
        node_type: 'send_message',
        position_x: 980,
        position_y: 380,
        config: {
          text: '✨ *Como funciona a consulta de Tarô:*\n\n1️⃣ Você escolhe o tema e traz sua dúvida ou intenção.\n2️⃣ Seleciona a tiragem desejada (3 ou 5 cartas).\n3️⃣ Realiza o pagamento seguro via Pix.\n4️⃣ A Mestra de Tarô por IA sorteia as cartas do baralho de 78 arcanos e realiza a interpretação profunda e acolhedora em tempo real!',
          next_node_key: 'btn_menu_inicial',
        },
      },
      {
        node_key: 'msg_suporte',
        node_type: 'send_message',
        position_x: 980,
        position_y: 540,
        config: {
          text: 'Precisa de ajuda ou teve alguma dúvida durante sua consulta? Nossa equipe humana está à disposição para te atender.',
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
      {
        node_key: 'lista_temas',
        node_type: 'send_list',
        position_x: 980,
        position_y: 180,
        config: {
          text: 'Para começarmos, selecione qual área da sua vida você deseja consultar:',
          button_label: 'Ver Temas',
          sections: [
            {
              title: 'Áreas de Consulta',
              rows: [
                {
                  reply_id: 'tema_amor',
                  title: '❤️ Amor & Relações',
                  description: 'Vida amorosa, relacionamentos e laços afetivos',
                  next_node_key: 'input_pergunta',
                },
                {
                  reply_id: 'tema_trabalho',
                  title: '💼 Trabalho & Carreira',
                  description: 'Vida profissional, finanças e projetos',
                  next_node_key: 'input_pergunta',
                },
                {
                  reply_id: 'tema_decisoes',
                  title: '⚖️ Decisões & Escolhas',
                  description: 'Dilemas, novos rumos e caminhos',
                  next_node_key: 'input_pergunta',
                },
                {
                  reply_id: 'tema_geral',
                  title: '🌟 Leitura Geral',
                  description: 'Visão ampla das energias do seu momento',
                  next_node_key: 'input_pergunta',
                },
              ],
            },
          ],
        },
      },
      {
        node_key: 'input_pergunta',
        node_type: 'collect_input',
        position_x: 1280,
        position_y: 180,
        config: {
          prompt_text: 'Qual pergunta, situação ou intenção você gostaria de levar para as cartas?\n\n*(💡 Caso prefira não escrever nada específico, basta enviar "Seguir" para uma leitura aberta do seu momento).*',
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
          text: 'Escolha a profundidade da sua consulta de Tarô:\n\n🎴 *3 Cartas (R$ 19,90)*: Situação Atual, Ponto de Atenção e Caminho a Considerar.\n\n🔮 *5 Cartas (R$ 39,90)*: Situação Atual, Influência Oculta, Ponto de Atenção, Possibilidade Futura e Caminho.',
          buttons: [
            {
              reply_id: 'plano_3_cartas',
              title: 'Tiragem 3 Cartas',
              next_node_key: 'msg_resumo_3_cartas',
            },
            {
              reply_id: 'plano_5_cartas',
              title: 'Tiragem 5 Cartas',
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
          text: '📋 *Resumo do Pedido:*\n• **Plano:** Tiragem Essencial de 3 Cartas (R$ 19,90)\n• **Sua Pergunta:** {{vars.pergunta_cliente}}\n\nAbaixo está a sua chave Pix para liberar sua consulta com a IA:',
          next_node_key: 'checkout_pix_3',
        },
      },
      {
        node_key: 'msg_resumo_5_cartas',
        node_type: 'send_message',
        position_x: 1880,
        position_y: 260,
        config: {
          text: '📋 *Resumo do Pedido:*\n• **Plano:** Tiragem Completa de 5 Cartas (R$ 39,90)\n• **Sua Pergunta:** {{vars.pergunta_cliente}}\n\nAbaixo está a sua chave Pix para liberar sua consulta com a IA:',
          next_node_key: 'checkout_pix_5',
        },
      },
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
          text: 'Copie a chave Pix acima ou escaneie o QR Code no app do seu banco.\n\nAssim que realizar o pagamento, toque abaixo para iniciar sua leitura com a IA:',
          buttons: [
            { reply_id: 'btn_iniciar_leitura', title: 'Liberar Consulta', next_node_key: 'ai_consulta_taro' },
            { reply_id: 'btn_trocar_plano', title: 'Alterar Plano', next_node_key: 'btn_escolha_plano' },
            { reply_id: 'btn_ajuda_pix', title: 'Preciso de Ajuda', next_node_key: 'msg_suporte' },
          ],
        },
      },
      {
        node_key: 'ai_consulta_taro',
        node_type: 'ai_chat',
        position_x: 2800,
        position_y: 180,
        config: {
          system_prompt: `Você é uma sábia, intuitiva e acolhedora Mestra e Oráculo de Tarô.
Sua missão é realizar a consulta completa de Tarô do consulente por IA com empatia, sabedoria arquetípica e clareza.

DADOS DA CONSULTA:
- Pergunta / Reflexão do Consulente: {{vars.pergunta_cliente}}

INSTRUÇÕES DE EXECUÇÃO:
1. Sorteie as cartas do baralho tradicional de 78 Arcanos (Arcanos Maiores e Menores), SEM repetição na mesma tiragem.
2. Apresente as cartas de acordo com as posições da tiragem:
   - Carta 1 (Situação Atual): a energia que rege o presente do consulente.
   - Carta 2 (Ponto de Atenção): o desafio oculto ou aprendizado a integrar.
   - Carta 3 (Caminho a Considerar): o conselho prático e sábio de evolução.
   (Se 5 cartas, adicione Influência Oculta e Possibilidade Futura).
3. Para cada carta, revele o Nome da Carta (ex: '🎴 1. A Estrela (XVII)'), seu arquétipo e a interpretação acolhedora conectando diretamente com a situação do consulente.
4. Conclua com uma SÍNTESE DO ORÁCULO e um CONSELHO PRÁTICO de reflexão para o dia a dia.
5. Tom de voz: acolhedor, inspirador e empático, sem certezas dogmáticas ou previsões deterministas sobre o futuro.`,
          user_prompt: 'Por favor, abra o oráculo e realize minha consulta de Tarô sobre a pergunta: "{{vars.pergunta_cliente}}".',
          save_to_var: 'leitura_taro',
          next_node_key: 'msg_leitura_completa',
        },
      },
      {
        node_key: 'msg_leitura_completa',
        node_type: 'send_message',
        position_x: 3120,
        position_y: 180,
        config: {
          text: '🔮 *Sua Consulta de Tarô foi Revelada:*\n\n{{vars.leitura_taro}}\n\n✨ *O Oráculo acolhe seus passos.* Guarde essas reflexões no seu coração.',
          next_node_key: 'btn_conclusao_consulta',
        },
      },
      {
        node_key: 'btn_conclusao_consulta',
        node_type: 'send_buttons',
        position_x: 3440,
        position_y: 180,
        config: {
          text: 'O que você deseja fazer agora?',
          buttons: [
            { reply_id: 'btn_nova_consulta', title: '🔮 Nova Consulta', next_node_key: 'lista_temas' },
            { reply_id: 'btn_salvar_leitura', title: '🔗 Salvar Leitura', next_node_key: 'msg_link_seguro' },
            { reply_id: 'btn_suporte_final', title: '💬 Falar com Suporte', next_node_key: 'msg_suporte' },
          ],
        },
      },
      {
        node_key: 'msg_link_seguro',
        node_type: 'send_message',
        position_x: 3740,
        position_y: 280,
        config: {
          text: 'Aqui está seu link permanente para rever sua tiragem e conselhos sempre que quiser:\n{{vars.link_consulta_segura}}',
          next_node_key: 'end_flow',
        },
      },
      {
        node_key: 'end_flow',
        node_type: 'end',
        position_x: 4040,
        position_y: 180,
        config: {},
      },
    ],
  };
}

/**
 * Funil B2C para Imobiliárias que vendem/alugam imóveis diretamente ao consumidor final.
 */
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
            { reply_id: 'btn_exame', title: 'Resultados Exames', next_node_key: 'input_paciente' },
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
            { reply_id: 'btn_atendente', title: 'Falar Atendente', next_node_key: 'handoff_time' },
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

  // 2. Assessoria de Marketing / Agência / Tráfego Pago / Consultoria B2B
  // Tem prioridade absoluta sobre imobiliária e clínica quando o serviço for de marketing/consultoria
  const isMarketingOrAgency =
    p.includes('marketing') ||
    p.includes('assessoria') ||
    p.includes('agência') ||
    p.includes('agencia') ||
    p.includes('tráfego') ||
    p.includes('trafego') ||
    p.includes('anúncio') ||
    p.includes('anuncio') ||
    p.includes('publicidade') ||
    p.includes('growth') ||
    p.includes('social media') ||
    p.includes('copywriting') ||
    p.includes('consultoria b2b') ||
    p.includes('software b2b') ||
    p.includes('gestão de tráfego');

  if (isMarketingOrAgency) {
    return buildMarketingAgencyFlow(prompt);
  }

  // 3. Imobiliária B2C (apenas se NÃO for marketing/assessoria para imobiliárias)
  const isRealEstate =
    (p.includes('imob') || p.includes('imóvel') || p.includes('imovel') || p.includes('corret') || p.includes('apartamento')) &&
    !isMarketingOrAgency;

  if (isRealEstate) {
    return buildRealEstateFlow();
  }

  // 4. Clínica Médica / Saúde B2C (apenas se NÃO for marketing/assessoria para clínicas)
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
    !isTarotOrEsoteric &&
    !isMarketingOrAgency;

  if (isHealth) {
    return buildHealthFlow();
  }

  return buildUniversalSalesFlow(prompt);
}

/**
 * Normaliza e sanitiza nós gerados pela IA para garantir que nunca quebrem
 * as regras de validação estritas do WhatsApp (Meta) e da arquitetura do WACRM.
 */
function normalizeGeneratedNodes(nodes: BuilderNode[]): BuilderNode[] {
  if (!Array.isArray(nodes)) return [];

  const knownKeys = new Set(nodes.map((n) => n.node_key));

  return nodes.map((node, idx) => {
    const config = { ...node.config };

    // 1. Corrige campos de texto genéricos (message/body -> text)
    if (node.node_type === 'send_message') {
      config.text = String(config.text || config.message || config.body || 'Mensagem do assistente').trim();
    }

    // 2. Corrige inputs (prompt_text, var_key)
    if (
      node.node_type === 'collect_input' ||
      node.node_type === 'collect_number' ||
      node.node_type === 'collect_email' ||
      node.node_type === 'collect_phone' ||
      node.node_type === 'collect_date'
    ) {
      config.prompt_text = String(config.prompt_text || config.text || config.message || 'Por favor, informe:').trim();
      const rawVar = String(config.var_key || `var_${node.node_key}`).trim();
      config.var_key = /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(rawVar) ? rawVar : `var_${idx}`;
    }

    // 3. Sanitiza botões para respeitar o limite estrito do WhatsApp:
    // - Máximo 3 botões
    // - Título com no máximo 20 caracteres
    if (node.node_type === 'send_buttons') {
      config.text = String(config.text || config.message || 'Selecione uma opção:').trim();
      const rawButtons = Array.isArray(config.buttons) ? (config.buttons as any[]) : [];
      config.buttons = rawButtons.slice(0, 3).map((b, bIdx) => {
        const rawTitle = String(b.title || `Opção ${bIdx + 1}`).trim();
        const safeTitle = rawTitle.length > 20 ? rawTitle.slice(0, 20) : rawTitle;
        return {
          reply_id: String(b.reply_id || `btn_${node.node_key}_${bIdx}`).trim(),
          title: safeTitle,
          next_node_key: b.next_node_key && knownKeys.has(b.next_node_key) ? b.next_node_key : undefined,
        };
      });
    }

    // 4. Coordenadas padrão para o visual canvas
    const position_x = typeof node.position_x === 'number' ? node.position_x : 60 + idx * 300;
    const position_y = typeof node.position_y === 'number' ? node.position_y : 180;

    return {
      ...node,
      position_x,
      position_y,
      config,
    };
  });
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

/**
 * The model can follow the JSON contract and still misunderstand the offer.
 * Keep this guard deterministic: a B2B marketing request must never become a
 * consumer property-sales funnel just because the model returned valid JSON.
 */
function isConsumerRealEstateMismatch(prompt: string, nodes: BuilderNode[]): boolean {
  const request = prompt.toLowerCase();
  const asksForMarketing = /(marketing|assessoria|agênc|agenc|tráfego|trafego|publicidade|social media|growth|consultoria)/i.test(request);
  const asksForRealEstate = /(imob|imóv|imov|corret|apartamento|casa)/i.test(request);
  if (!asksForMarketing || !asksForRealEstate) return false;

  const generated = JSON.stringify(nodes).toLowerCase();
  return /(comprar imóvel|comprar im[oó]vel|alugar im[oó]vel|venda de im[oó]veis|apartamento|orcamento_imovel|orçamento do imóvel)/i.test(generated)
    && !/(assessoria|marketing|anúncio|anuncio|corretor(es)? na equipe|gargalo comercial)/i.test(generated);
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

    const strategy = body.strategy || inferStrategy(prompt);
    if (body.mode === 'strategy') {
      return NextResponse.json({ strategy });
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
        strategy,
        commercial_review: commercialReview(strategy, fallbackFlow.nodes),
      });
    }

    const systemPrompt = `Você é um arquiteto sênior especialista em estratégia comercial, automação e funis de WhatsApp e Typebot para o CRM WACRM.
Sua missão é criar a estrutura lógica completa de um funil em formato JSON.

BRIEFING ESTRATÉGICO JÁ DEFINIDO (não ignore este contexto):
${JSON.stringify(strategy, null, 2)}
Construa uma jornada coerente com esse briefing. Faça qualificação progressiva, evite perguntas redundantes, conduza o lead ao CTA principal e crie caminhos distintos para lead quente, lead em avaliação e atendimento humano quando fizer sentido.

REGRAS CRÍTICAS DE COMPREENSÃO DE NICHO (B2B vs B2C):
1. ATENÇÃO MÁXIMA A ASSESSORIAS E SERVIÇOS B2B:
   - Se o usuário pedir um funil para "assessoria de marketing para imobiliárias", "agência de tráfego para corretores", "consultoria para clínicas", "software para advogados", o negócio atendido é a ASSESSORIA/AGÊNCIA que quer atrair e qualificar DONOS/GESTORES dessas empresas para contratarem seus serviços!
   - NUNCA crie um funil de venda de imóveis ("comprar ou alugar apartamento") quando o usuário pedir assessoria de marketing para imobiliárias! Pergunte: nome da imobiliária, quantidade de corretores na equipe, verba mensal em anúncios, principal gargalo comercial e agendamento de diagnóstico!
2. NUNCA classifique como clínica médica algo que seja esotérico, espiritual, oráculo ou tarô! "Consulta de tarô" é leitura de cartas / entretenimento / autoconhecimento!
3. REGRAS CRÍTICAS DE VALIDAÇÃO (WHATSAPP META & TYPEBOT):
   - 'send_buttons' DEVE TER NO MÁXIMO 3 BOTÕES! Se houver 4 ou mais opções, use 'send_list' com 'sections' e 'rows'.
   - O TÍTULO DE QUALQUER BOTÃO DEVE TER NO MÁXIMO 20 CARACTERES! (Limite estrito da API do WhatsApp). Ex: "Tiragem 3 Cartas", "Falar Consultor".
   - Toda 'condition' DEVE conter 'subject': 'var', 'subject_key', 'operator', 'value', 'true_next', 'false_next'.

ESTRUTURA DO JSON DE RESPOSTA:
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
Responda EXCLUSIVAMENTE o objeto JSON, sem nenhum texto introdutório ou cercas extras.`;

    try {
      const generated = await generateReply({
        config: aiConfig,
        systemPrompt,
        messages: [{ role: 'user', content: prompt }],
      });

      const parsed = extractJsonFromText(generated.text) as any;

      if (parsed && Array.isArray(parsed.nodes) && parsed.nodes.length >= 2 && !isConsumerRealEstateMismatch(prompt, parsed.nodes)) {
        const normalizedNodes = normalizeGeneratedNodes(parsed.nodes);
        const typebotJson = exportToTypebot(
          { name: parsed.name || 'Funil Gerado por IA', trigger_config: parsed.trigger_config },
          normalizedNodes
        );
        return NextResponse.json({
          name: parsed.name || 'Funil Gerado por IA',
          trigger_config: parsed.trigger_config || { keywords: ['oi', 'ola'], match_type: 'contains' },
          nodes: normalizedNodes,
          typebot_json: typebotJson,
          strategy,
          commercial_review: commercialReview(strategy, normalizedNodes),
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
      strategy,
      commercial_review: commercialReview(strategy, fallback.nodes),
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}
