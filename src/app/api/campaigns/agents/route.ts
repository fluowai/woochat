import { NextResponse } from 'next/server';
import { getCurrentAccount, requireRole, toErrorResponse } from '@/lib/auth/account';
import {
  getTenantIntegrationCredentials,
  saveTenantIntegration,
  type IntegrationProviderType,
} from '@/lib/integrations/tenant-integrations';

export interface CampaignReplyAgent {
  id: string;
  name: string;
  role: string;
  tone: string;
  prompt: string;
  handoffRule: string;
  bookingUrl?: string;
  createdAt: string;
}

const PROVIDER_KEY = 'campaign_agents' as IntegrationProviderType;

export async function GET() {
  try {
    const ctx = await getCurrentAccount();

    const [saved, sdrRes] = await Promise.all([
      getTenantIntegrationCredentials(ctx.accountId, PROVIDER_KEY).catch(() => null),
      ctx.supabase
        .from('sdr_configurations')
        .select('agent_name, company_pitch, handoff_rules, is_active')
        .eq('account_id', ctx.accountId)
        .maybeSingle(),
    ]);

    const customAgents = Array.isArray(saved?.config?.agents)
      ? (saved!.config!.agents as CampaignReplyAgent[])
      : [];

    const agents: CampaignReplyAgent[] = [...customAgents];

    if (sdrRes.data) {
      const sdr = sdrRes.data as {
        agent_name?: string;
        company_pitch?: string;
        handoff_rules?: { booking_url?: string; min_bant_score?: number };
      };
      agents.unshift({
        id: 'default-sdr',
        name: sdr.agent_name || 'Agente SDR Padrão',
        role: 'Qualificação BANT & Agendamento',
        tone: 'Consultivo',
        prompt:
          sdr.company_pitch ||
          'Atenda o lead que respondeu à campanha com cordialidade, entenda a necessidade e agende uma conversa.',
        handoffRule: `Transferir para humano com BANT >= ${sdr.handoff_rules?.min_bant_score ?? 70}`,
        bookingUrl: sdr.handoff_rules?.booking_url || '',
        createdAt: new Date().toISOString(),
      });
    }

    return NextResponse.json({ agents });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireRole('agent');
    const body = (await request.json().catch(() => null)) as Partial<CampaignReplyAgent> | null;

    if (!body || !body.name?.trim() || !body.prompt?.trim()) {
      return NextResponse.json(
        { error: 'Nome e instruções (prompt) do agente são obrigatórios.' },
        { status: 400 }
      );
    }

    const existing = await getTenantIntegrationCredentials(ctx.accountId, PROVIDER_KEY).catch(() => null);
    const currentAgents = Array.isArray(existing?.config?.agents)
      ? (existing!.config!.agents as CampaignReplyAgent[])
      : [];

    const newAgent: CampaignReplyAgent = {
      id: `agent-${Date.now()}`,
      name: body.name.trim(),
      role: (body.role || 'Atendimento de Respostas da Campanha').trim(),
      tone: (body.tone || 'Profissional e acolhedor').trim(),
      prompt: body.prompt.trim(),
      handoffRule: (body.handoffRule || 'Transferir para vendedor quando demonstrar interesse ou pedir proposta').trim(),
      bookingUrl: body.bookingUrl?.trim() || undefined,
      createdAt: new Date().toISOString(),
    };

    const updatedAgents = [newAgent, ...currentAgents].slice(0, 30);

    await saveTenantIntegration({
      accountId: ctx.accountId,
      providerType: PROVIDER_KEY,
      providerName: 'Agentes de Resposta de Campanhas',
      credentials: {},
      config: { agents: updatedAgents },
    });

    return NextResponse.json({ success: true, agent: newAgent });
  } catch (err) {
    return toErrorResponse(err);
  }
}
