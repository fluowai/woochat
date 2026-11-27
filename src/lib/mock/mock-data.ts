/**
 * ============================================================
 * Woodesk Comercial — Mock Data & Testing Engine
 * ============================================================
 * Proporciona um ambiente completo de demonstração e testes locais
 * para avaliar todas as funcionalidades (Dashboard, Contatos, Funil,
 * Automações, SaaS, Revenda e Licenciamento) sem depender de banco
 * de dados externo configurado.
 */

import type { User } from "@supabase/supabase-js";
import type {
  Contact,
  Deal,
  Pipeline,
  PipelineStage,
  Conversation,
  Message,
  Tag,
} from "@/types";
import type {
  ActivityItem,
  ConversationsSeriesPoint,
  MetricsBundle,
  PipelineDonutData,
  ResponseTimeSummary,
} from "@/lib/dashboard/types";

// ------------------------------------------------------------
// 1. Controle de Sessão Mock
// ------------------------------------------------------------

export const MOCK_COOKIE_NAME = "woodesk-mock-auth";

export function isMockMode(): boolean {
  if (typeof document === "undefined") return false;
  return (
    document.cookie.includes(`${MOCK_COOKIE_NAME}=`) ||
    localStorage.getItem(MOCK_COOKIE_NAME) === "true"
  );
}

export function enableMockMode(token = "admin"): void {
  if (typeof document === "undefined") return;
  document.cookie = `${MOCK_COOKIE_NAME}=${token}; path=/; max-age=86400; SameSite=Lax`;
  localStorage.setItem(MOCK_COOKIE_NAME, "true");
}

export function disableMockMode(): void {
  if (typeof document === "undefined") return;
  document.cookie = `${MOCK_COOKIE_NAME}=; path=/; max-age=0; SameSite=Lax`;
  localStorage.removeItem(MOCK_COOKIE_NAME);
}

// ------------------------------------------------------------
// 2. Usuário, Perfil e Organização Mock
// ------------------------------------------------------------

export const MOCK_ADMIN_USER: User = {
  id: "mock-user-admin-01",
  app_metadata: { provider: "email" },
  user_metadata: { full_name: "Administrador Wootech" },
  aud: "authenticated",
  created_at: "2026-01-01T00:00:00.000Z",
  email: "opauloargolo@gmail.com",
  phone: "+55 11 99999-8888",
  role: "authenticated",
  updated_at: new Date().toISOString(),
};

export const MOCK_ADMIN_PROFILE = {
  id: "mock-profile-admin-01",
  full_name: "Administrador Wootech",
  email: "opauloargolo@gmail.com",
  avatar_url: null,
  role: "owner",
  beta_features: ["flows", "agents", "platform", "reseller"],
  account_id: "mock-account-01",
  account_role: "owner" as const,
};

export const MOCK_ADMIN_ACCOUNT = {
  id: "mock-account-01",
  name: "Woodesk Imóveis & Negócios",
  default_currency: "BRL",
  segment: "imobiliarias" as const,
  onboarding_completed_at: "2026-01-01T00:00:00.000Z",
};

// ------------------------------------------------------------
// 3. Métricas e Gráficos do Dashboard Mock
// ------------------------------------------------------------

export const MOCK_METRICS: MetricsBundle = {
  activeConversations: {
    current: 28,
    previous: 6,
  },
  newContactsToday: {
    current: 14,
    previous: 9,
  },
  openDealsValue: 3850000,
  openDealsCount: 12,
  messagesSentToday: {
    current: 184,
    previous: 142,
  },
};

export function getMockConversationsSeries(rangeDays: number): ConversationsSeriesPoint[] {
  const points: ConversationsSeriesPoint[] = [];
  const now = new Date();

  for (let i = rangeDays - 1; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(d.getDate() - i);
    const day = d.toISOString().slice(0, 10);
    
    // Curva de mensagens realista com variação dia de semana vs final de semana
    const dayOfWeek = d.getDay();
    const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;
    const baseIncoming = isWeekend ? 12 : 28 + ((i * 3) % 15);
    const baseOutgoing = isWeekend ? 18 : 42 + ((i * 5) % 20);

    points.push({
      day,
      incoming: baseIncoming,
      outgoing: baseOutgoing,
    });
  }

  return points;
}

