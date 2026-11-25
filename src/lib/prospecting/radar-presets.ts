import { normalizePhone } from '@/lib/whatsapp/phone-utils';

export interface RadarSearchParams {
  cnae?: string;
  cnaes?: string[];
  uf?: string;
  city?: string;
  days?: number;
  minCapital?: number;
  maxCapital?: number;
  onlyDecisionMaker?: boolean;
  onlyCellPhone?: boolean;
  excludeMei?: boolean;
  limit?: number;
}

export interface RadarPartner {
  nome: string;
  qualificacao: string;
  cargo: string;
  isDecisor: boolean;
}

export interface RadarLeadResult {
  cnpj: string;
  cnpjFormatted: string;
  razaoSocial: string;
  nomeFantasia?: string;
  cnaePrincipal: string;
  cnaeDescricao?: string;
  capitalSocial: number;
  capitalSocialFormatted: string;
  dataAbertura: string;
  situacao: string;
  porte: string;
  uf: string;
  municipio?: string;
  enderecoCompleto?: string;
  telefone?: string;
  whatsapp?: string;
  email?: string;
  isMei: boolean;
  decisor?: RadarPartner;
  socios: RadarPartner[];
  source: 'radar_receita_federal';
  providerUsed: string;
}

export interface RadarSearchResponse {
  leads: RadarLeadResult[];
  total: number;
  limit: number;
  providerUsed: string;
  notice?: string;
}

export const CNAE_PRESETS: Array<{ code: string; label: string; category: string }> = [
  { code: '5611201', label: 'Restaurantes e similares', category: 'Alimentação' },
  { code: '5611203', label: 'Lanchonetes, casas de chá, sucos', category: 'Alimentação' },
  { code: '5620104', label: 'Fornecimento de alimentos preparados (Buffet)', category: 'Alimentação' },
  { code: '6821801', label: 'Corretagem na compra e venda de imóveis', category: 'Imobiliário' },
  { code: '6821802', label: 'Corretagem no aluguel de imóveis', category: 'Imobiliário' },
  { code: '8630503', label: 'Atividade médica ambulatorial restrita a consultas', category: 'Saúde' },
  { code: '8630504', label: 'Atividade odontológica', category: 'Saúde' },
  { code: '8650002', label: 'Atividades de profissionais da nutrição', category: 'Saúde' },
  { code: '9313100', label: 'Atividades de condicionamento físico (Academias)', category: 'Fitness' },
  { code: '9602501', label: 'Cabeleireiros, manicure e pedicure', category: 'Beleza' },
  { code: '9602502', label: 'Atividades de estética e outros cuidados de beleza', category: 'Beleza' },
  { code: '4712100', label: 'Comércio varejista de mercadorias em geral (Minimercados)', category: 'Varejo' },
  { code: '4781000', label: 'Comércio varejista de artigos do vestuário e acessórios', category: 'Varejo' },
  { code: '6201501', label: 'Desenvolvimento de programas de computador sob encomenda', category: 'Tecnologia' },
  { code: '6204000', label: 'Consultoria em tecnologia da informação', category: 'Tecnologia' },
  { code: '4120400', label: 'Construção de edifícios', category: 'Construção' },
  { code: '4399103', label: 'Obras de alvenaria e acabamentos', category: 'Construção' },
  { code: '6911701', label: 'Serviços advocatícios', category: 'Serviços Profissionais' },
  { code: '6920601', label: 'Atividades de contabilidade', category: 'Serviços Profissionais' },
  { code: '7319002', label: 'Promoção de vendas e publicidade', category: 'Marketing' },
  { code: '4789004', label: 'Comércio varejista de animais vivos e artigos para animais (Pet Shop)', category: 'Pet Shop & Vet' },
  { code: '9609208', label: 'Higiene e embelezamento de animais domésticos (Banho e Tosa)', category: 'Pet Shop & Vet' },
  { code: '7500100', label: 'Atividades veterinárias', category: 'Pet Shop & Vet' },
];

export function formatCurrencyBRL(val: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 0,
  }).format(val);
}

export function normalizeDecisorRole(qualificacao: string): string {
  const q = qualificacao.toLowerCase();
  if (q.includes('socio-administrador') || q.includes('sócio-administrador')) return 'Sócio-Administrador';
  if (q.includes('administrador')) return 'Administrador';
  if (q.includes('diretor')) return 'Diretor';
  if (q.includes('presidente')) return 'Presidente';
  if (q.includes('titular')) return 'Titular';
  if (q.includes('gerente')) return 'Gerente Delegado';
  return qualificacao || 'Sócio';
}

/**
 * Reconstruct Brazilian cell phone with 9th digit if omitted by Receita Federal.
 */
export function reconstructWhatsAppPhone(ddd?: string, tel?: string): string | undefined {
  if (!tel) return undefined;
  const cleanTel = tel.replace(/\D/g, '');
  const cleanDdd = (ddd || '').replace(/\D/g, '');

  if (cleanTel.length === 8 && cleanTel.startsWith('9')) {
    const full = `55${cleanDdd}9${cleanTel}`;
    return normalizePhone(full);
  }

  if (cleanTel.length === 9 && cleanTel.startsWith('9')) {
    const full = `55${cleanDdd}${cleanTel}`;
    return normalizePhone(full);
  }

  if (cleanDdd && cleanTel) {
    const full = `55${cleanDdd}${cleanTel}`;
    return normalizePhone(full);
  }

  return normalizePhone(cleanTel) || undefined;
}
