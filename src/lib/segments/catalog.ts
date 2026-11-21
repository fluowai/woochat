import type { SegmentDefinition } from '@/lib/segments/types';

// Stage colours line up with the app's default palette (001 pipeline
// seeds use #3b82f6). Won is green, Lost is red/gray.
const BLUE = '#3b82f6';
const INDIGO = '#6366f1';
const VIOLET = '#8b5cf6';
const AMBER = '#f59e0b';
const ORANGE = '#f97316';
const TEAL = '#14b8a6';
const GREEN = '#22c55e';
const RED = '#ef4444';

/**
 * Imobiliárias — the first commercial segment. 8 stages matching the
 * Woodesk commercial funnel, with the fields a corretor actually
 * records on a lead.
 */
export const imobiliarias: SegmentDefinition = {
  id: 'imobiliarias',
  name: 'Imobiliárias',
  pipelineName: 'Funil imobiliário',
  stages: [
    { key: 'novo_lead', name: 'Novo lead', color: BLUE },
    { key: 'em_atendimento', name: 'Em atendimento', color: INDIGO },
    { key: 'qualificado', name: 'Qualificado', color: VIOLET },
    { key: 'visita_agendada', name: 'Visita agendada', color: AMBER },
    { key: 'proposta', name: 'Proposta', color: ORANGE },
    { key: 'negociacao', name: 'Negociação', color: TEAL },
    { key: 'ganho', name: 'Ganho', color: GREEN, isWon: true },
    { key: 'perdido', name: 'Perdido', color: RED, isLost: true },
  ],
  fields: [
    {
      key: 'compra_ou_locacao',
      name: 'Compra ou locação',
      type: 'select',
      options: ['Compra', 'Locação'],
    },
    { key: 'tipo_imovel', name: 'Tipo de imóvel', type: 'text' },
    { key: 'regiao_interesse', name: 'Região de interesse', type: 'text' },
    { key: 'faixa_investimento', name: 'Faixa de investimento', type: 'currency' },
    { key: 'prazo', name: 'Prazo', type: 'text' },
    {
      key: 'interesse_financiamento',
      name: 'Interesse em financiamento',
      type: 'select',
      options: ['Sim', 'Não', 'A avaliar'],
    },
    { key: 'imovel_interesse', name: 'Imóvel de interesse', type: 'text' },
    { key: 'corretor_responsavel', name: 'Corretor responsável', type: 'user' },
    { key: 'origem', name: 'Origem', type: 'select' },
    { key: 'data_visita', name: 'Data da visita', type: 'date' },
    { key: 'proxima_acao', name: 'Próxima ação', type: 'text' },
    { key: 'motivo_perda', name: 'Motivo de perda', type: 'select' },
  ],
  lossReasons: [
    'Preço acima do orçamento',
    'Sem retorno',
    'Comprou com concorrente',
    'Financiamento reprovado',
    'Perfil não atende',
    'Imóvel indisponível',
    'Desistiu',
    'Outro',
  ],
  origins: [
    'WhatsApp',
    'Instagram',
    'Facebook',
    'Site',
    'Portal imobiliário',
    'Indicação',
    'Meta Ads',
    'Google',
    'Outro',
  ],
};

/** Home Care — reserved; minimal placeholder so the id resolves. */
export const homeCare: SegmentDefinition = {
  id: 'home_care',
  name: 'Home Care',
  pipelineName: 'Funil Home Care',
  stages: [
    { key: 'novo_lead', name: 'Novo lead', color: BLUE },
    { key: 'em_atendimento', name: 'Em atendimento', color: INDIGO },
    { key: 'orcamento', name: 'Orçamento enviado', color: AMBER },
    { key: 'contratado', name: 'Contratado', color: GREEN, isWon: true },
    { key: 'perdido', name: 'Perdido', color: RED, isLost: true },
  ],
  fields: [
    { key: 'tipo_servico', name: 'Tipo de serviço', type: 'text' },
    { key: 'periodicidade', name: 'Periodicidade', type: 'select', options: ['Avulso', 'Semanal', 'Quinzenal', 'Mensal'] },
    { key: 'endereco', name: 'Endereço', type: 'text' },
    { key: 'valor_mensal', name: 'Valor mensal', type: 'currency' },
    { key: 'proxima_acao', name: 'Próxima ação', type: 'text' },
  ],
  lossReasons: ['Preço', 'Sem retorno', 'Fora da área', 'Contratou concorrente', 'Outro'],
  origins: ['WhatsApp', 'Indicação', 'Site', 'Meta Ads', 'Google', 'Outro'],
};