export const MOCK_PIPELINE_DONUT: PipelineDonutData = {
  stages: [
    { id: "stg-1", name: "Novo Lead", color: "#3b82f6", dealCount: 5, totalValue: 850000 },
    { id: "stg-2", name: "Qualificado por IA", color: "#eab308", dealCount: 4, totalValue: 1200000 },
    { id: "stg-3", name: "Visita Agendada", color: "#8b5cf6", dealCount: 3, totalValue: 950000 },
    { id: "stg-4", name: "Proposta Enviada", color: "#f97316", dealCount: 2, totalValue: 650000 },
    { id: "stg-5", name: "Fechado / Ganho", color: "#22c55e", dealCount: 8, totalValue: 2450000 },
  ],
  totalValue: 6100000,
};

export const MOCK_RESPONSE_TIME: ResponseTimeSummary = {
  thisWeekAvg: 3.2,
  lastWeekAvg: 4.5,
  buckets: [
    { dow: 0, avgMinutes: 3.2, samples: 42 },
    { dow: 1, avgMinutes: 2.8, samples: 55 },
    { dow: 2, avgMinutes: 3.5, samples: 48 },
    { dow: 3, avgMinutes: 2.4, samples: 51 },
    { dow: 4, avgMinutes: 3.8, samples: 60 },
    { dow: 5, avgMinutes: 5.1, samples: 26 },
    { dow: 6, avgMinutes: 6.4, samples: 14 },
  ],
};

export const MOCK_ACTIVITIES: ActivityItem[] = [
  {
    id: "act-1",
    kind: "automation",
    text: "IA Woodesk qualificou novo lead imobiliário: Dr. Roberto Guimarães (Score: 92/100)",
    at: new Date(Date.now() - 5 * 60 * 1000).toISOString(),
    href: "/contacts",
  },
  {
    id: "act-2",
    kind: "message",
    text: "Nova mensagem de Mariana Costa: 'Gostaria de visitar a cobertura no sábado às 10h'",
    at: new Date(Date.now() - 18 * 60 * 1000).toISOString(),
    href: "/inbox?c=conv-01",
  },
  {
    id: "act-3",
    kind: "deal",
    text: "Negócio 'Cobertura Vista Mar - Jardins' movido para Proposta Enviada (R$ 1.850.000)",
    at: new Date(Date.now() - 45 * 60 * 1000).toISOString(),
    href: "/pipelines",
  },
  {
    id: "act-4",
    kind: "automation",
    text: "Automação 'Lembrete de Visita Imobiliária' disparada via WhatsApp para Carlos Eduardo",
    at: new Date(Date.now() - 90 * 60 * 1000).toISOString(),
    href: "/automations",
  },
  {
    id: "act-5",
    kind: "broadcast",
    text: "Disparo em Massa 'Lançamento Woodesk Park' concluído com sucesso (450 destinatários)",
    at: new Date(Date.now() - 3 * 3600 * 1000).toISOString(),
    href: "/broadcasts",
  },
  {
    id: "act-6",
    kind: "contact",
    text: "Novo lead recebido via WhatsApp: Dra. Camila Rocha (+55 11 96655-4433)",
    at: new Date(Date.now() - 5 * 3600 * 1000).toISOString(),
    href: "/contacts",
  },
  {
    id: "act-7",
    kind: "deal",
    text: "Negócio ganho: 'Studio Jardins Paulista' - Fechado por R$ 480.000",
    at: new Date(Date.now() - 8 * 3600 * 1000).toISOString(),
    href: "/pipelines",
  },
  {
    id: "act-8",
    kind: "automation",
    text: "Automação 'Pesquisa de Satisfação Pós-Visita' enviada para Fernanda Alencar",
    at: new Date(Date.now() - 12 * 3600 * 1000).toISOString(),
    href: "/automations",
  },
];

