import { NextResponse } from 'next/server';
import { requireRole, toErrorResponse } from '@/lib/auth/account';
import { loadAiConfig } from '@/lib/ai/config';
import { generateReply } from '@/lib/ai/generate';
import type { BuilderNode } from '@/components/flows/shared';

interface AiGenerateFlowRequest {
  prompt: string;
  niche?: string;
}

function buildFallbackFlow(prompt: string): {
  name: string;
  trigger_config: { keywords: string[]; match_type: 'contains' };
  nodes: BuilderNode[];
} {
  const p = prompt.toLowerCase();
  const isRealEstate = p.includes('imob') || p.includes('imóvel') || p.includes('corret');
  const isHealth = p.includes('clínica') || p.includes('médic') || p.includes('consulta') || p.includes('saúde');
  const isEcommerce = p.includes('loja') || p.includes('produto') || p.includes('venda') || p.includes('cupom');

  if (isRealEstate) {
    return {
      name: 'Qualificação Imobiliária (IA)',
      trigger_config: { keywords: ['imóvel', 'comprar', 'alugar', 'apartamento'], match_type: 'contains' },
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
            next_node_key: 'split_teste',
          },
        },
        {
          node_key: 'split_teste',
          node_type: 'ab_split',
          position_x: 1880,
          position_y: 120,
          config: {
            split_percentage: 50,
            branch_a_next_node_key: 'msg_catalogo',
            branch_b_next_node_key: 'handoff_agent',
          },
        },
        {
          node_key: 'msg_catalogo',
          node_type: 'send_message',
          position_x: 2180,
          position_y: 60,
          config: {
            text: 'Obrigado {{vars.nome_cliente}}! Já separamos 3 opções dentro do seu perfil. Um consultor entrará em contato em instantes.',
            next_node_key: 'handoff_agent',
          },
        },
        {
          node_key: 'handoff_agent',
          node_type: 'handoff',
          position_x: 2480,
          position_y: 120,
          config: { note: 'Lead qualificado via Funil Imobiliário' },
        },
      ],
    };
  }

  if (isHealth) {
    return {
      name: 'Agendamento Clínica Médica (IA)',
      trigger_config: { keywords: ['consulta', 'marcar', 'horario', 'exame'], match_type: 'contains' },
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
            text: 'Olá! Você está no canal de atendimento da Clínica Integrada 🩺\nComo podemos te ajudar hoje?',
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
              { reply_id: 'btn_consulta', title: 'Agendar Consulta', next_node_key: 'input_paciente' },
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
            text: 'Trabalhamos com os principais planos: Unimed, Bradesco Saúde, Amil e SulAmérica, além de valores especiais particulares.',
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
            prompt_text: 'Qual a melhor data ou preferência de dia para seu atendimento?',
            var_key: 'data_preferencia',
            next_node_key: 'handoff_recepcao',
          },
        },
        {
          node_key: 'handoff_recepcao',
          node_type: 'handoff',
          position_x: 1560,
          position_y: 60,
          config: { note: 'Agendamento solicitado pelo paciente' },
        },
      ],
    };
  }

  // Default Universal Sales / Qualifying Flow
  return {
    name: `Funil Automático: ${prompt.slice(0, 30)}...`,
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
          next_node_key: 'split_variante',
        },
      },
      {
        node_key: 'split_variante',
        node_type: 'ab_split',
        position_x: 1260,
        position_y: 120,
        config: {
          split_percentage: 50,
          branch_a_next_node_key: 'msg_oferta_a',
          branch_b_next_node_key: 'msg_oferta_b',
        },
      },
      {
        node_key: 'msg_oferta_a',
        node_type: 'send_message',
        position_x: 1560,
        position_y: 60,
        config: {
          text: 'Perfeito! Enviamos os detalhes para seu e-mail e nosso especialista já foi acionado.',
          next_node_key: 'handoff_time',
        },
      },
      {
        node_key: 'msg_oferta_b',
        node_type: 'send_message',
        position_x: 1560,
        position_y: 200,
        config: {
          text: 'Excelente! Você acaba de desbloquear uma condição exclusiva válida para hoje.',
          next_node_key: 'handoff_time',
        },
      },
      {
        node_key: 'handoff_time',
        node_type: 'handoff',
        position_x: 1860,
        position_y: 120,
        config: { note: 'Transferido para consultor humano' },
      },
    ],
  };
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
      aiConfig = await loadAiConfig(supabase, accountId);
    } catch {
      // ignore
    }

    if (!aiConfig) {
      // Fallback deterministic generation
      const flow = buildFallbackFlow(prompt);
      return NextResponse.json(flow);
    }

    const systemPrompt = `Você é um arquiteto sênior especialista em automação e funis de WhatsApp para o CRM WACRM.
Dada a descrição do usuário, crie um funil completo contendo 'name', 'trigger_config' (com keywords em português), e 'nodes' (array de BuilderNode com node_key, node_type, position_x, position_y, config).
Nós suportados: start, send_message, send_buttons, send_list, send_media, collect_input, collect_number, collect_email, collect_phone, collect_date, rating, payment, ab_split, handoff, end, webhook, ai_chat.
Garanta que as conexões 'next_node_key' entre nós sejam válidas e formem uma sequência lógica fluida.
Responda EXCLUSIVAMENTE em JSON válido, sem cercas de markdown ou explicações.`;

    try {
      const generated = await generateReply({
        config: aiConfig,
        systemPrompt,
        messages: [{ role: 'user', content: prompt }],
      });

      const cleaned = generated.text.replace(/^```json/i, '').replace(/```$/i, '').trim();
      const parsed = JSON.parse(cleaned);

      if (parsed && Array.isArray(parsed.nodes) && parsed.nodes.length > 0) {
        return NextResponse.json(parsed);
      }
    } catch {
      // On parsing or model error, use the high-fidelity structured fallback
    }

    const fallback = buildFallbackFlow(prompt);
    return NextResponse.json(fallback);
  } catch (err) {
    return toErrorResponse(err);
  }
}
