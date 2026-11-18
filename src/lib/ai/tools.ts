import { supabaseAdmin } from './admin-client'
import { computeBantScore, type BantAssessment } from './sdr-agent'
import { retrieveKnowledge } from './knowledge'
import { loadAiConfig } from './config'

export interface ToolContext {
  accountId: string
  conversationId?: string
  contactId?: string
  userId?: string
}

export interface AgentToolDefinition {
  type: 'function'
  function: {
    name: string
    description: string
    parameters: {
      type: 'object'
      properties: Record<string, unknown>
      required?: string[]
    }
  }
}

export const AGENT_TOOLS: AgentToolDefinition[] = [
  {
    type: 'function',
    function: {
      name: 'schedule_meeting',
      description:
        'Agenda uma reunião comercial ou atendimento com o cliente no calendário do CRM.',
      parameters: {
        type: 'object',
        properties: {
          title: {
            type: 'string',
            description: "Título da reunião (ex: 'Reunião de Apresentação com Carlos')",
          },
          scheduled_start: {
            type: 'string',
            description:
              "Data e hora de início no formato ISO 8601 (ex: '2026-11-19T14:30:00Z')",
          },
          duration_minutes: {
            type: 'number',
            description: 'Duração estimada da reunião em minutos (padrão 30)',
          },
          meeting_url: {
            type: 'string',
            description: 'Link da reunião (Google Meet, Cal.com ou link da empresa)',
          },
          notes: {
            type: 'string',
            description: 'Anotações sobre a necessidade e interesses do cliente',
          },
        },
        required: ['title', 'scheduled_start'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'qualify_lead',
      description:
        'Registra ou atualiza a qualificação comercial BANT (Orçamento, Decisor, Dor/Necessidade e Prazo) no CRM.',
      parameters: {
        type: 'object',
        properties: {
          budget_status: {
            type: 'string',
            enum: ['unknown', 'identified', 'approved', 'insufficient'],
            description: 'Situação de orçamento do cliente',
          },
          authority_status: {
            type: 'string',
            enum: ['unknown', 'decision_maker', 'influencer', 'gatekeeper'],
            description: 'Poder de decisão do contato',
          },
          need_summary: {
            type: 'string',
            description: 'Resumo da necessidade, problema ou objetivo do cliente',
          },
          timeline_status: {
            type: 'string',
            enum: ['unknown', 'immediate', 'quarter', 'long_term'],
            description: 'Urgência ou prazo para contratação/compra',
          },
        },
        required: ['need_summary'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'update_crm_stage',
      description:
        'Atualiza o estágio do negócio (deal) no funil comercial do CRM (ex: Qualificado, Reunião Agendada, Negociação).',
      parameters: {
        type: 'object',
        properties: {
          stage_name: {
            type: 'string',
            description: 'Nome do estágio alvo no funil',
          },
          notes: {
            type: 'string',
            description: 'Observação ou motivo da mudança de fase',
          },
        },
        required: ['stage_name'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'transfer_to_human',
      description:
        'Transfere o atendimento para um atendente humano imediatamente (desativando a IA nesta conversa).',
      parameters: {
        type: 'object',
        properties: {
          reason: {
            type: 'string',
            description: 'Motivo da transferência para o operador humano',
          },
        },
        required: ['reason'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'search_knowledge_base',
      description:
        'Consulta a base de conhecimento oficial e documentos da empresa para obter respostas precisas sobre produtos, serviços, preços ou regras.',
      parameters: {
        type: 'object',
        properties: {
          query: {
            type: 'string',
            description: 'Termo de busca ou dúvida específica',
          },
        },
        required: ['query'],
      },
    },
  },
]

export interface ToolExecutionResult {
  tool: string
  success: boolean
  data?: unknown
  error?: string
}

export async function executeAgentTool(
  toolName: string,
  args: Record<string, unknown>,
  ctx: ToolContext,
): Promise<ToolExecutionResult> {
  const db = supabaseAdmin()

  try {
    switch (toolName) {
      case 'schedule_meeting': {
        const title = String(args.title || 'Reunião Comercial')
        const startRaw = String(args.scheduled_start || '')
        let startDate = new Date(startRaw)
        if (Number.isNaN(startDate.getTime())) {
          startDate = new Date(Date.now() + 24 * 3600 * 1000)
        }
        const duration = Number(args.duration_minutes) || 30
        const endDate = new Date(startDate.getTime() + duration * 60 * 1000)

        let dealId: string | null = null
        if (ctx.conversationId) {
          const { data: convDeal } = await db
            .from('deals')
            .select('id')
            .eq('conversation_id', ctx.conversationId)
            .maybeSingle()
          dealId = convDeal?.id || null
        }

        const { data: meeting, error } = await db
          .from('meetings')
          .insert({
            account_id: ctx.accountId,
            conversation_id: ctx.conversationId || null,
            contact_id: ctx.contactId || null,
            deal_id: dealId,
            title,
            scheduled_start: startDate.toISOString(),
            scheduled_end: endDate.toISOString(),
            meeting_url: (args.meeting_url as string) || null,
            notes: (args.notes as string) || 'Agendado automaticamente pelo Agente de IA.',
            provider: 'internal',
            status: 'scheduled',
          })
          .select('id, title, scheduled_start, scheduled_end')
          .single()

        if (error) {
          return { tool: toolName, success: false, error: error.message }
        }

        return {
          tool: toolName,
          success: true,
          data: {
            meeting_id: meeting.id,
            title: meeting.title,
            scheduled_start: meeting.scheduled_start,
            message: 'Reunião agendada com sucesso no calendário do CRM.',
          },
        }
      }

      case 'qualify_lead': {
        const budget = (args.budget_status as BantAssessment['budget_status']) || 'unknown'
        const authority = (args.authority_status as BantAssessment['authority_status']) || 'unknown'
        const timeline = (args.timeline_status as BantAssessment['timeline_status']) || 'unknown'
        const needSummary = String(args.need_summary || '').trim() || 'Necessidade identificada'

        const score = computeBantScore({
          budget,
          authority,
          hasNeed: needSummary.length > 5,
          timeline,
        })

        const stage = score >= 70 ? 'scheduling' : 'qualifying'

        if (ctx.conversationId) {
          const { data: existing } = await db
            .from('sdr_qualifications')
            .select('id')
            .eq('conversation_id', ctx.conversationId)
            .maybeSingle()

          const payload = {
            account_id: ctx.accountId,
            conversation_id: ctx.conversationId,
            contact_id: ctx.contactId || null,
            budget_status: budget,
            authority_status: authority,
            need_summary: needSummary,
            timeline_status: timeline,
            bant_score: score,
            stage,
          }

          if (existing) {
            await db.from('sdr_qualifications').update(payload).eq('id', existing.id)
          } else {
            await db.from('sdr_qualifications').insert(payload)
          }
        }

        return {
          tool: toolName,
          success: true,
          data: {
            bant_score: score,
            stage,
            message: `Lead qualificado com BANT score de ${score}/100.`,
          },
        }
      }

      case 'update_crm_stage': {
        const stageName = String(args.stage_name || '').toLowerCase().trim()
        if (!stageName) {
          return { tool: toolName, success: false, error: 'stage_name é obrigatório' }
        }

        let deal: { id: string; pipeline_id: string } | null = null
        if (ctx.conversationId) {
          const { data: d } = await db
            .from('deals')
            .select('id, pipeline_id')
            .eq('conversation_id', ctx.conversationId)
            .maybeSingle()
          deal = d
        }
        if (!deal && ctx.contactId) {
          const { data: d } = await db
            .from('deals')
            .select('id, pipeline_id')
            .eq('contact_id', ctx.contactId)
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle()
          deal = d
        }

        if (deal?.pipeline_id) {
          const { data: stages } = await db
            .from('pipeline_stages')
            .select('id, name')
            .eq('pipeline_id', deal.pipeline_id)

          const matched = stages?.find((s: { id: string; name: string }) =>
            s.name.toLowerCase().includes(stageName) || stageName.includes(s.name.toLowerCase())
          )

          if (matched) {
            await db
              .from('deals')
              .update({
                stage_id: matched.id,
                notes: args.notes ? String(args.notes) : undefined,
                updated_at: new Date().toISOString(),
              })
              .eq('id', deal.id)

            return {
              tool: toolName,
              success: true,
              data: { deal_id: deal.id, new_stage: matched.name },
            }
          }
        }

        return {
          tool: toolName,
          success: false,
          error: 'Nenhum negócio ou estágio compatível encontrado no funil.',
        }
      }

      case 'transfer_to_human': {
        const reason = String(args.reason || 'Atendimento transferido pelo agente de IA.')

        if (ctx.conversationId) {
          const config = await loadAiConfig(db, ctx.accountId).catch(() => null)
          const update: Record<string, unknown> = {
            ai_autoreply_disabled: true,
            ai_handoff_summary: `[Agente Autônomo] ${reason}`,
          }
          if (config?.handoffAgentId) {
            update.assigned_agent_id = config.handoffAgentId
          }
          await db.from('conversations').update(update).eq('id', ctx.conversationId)
        }

        return {
          tool: toolName,
          success: true,
          data: {
            handed_off: true,
            message: 'Conversa transferida com sucesso para atendimento humano.',
          },
        }
      }

      case 'search_knowledge_base': {
        const query = String(args.query || '').trim()
        if (!query) return { tool: toolName, success: false, error: 'query é obrigatória' }

        const config = await loadAiConfig(db, ctx.accountId, { requireActive: false }).catch(() => null)
        if (!config) return { tool: toolName, success: false, error: 'Configuração de IA não encontrada' }

        const snippets = await retrieveKnowledge(db, ctx.accountId, config, query)
        return {
          tool: toolName,
          success: true,
          data: { snippets },
        }
      }

      default:
        return { tool: toolName, success: false, error: `Ferramenta desconhecida: ${toolName}` }
    }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err)
    return { tool: toolName, success: false, error: msg }
  }
}

/**
 * Text description of available tools for LLMs that don't support native tool calling
 */
export function formatToolsDescription(): string {
  return [
    'FERRAMENTAS AUTÔNOMAS DISPONÍVEIS:',
    'Você pode executar ações no CRM incluindo no final da sua resposta uma tag de ação com JSON:',
    '- Para agendar reunião: [[ACTION:schedule_meeting {"title": "Reunião com Nome", "scheduled_start": "YYYY-MM-DDTHH:MM:SSZ"}]]',
    '- Para qualificar BANT: [[ACTION:qualify_lead {"need_summary": "...", "budget_status": "identified|approved|unknown", "authority_status": "decision_maker|unknown"}]]',
    '- Para mudar estágio do CRM: [[ACTION:update_crm_stage {"stage_name": "Qualificado|Reunião Agendada"}]]',
    '- Para transferir a humano: [[ACTION:transfer_to_human {"reason": "motivo da transferência"}]]',
    'Apenas use essas ações quando o contexto da conversa justificar claramente.',
  ].join('\n')
}