// ------------------------------------------------------------
// 4. Contatos Mock (Segmento Imobiliário / Comercial)
// ------------------------------------------------------------

export const MOCK_TAGS: Tag[] = [
  { id: "tag-1", user_id: "mock-user-admin-01", name: "Lead Quente", color: "#ef4444", created_at: "2026-01-01" },
  { id: "tag-2", user_id: "mock-user-admin-01", name: "IA Qualificado", color: "#10b981", created_at: "2026-01-01" },
  { id: "tag-3", user_id: "mock-user-admin-01", name: "Visita Agendada", color: "#8b5cf6", created_at: "2026-01-01" },
  { id: "tag-4", user_id: "mock-user-admin-01", name: "Investidor", color: "#f59e0b", created_at: "2026-01-01" },
  { id: "tag-5", user_id: "mock-user-admin-01", name: "Alto Padrão", color: "#3b82f6", created_at: "2026-01-01" },
];

export const MOCK_CONTACTS: (Contact & { tags?: Tag[] })[] = [
  {
    id: "ct-1",
    user_id: "mock-user-admin-01",
    account_id: "mock-account-01",
    name: "Dr. Roberto Guimarães",
    phone: "+55 11 98877-6655",
    phone_normalized: "5511988776655",
    email: "roberto.guimaraes@clinica.med.br",
    company: "Guimarães Medicina",
    avatar_url: undefined,
    created_at: new Date(Date.now() - 1 * 86400 * 1000).toISOString(),
    updated_at: new Date(Date.now() - 1 * 3600 * 1000).toISOString(),
    tags: [MOCK_TAGS[0], MOCK_TAGS[1], MOCK_TAGS[4]],
  },
  {
    id: "ct-2",
    user_id: "mock-user-admin-01",
    account_id: "mock-account-01",
    name: "Mariana Costa",
    phone: "+55 11 97766-5544",
    phone_normalized: "5511977665544",
    email: "mariana.costa@arquitetura.com.br",
    company: "Costa Arquitetura & Design",
    avatar_url: undefined,
    created_at: new Date(Date.now() - 2 * 86400 * 1000).toISOString(),
    updated_at: new Date(Date.now() - 2 * 3600 * 1000).toISOString(),
    tags: [MOCK_TAGS[0], MOCK_TAGS[2]],
  },
  {
    id: "ct-3",
    user_id: "mock-user-admin-01",
    account_id: "mock-account-01",
    name: "Carlos Eduardo Silva",
    phone: "+55 21 99881-2233",
    phone_normalized: "5521998812233",
    email: "carlos.silva@techventures.io",
    company: "Tech Ventures Brasil",
    avatar_url: undefined,
    created_at: new Date(Date.now() - 3 * 86400 * 1000).toISOString(),
    updated_at: new Date(Date.now() - 4 * 3600 * 1000).toISOString(),
    tags: [MOCK_TAGS[3]],
  },
  {
    id: "ct-4",
    user_id: "mock-user-admin-01",
    account_id: "mock-account-01",
    name: "Dra. Camila Rocha",
    phone: "+55 11 96655-4433",
    phone_normalized: "5511966554433",
    email: "camila.rocha@advogados.com.br",
    company: "Rocha & Associados",
    avatar_url: undefined,
    created_at: new Date(Date.now() - 4 * 86400 * 1000).toISOString(),
    updated_at: new Date(Date.now() - 5 * 3600 * 1000).toISOString(),
    tags: [MOCK_TAGS[1], MOCK_TAGS[4]],
  },
  {
    id: "ct-5",
    user_id: "mock-user-admin-01",
    account_id: "mock-account-01",
    name: "Fernanda Alencar",
    phone: "+55 31 98765-4321",
    phone_normalized: "5531987654321",
    email: "fernanda.alencar@consultoria.com.br",
    company: "Alencar Consultoria Empresarial",
    avatar_url: undefined,
    created_at: new Date(Date.now() - 5 * 86400 * 1000).toISOString(),
    updated_at: new Date(Date.now() - 6 * 3600 * 1000).toISOString(),
    tags: [MOCK_TAGS[0], MOCK_TAGS[3]],
  },
  {
    id: "ct-6",
    user_id: "mock-user-admin-01",
    account_id: "mock-account-01",
    name: "Ricardo Mendes",
    phone: "+55 11 95544-3322",
    phone_normalized: "5511955443322",
    email: "ricardo.mendes@mendesinvest.com",
    company: "Mendes Invest Participações",
    avatar_url: undefined,
    created_at: new Date(Date.now() - 6 * 86400 * 1000).toISOString(),
    updated_at: new Date(Date.now() - 7 * 3600 * 1000).toISOString(),
    tags: [MOCK_TAGS[3], MOCK_TAGS[4]],
  },
];