/** Prestadores de serviços — reserved placeholder. */
export const servicos: SegmentDefinition = {
  id: 'servicos',
  name: 'Prestadores de serviços',
  pipelineName: 'Funil de serviços',
  stages: [
    { key: 'novo_lead', name: 'Novo lead', color: BLUE },
    { key: 'em_atendimento', name: 'Em atendimento', color: INDIGO },
    { key: 'orcamento', name: 'Orçamento', color: AMBER },
    { key: 'execucao', name: 'Em execução', color: TEAL },
    { key: 'ganho', name: 'Ganho', color: GREEN, isWon: true },
    { key: 'perdido', name: 'Perdido', color: RED, isLost: true },
  ],
  fields: [
    { key: 'servico', name: 'Serviço', type: 'text' },
    { key: 'valor_estimado', name: 'Valor estimado', type: 'currency' },
    { key: 'prazo', name: 'Prazo', type: 'text' },
    { key: 'proxima_acao', name: 'Próxima ação', type: 'text' },
  ],
  lossReasons: ['Preço', 'Sem retorno', 'Prazo', 'Contratou concorrente', 'Outro'],
  origins: ['WhatsApp', 'Indicação', 'Site', 'Meta Ads', 'Google', 'Outro'],
};

/** Escritórios de advocacia — triagem, consulta e contratação. */
export const advocacia: SegmentDefinition = {
  id: 'advocacia',
  name: 'Advocacia',
  pipelineName: 'Funil jurídico',
  stages: [
    { key: 'novo_contato', name: 'Novo contato', color: BLUE },
    { key: 'triagem', name: 'Triagem', color: INDIGO },
    { key: 'consulta_agendada', name: 'Consulta agendada', color: VIOLET },
    { key: 'proposta', name: 'Proposta enviada', color: AMBER },
    { key: 'contratado', name: 'Contratado', color: GREEN, isWon: true },
    { key: 'perdido', name: 'Não contratado', color: RED, isLost: true },
  ],
  fields: [
    { key: 'area_juridica', name: 'Área jurídica', type: 'select', options: ['Cível', 'Trabalhista', 'Família', 'Empresarial', 'Previdenciária', 'Criminal', 'Outra'] },
    { key: 'tipo_demanda', name: 'Tipo de demanda', type: 'text' },
    { key: 'urgencia', name: 'Urgência', type: 'select', options: ['Baixa', 'Média', 'Alta'] },
    { key: 'consulta_agendada_em', name: 'Consulta agendada em', type: 'date' },
    { key: 'advogado_responsavel', name: 'Advogado responsável', type: 'user' },
    { key: 'proxima_acao', name: 'Próxima ação', type: 'text' },
  ],
  lossReasons: ['Sem urgência', 'Honorários', 'Sem retorno', 'Fora da área', 'Outro'],
  origins: ['WhatsApp', 'Google', 'Indicação', 'Site', 'Instagram', 'Outro'],
};

