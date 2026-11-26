import { normalizePhone } from '@/lib/whatsapp/phone-utils';

export type RadarProvider =
  | 'auto'
  | 'minhareceita'
  | 'pg_local'
  | 'cnpja'
  | 'casadosdados'
  | 'custom';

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
  cursor?: string;
  provider?: RadarProvider | string;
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
  cnaesSecundarios?: Array<{ codigo: string; descricao: string }>;
  naturezaJuridica?: string;
  capitalSocial: number;
  capitalSocialFormatted: string;
  dataAbertura: string;
  situacao: string;
  porte: string;
  uf: string;
  municipio?: string;
  logradouro?: string;
  bairro?: string;
  cep?: string;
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
  warning?: string;
  nextCursor?: string;
  scannedCount?: number;
  hasMore?: boolean;
}

export const BR_STATES: Array<{ uf: string; name: string }> = [
  { uf: 'AC', name: 'Acre' },
  { uf: 'AL', name: 'Alagoas' },
  { uf: 'AP', name: 'Amapá' },
  { uf: 'AM', name: 'Amazonas' },
  { uf: 'BA', name: 'Bahia' },
  { uf: 'CE', name: 'Ceará' },
  { uf: 'DF', name: 'Distrito Federal' },
  { uf: 'ES', name: 'Espírito Santo' },
  { uf: 'GO', name: 'Goiás' },
  { uf: 'MA', name: 'Maranhão' },
  { uf: 'MT', name: 'Mato Grosso' },
  { uf: 'MS', name: 'Mato Grosso do Sul' },
  { uf: 'MG', name: 'Minas Gerais' },
  { uf: 'PA', name: 'Pará' },
  { uf: 'PB', name: 'Paraíba' },
  { uf: 'PR', name: 'Paraná' },
  { uf: 'PE', name: 'Pernambuco' },
  { uf: 'PI', name: 'Piauí' },
  { uf: 'RJ', name: 'Rio de Janeiro' },
  { uf: 'RN', name: 'Rio Grande do Norte' },
  { uf: 'RS', name: 'Rio Grande do Sul' },
  { uf: 'RO', name: 'Rondônia' },
  { uf: 'RR', name: 'Roraima' },
  { uf: 'SC', name: 'Santa Catarina' },
  { uf: 'SP', name: 'São Paulo' },
  { uf: 'SE', name: 'Sergipe' },
  { uf: 'TO', name: 'Tocantins' },
];

export const CNAE_PRESETS: Array<{ code: string; label: string; category: string }> = [
  { code: '5611201', label: 'Restaurantes e similares', category: 'Alimentação' },
  { code: '4721102', label: 'Padarias e confeitarias com predominância de revenda', category: 'Alimentação' },
  { code: '1091102', label: 'Fabricação de produtos de padaria e confeitaria (produção própria)', category: 'Alimentação' },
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
  { code: '4771701', label: 'Comércio varejista de produtos farmacêuticos (Farmácias)', category: 'Varejo' },
  { code: '6201501', label: 'Desenvolvimento de programas de computador sob encomenda', category: 'Tecnologia' },
  { code: '6204000', label: 'Consultoria em tecnologia da informação', category: 'Tecnologia' },
  { code: '4120400', label: 'Construção de edifícios', category: 'Construção' },
  { code: '4399103', label: 'Obras de alvenaria e acabamentos', category: 'Construção' },
  { code: '6911701', label: 'Serviços advocatícios', category: 'Serviços Profissionais' },
  { code: '6920601', label: 'Atividades de contabilidade', category: 'Serviços Profissionais' },
  { code: '7319002', label: 'Promoção de vendas e publicidade', category: 'Marketing' },
  { code: '4520001', label: 'Serviços de manutenção e reparação mecânica de veículos', category: 'Automotivo' },
  { code: '4789004', label: 'Comércio varejista de animais vivos e artigos para animais (Pet Shop)', category: 'Pet Shop & Vet' },
  { code: '9609208', label: 'Higiene e embelezamento de animais domésticos (Banho e Tosa)', category: 'Pet Shop & Vet' },
  { code: '7500100', label: 'Atividades veterinárias', category: 'Pet Shop & Vet' },
];

export function formatCnpjMask(raw: string): string {
  const clean = (raw || '').replace(/[^0-9A-Za-z]/g, '').toUpperCase();
  if (clean.length !== 14) return raw || clean;
  return `${clean.slice(0, 2)}.${clean.slice(2, 5)}.${clean.slice(5, 8)}/${clean.slice(8, 12)}-${clean.slice(12)}`;
}

export function formatCurrencyBRL(val: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 0,
  }).format(Number.isFinite(val) ? val : 0);
}

export function normalizeDecisorRole(qualificacao: string): string {
  const q = (qualificacao || '').toLowerCase();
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

export interface ParsedReceitaPhone {
  display?: string;
  whatsapp?: string;
  isMobile: boolean;
}

/**
 * Parse Brazilian phone returned by Receita Federal / Minha Receita
 * (e.g. "1198765432", "11998765432", "1133445566" or separate ddd + tel).
 * Reconstructs missing 9th digit for mobile numbers starting with 6, 7, 8 or 9.
 */
export function parseReceitaPhone(rawPhone?: string, separateDdd?: string): ParsedReceitaPhone {
  const combined = separateDdd
    ? `${String(separateDdd).replace(/\D/g, '')}${String(rawPhone || '').replace(/\D/g, '')}`
    : String(rawPhone || '').replace(/\D/g, '');

  if (!combined) return { isMobile: false };

  let digits = combined;
  if ((digits.length === 12 || digits.length === 13) && digits.startsWith('55')) {
    digits = digits.slice(2);
  }

  if (digits.length < 10 || digits.length > 11) {
    return {
      display: rawPhone ? String(rawPhone).trim() : undefined,
      isMobile: false,
    };
  }

  const ddd = digits.slice(0, 2);
  const local = digits.slice(2);

  if (local.length === 9 && local.startsWith('9')) {
    return {
      display: `(${ddd}) ${local.slice(0, 5)}-${local.slice(5)}`,
      whatsapp: `55${ddd}${local}`,
      isMobile: true,
    };
  }

  if (local.length === 8 && /^[6789]/.test(local)) {
    const mobile9 = `9${local}`;
    return {
      display: `(${ddd}) ${mobile9.slice(0, 5)}-${mobile9.slice(5)}`,
      whatsapp: `55${ddd}${mobile9}`,
      isMobile: true,
    };
  }

  if (local.length === 8) {
    return {
      display: `(${ddd}) ${local.slice(0, 4)}-${local.slice(4)}`,
      isMobile: false,
    };
  }

  return {
    display: `(${ddd}) ${local}`,
    isMobile: false,
  };
}