// ------------------------------------------------------------
// 5. Funil de Vendas (Pipelines e Deals) Mock
// ------------------------------------------------------------

export const MOCK_PIPELINE: Pipeline = {
  id: "pipe-01",
  user_id: "mock-user-admin-01",
  name: "Woodesk Comercial - Vendas Imobiliárias",
  created_at: "2026-01-01",
};

export const MOCK_STAGES: PipelineStage[] = [
  { id: "stg-1", pipeline_id: "pipe-01", name: "Novo Lead", color: "#3b82f6", position: 0, created_at: "2026-01-01" },
  { id: "stg-2", pipeline_id: "pipe-01", name: "Qualificado por IA", color: "#eab308", position: 1, created_at: "2026-01-01" },
  { id: "stg-3", pipeline_id: "pipe-01", name: "Visita Agendada", color: "#8b5cf6", position: 2, created_at: "2026-01-01" },
  { id: "stg-4", pipeline_id: "pipe-01", name: "Proposta Enviada", color: "#f97316", position: 3, created_at: "2026-01-01" },
  { id: "stg-5", pipeline_id: "pipe-01", name: "Fechado / Ganho", color: "#22c55e", position: 4, created_at: "2026-01-01" },
];

export const MOCK_DEALS: Deal[] = [
  {
    id: "deal-01",
    user_id: "mock-user-admin-01",
    pipeline_id: "pipe-01",
    stage_id: "stg-4",
    contact_id: "ct-1",
    title: "Cobertura Vista Mar - Jardins (4 Suítes)",
    value: 1850000,
    currency: "BRL",
    notes: "Proposta formal entregue com sinal de 20%. Aguardando retorno da minuta.",
    status: "open",
    origin: "WhatsApp Inbound",
    created_at: new Date(Date.now() - 2 * 86400 * 1000).toISOString(),
  },
  {
    id: "deal-02",
    user_id: "mock-user-admin-01",
    pipeline_id: "pipe-01",
    stage_id: "stg-3",
    contact_id: "ct-2",
    title: "Apartamento 3 Quartos Moema (130m²)",
    value: 1150000,
    currency: "BRL",
    notes: "Visita agendada para sábado às 10h. Cliente muito interessada em vista alta.",
    status: "open",
    origin: "Campanha Lançamento Woodesk Park",
    created_at: new Date(Date.now() - 3 * 86400 * 1000).toISOString(),
  },
  {
    id: "deal-03",
    user_id: "mock-user-admin-01",
    pipeline_id: "pipe-01",
    stage_id: "stg-2",
    contact_id: "ct-3",
    title: "2 Studios Jardins Paulista (Investimento)",
    value: 840000,
    currency: "BRL",
    notes: "Lead respondeu questionário da IA confirmando perfil de renda e liquidez à vista.",
    status: "open",
    origin: "Indicação",
    created_at: new Date(Date.now() - 4 * 86400 * 1000).toISOString(),
  },
  {
    id: "deal-04",
    user_id: "mock-user-admin-01",
    pipeline_id: "pipe-01",
    stage_id: "stg-1",
    contact_id: "ct-4",
    title: "Casa em Alphaville Residencial 2",
    value: 3800000,
    currency: "BRL",
    notes: "Entrou via anúncio Meta. Aguardando primeiro contato do corretor.",
    status: "open",
    origin: "Instagram Ads",
    created_at: new Date(Date.now() - 1 * 86400 * 1000).toISOString(),
  },
  {
    id: "deal-05",
    user_id: "mock-user-admin-01",
    pipeline_id: "pipe-01",
    stage_id: "stg-5",
    contact_id: "ct-6",
    title: "Loteamento Fechado Alto Padrão (2 Lotes)",
    value: 1450000,
    currency: "BRL",
    notes: "Contrato assinado e comissões emitidas.",
    status: "won",
    origin: "Parceiro Imobiliário",
    created_at: new Date(Date.now() - 15 * 86400 * 1000).toISOString(),
  },
];