/** Clínicas e consultórios — captação, agendamento e retorno. */
export const clinicas: SegmentDefinition = {
  id: 'clinicas',
  name: 'Clínicas e consultórios',
  pipelineName: 'Funil de pacientes',
  stages: [
    { key: 'novo_lead', name: 'Novo contato', color: BLUE },
    { key: 'triagem', name: 'Triagem', color: INDIGO },
    { key: 'agendamento', name: 'Agendamento', color: VIOLET },
    { key: 'confirmado', name: 'Consulta confirmada', color: AMBER },
    { key: 'realizado', name: 'Atendimento realizado', color: TEAL },
    { key: 'recorrente', name: 'Retorno/recorrência', color: GREEN, isWon: true },
    { key: 'perdido', name: 'Sem agendamento', color: RED, isLost: true },
  ],
  fields: [
    { key: 'especialidade', name: 'Especialidade', type: 'text' },
    { key: 'procedimento_interesse', name: 'Procedimento de interesse', type: 'text' },
    { key: 'profissional', name: 'Profissional', type: 'user' },
    { key: 'data_agendamento', name: 'Data do agendamento', type: 'date' },
    { key: 'origem', name: 'Origem', type: 'select' },
    { key: 'proxima_acao', name: 'Próxima ação', type: 'text' },
  ],
  lossReasons: ['Preço', 'Sem agenda', 'Sem retorno', 'Desistiu', 'Outro'],
  origins: ['WhatsApp', 'Google', 'Instagram', 'Indicação', 'Site', 'Outro'],
};

/** Oficinas e serviços automotivos — orçamento, aprovação e revisão. */
export const automotivo: SegmentDefinition = {
  id: 'automotivo',
  name: 'Automotivo',
  pipelineName: 'Funil automotivo',
  stages: [
    { key: 'novo_contato', name: 'Novo contato', color: BLUE },
    { key: 'diagnostico', name: 'Diagnóstico', color: INDIGO },
    { key: 'orcamento', name: 'Orçamento enviado', color: AMBER },
    { key: 'aprovado', name: 'Serviço aprovado', color: VIOLET },
    { key: 'em_execucao', name: 'Em execução', color: TEAL },
    { key: 'concluido', name: 'Concluído', color: GREEN, isWon: true },
    { key: 'perdido', name: 'Não aprovado', color: RED, isLost: true },
  ],
  fields: [
    { key: 'placa', name: 'Placa', type: 'text' },
    { key: 'veiculo', name: 'Veículo', type: 'text' },
    { key: 'servico', name: 'Serviço solicitado', type: 'text' },
    { key: 'valor_orcamento', name: 'Valor do orçamento', type: 'currency' },
    { key: 'data_entrega', name: 'Data prevista de entrega', type: 'date' },
    { key: 'proxima_acao', name: 'Próxima ação', type: 'text' },
  ],
  lossReasons: ['Preço', 'Sem retorno', 'Prazo', 'Fez em outro local', 'Outro'],
  origins: ['WhatsApp', 'Google', 'Indicação', 'Instagram', 'Site', 'Outro'],
};

/** Generic — the neutral fallback for any business. */
export const generico: SegmentDefinition = {
  id: 'generico',
  name: 'Genérico',
  pipelineName: 'Funil comercial',
  stages: [
    { key: 'novo_lead', name: 'Novo lead', color: BLUE },
    { key: 'em_atendimento', name: 'Em atendimento', color: INDIGO },
    { key: 'qualificado', name: 'Qualificado', color: VIOLET },
    { key: 'proposta', name: 'Proposta', color: AMBER },
    { key: 'ganho', name: 'Ganho', color: GREEN, isWon: true },
    { key: 'perdido', name: 'Perdido', color: RED, isLost: true },
  ],
  fields: [
    { key: 'origem', name: 'Origem', type: 'select' },
    { key: 'proxima_acao', name: 'Próxima ação', type: 'text' },
  ],
  lossReasons: ['Preço', 'Sem retorno', 'Comprou concorrente', 'Outro'],
  origins: ['WhatsApp', 'Indicação', 'Site', 'Meta Ads', 'Google', 'Outro'],
};

export const SEGMENT_DEFINITIONS: Record<SegmentDefinition['id'], SegmentDefinition> = {
  imobiliarias,
  home_care: homeCare,
  servicos,
  advocacia,
  clinicas,
  automotivo,
  generico,
};
