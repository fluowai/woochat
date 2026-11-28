export type VerticalModuleCode =
  | 'real_estate'
  | 'medical_clinic'
  | 'medical_clinic_commercial'
  | 'legal_services'
  | 'automotive'
  | 'barbershop'
  | 'construction_store';

export interface VerticalField {
  key: string;
  label: string;
  placeholder: string;
}

export interface VerticalModuleDefinition {
  code: VerticalModuleCode;
  slug: string;
  name: string;
  shortName: string;
  description: string;
  recordLabel: string;
  fields: VerticalField[];
}

export const VERTICAL_MODULES: VerticalModuleDefinition[] = [
  {
    code: 'real_estate',
    slug: 'imob',
    name: 'ImobIA',
    shortName: 'Imobiliário',
    description: 'Cadastre imóveis, organize oportunidades e acompanhe visitas pelo WhatsApp.',
    recordLabel: 'imóvel',
    fields: [
      { key: 'tipo', label: 'Tipo', placeholder: 'Apartamento, casa, terreno...' },
      { key: 'localizacao', label: 'Localização', placeholder: 'Bairro e cidade' },
      { key: 'valor', label: 'Valor', placeholder: 'R$ 0,00' },
      { key: 'quartos', label: 'Quartos', placeholder: 'Ex.: 3' },
      { key: 'codigo', label: 'Código', placeholder: 'Ex.: IM-001' },
    ],
  },
  {
    code: 'medical_clinic',
    slug: 'clinica',
    name: 'ClínicaIA',
    shortName: 'Clínicas',
    description: 'Organize pacientes, especialidades e próximos agendamentos em um só lugar.',
    recordLabel: 'paciente',
    fields: [
      { key: 'especialidade', label: 'Especialidade', placeholder: 'Ex.: Odontologia' },
      { key: 'procedimento', label: 'Procedimento', placeholder: 'Ex.: Avaliação, retorno...' },
      { key: 'profissional', label: 'Profissional', placeholder: 'Nome do profissional' },
      { key: 'agendamento', label: 'Agendamento', placeholder: 'Data e horário' },
      { key: 'origem', label: 'Origem', placeholder: 'WhatsApp, Google, indicação...' },
    ],
  },
  {
    code: 'medical_clinic_commercial',
    slug: 'clinica-comercial',
    name: 'Clínica Comercial IA',
    shortName: 'Comercial Clínico',
    description: 'Agenda, confirmação, pagamentos de sinal e reativação comercial de pacientes.',
    recordLabel: 'oportunidade clínica',
    fields: [
      { key: 'procedimento', label: 'Procedimento', placeholder: 'Consulta ou procedimento' },
      { key: 'profissional', label: 'Profissional', placeholder: 'Nome do profissional' },
      { key: 'data_agendamento', label: 'Data do agendamento', placeholder: 'Data e horário' },
      { key: 'status_pagamento', label: 'Pagamento', placeholder: 'Pendente, sinal pago ou confirmado' },
      { key: 'proxima_acao', label: 'Próxima ação', placeholder: 'Confirmar, lembrar ou reativar' },
    ],
  },
  {
    code: 'legal_services',
    slug: 'advocacia',
    name: 'AdvogadoIA',
    shortName: 'Advocacia',
    description: 'Registre casos, áreas jurídicas e consultas sem perder o contexto do cliente.',
    recordLabel: 'caso',
    fields: [
      { key: 'area', label: 'Área jurídica', placeholder: 'Cível, trabalhista, família...' },
      { key: 'demanda', label: 'Demanda', placeholder: 'Resumo curto do caso' },
      { key: 'urgencia', label: 'Urgência', placeholder: 'Baixa, média ou alta' },
      { key: 'consulta', label: 'Consulta', placeholder: 'Data e horário' },
      { key: 'responsavel', label: 'Responsável', placeholder: 'Advogado responsável' },
    ],
  },
  {
    code: 'automotive',
    slug: 'auto',
    name: 'AutoIA',
    shortName: 'Automotivo',
    description: 'Controle veículos, orçamentos e serviços com follow-up automatizado.',
    recordLabel: 'veículo',
    fields: [
      { key: 'placa', label: 'Placa', placeholder: 'ABC-1D23' },
      { key: 'veiculo', label: 'Veículo', placeholder: 'Marca, modelo e ano' },
      { key: 'servico', label: 'Serviço', placeholder: 'Revisão, funilaria...' },
      { key: 'orcamento', label: 'Orçamento', placeholder: 'R$ 0,00' },
      { key: 'entrega', label: 'Entrega prevista', placeholder: 'Data e horário' },
    ],
  },
  {
    code: 'barbershop',
    slug: 'barbearia',
    name: 'BarbeariaIA',
    shortName: 'Barbearia & Beleza',
    description: 'Gerencie serviços, profissionais, horários e atendimentos recorrentes de beleza.',
    recordLabel: 'agendamento',
    fields: [
      { key: 'servico', label: 'Serviço', placeholder: 'Corte, barba, coloração...' },
      { key: 'profissional', label: 'Profissional', placeholder: 'Nome do barbeiro ou especialista' },
      { key: 'horario', label: 'Horário', placeholder: 'Data e horário' },
      { key: 'valor', label: 'Valor', placeholder: 'R$ 0,00' },
      { key: 'observacoes', label: 'Observações', placeholder: 'Preferências do cliente' },
    ],
  },
  {
    code: 'construction_store',
    slug: 'materiais',
    name: 'ObraIA',
    shortName: 'Comércio & Materiais',
    description: 'Organize pedidos, orçamentos de materiais e entregas agendadas pelo WhatsApp.',
    recordLabel: 'pedido',
    fields: [
      { key: 'produto', label: 'Produto / Lista', placeholder: 'Cimento, piso, acabamento...' },
      { key: 'quantidade', label: 'Quantidade', placeholder: 'Ex.: 20 sacos, 45m²' },
      { key: 'valor', label: 'Valor', placeholder: 'R$ 0,00' },
      { key: 'entrega', label: 'Entrega', placeholder: 'Endereço ou data prevista' },
      { key: 'status', label: 'Status', placeholder: 'Orçamento, separado, entregue...' },
    ],
  },
];

export function getVerticalModule(value: string): VerticalModuleDefinition | null {
  return VERTICAL_MODULES.find((item) => item.slug === value || item.code === value) ?? null;
}