// ------------------------------------------------------------
// 6. Conversas e Mensagens da Caixa de Entrada Mock
// ------------------------------------------------------------

export const MOCK_CONVERSATIONS: Conversation[] = [
  {
    id: "conv-01",
    user_id: "mock-user-admin-01",
    contact_id: "ct-2",
    status: "open",
    last_message_text: "Gostaria de visitar a cobertura no sábado às 10h",
    last_message_at: new Date(Date.now() - 18 * 60 * 1000).toISOString(),
    unread_count: 1,
    created_at: new Date(Date.now() - 2 * 86400 * 1000).toISOString(),
    updated_at: new Date(Date.now() - 18 * 60 * 1000).toISOString(),
    contact: MOCK_CONTACTS[1],
  },
  {
    id: "conv-02",
    user_id: "mock-user-admin-01",
    contact_id: "ct-1",
    status: "open",
    last_message_text: "Perfeito, acabei de enviar a minuta da proposta por e-mail.",
    last_message_at: new Date(Date.now() - 45 * 60 * 1000).toISOString(),
    unread_count: 0,
    created_at: new Date(Date.now() - 3 * 86400 * 1000).toISOString(),
    updated_at: new Date(Date.now() - 45 * 60 * 1000).toISOString(),
    contact: MOCK_CONTACTS[0],
  },
  {
    id: "conv-03",
    user_id: "mock-user-admin-01",
    contact_id: "ct-3",
    status: "pending",
    last_message_text: "Qual é a rentabilidade estimada dos studios para locação por temporada?",
    last_message_at: new Date(Date.now() - 2 * 3600 * 1000).toISOString(),
    unread_count: 2,
    created_at: new Date(Date.now() - 5 * 86400 * 1000).toISOString(),
    updated_at: new Date(Date.now() - 2 * 3600 * 1000).toISOString(),
    contact: MOCK_CONTACTS[2],
  },
];

export const MOCK_MESSAGES: Record<string, Message[]> = {
  "conv-01": [
    {
      id: "msg-01",
      conversation_id: "conv-01",
      sender_type: "customer",
      content_type: "text",
      content_text: "Olá! Vi o anúncio do apartamento em Moema de 130m².",
      status: "read",
      created_at: new Date(Date.now() - 25 * 60 * 1000).toISOString(),
    },
    {
      id: "msg-02",
      conversation_id: "conv-01",
      sender_type: "bot",
      ai_generated: true,
      content_type: "text",
      content_text: "Olá Mariana! Seja bem-vinda à Woodesk Imóveis. Esse apartamento possui 3 dormitórios, varanda gourmet e 2 vagas demarcadas. Você tem interesse em agendar uma visita ou gostaria de receber o book de fotos primeiro?",
      status: "delivered",
      created_at: new Date(Date.now() - 24 * 60 * 1000).toISOString(),
    },
    {
      id: "msg-03",
      conversation_id: "conv-01",
      sender_type: "customer",
      content_type: "text",
      content_text: "Gostaria de visitar a cobertura no sábado às 10h",
      status: "delivered",
      created_at: new Date(Date.now() - 18 * 60 * 1000).toISOString(),
    },
  ],
};
