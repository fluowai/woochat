import { describe, it, expect, vi, beforeEach } from 'vitest'
import { executeAgentTool, AGENT_TOOLS } from './tools'

const mockState = vi.hoisted(() => ({
  meetings: [] as any[],
  qualifications: [] as any[],
  conversations: [] as any[],
  deals: [] as any[],
  stages: [
    { id: 'stg-1', name: 'Primeiro Contato' },
    { id: 'stg-2', name: 'Qualificado' },
    { id: 'stg-3', name: 'Reunião Agendada' },
  ],
}))

vi.mock('./admin-client', () => ({
  supabaseAdmin: () => ({
    from: (table: string) => {
      if (table === 'meetings') {
        return {
          insert: (row: any) => {
            const inserted = { id: `meet-${Date.now()}`, ...row }
            mockState.meetings.push(inserted)
            return {
              select: () => ({
                single: () => Promise.resolve({ data: inserted, error: null }),
              }),
            }
          },
        }
      }
      if (table === 'sdr_qualifications') {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: () => Promise.resolve({ data: mockState.qualifications[0] || null, error: null }),
            }),
          }),
          insert: (row: any) => {
            const ins = { id: 'qual-1', ...row }
            mockState.qualifications.push(ins)
            return Promise.resolve({ data: ins, error: null })
          },
          update: (row: any) => {
            if (mockState.qualifications[0]) {
              Object.assign(mockState.qualifications[0], row)
            }
            return { eq: () => Promise.resolve({ error: null }) }
          },
        }
      }
      if (table === 'deals') {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: () => Promise.resolve({ data: mockState.deals[0] || null, error: null }),
            }),
            order: () => ({
              limit: () => ({
                maybeSingle: () => Promise.resolve({ data: mockState.deals[0] || null, error: null }),
              }),
            }),
          }),
          update: (payload: any) => {
            if (mockState.deals[0]) {
              Object.assign(mockState.deals[0], payload)
            }
            return { eq: () => Promise.resolve({ error: null }) }
          },
        }
      }
      if (table === 'pipeline_stages') {
        return {
          select: () => ({
            eq: () => Promise.resolve({ data: mockState.stages, error: null }),
          }),
        }
      }
      if (table === 'conversations') {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: () => Promise.resolve({ data: mockState.conversations[0] || null, error: null }),
            }),
          }),
          update: (payload: any) => {
            if (mockState.conversations[0]) {
              Object.assign(mockState.conversations[0], payload)
            }
            return { eq: () => Promise.resolve({ error: null }) }
          },
        }
      }
      return {
        select: () => ({ eq: () => Promise.resolve({ data: [], error: null }) }),
      }
    },
  }),
}))

vi.mock('./config', () => ({
  loadAiConfig: vi.fn(async () => ({
    provider: 'openai',
    model: 'gpt-4o-mini',
    apiKey: 'sk-test',
    handoffAgentId: 'agent-123',
  })),
}))

vi.mock('./knowledge', () => ({
  retrieveKnowledge: vi.fn(async () => ['Exemplo de resposta da base']),
}))

describe('executeAgentTool — Autonomous AI Agent Tools', () => {
  beforeEach(() => {
    mockState.meetings = []
    mockState.qualifications = []
    mockState.conversations = [{ id: 'conv-10', assigned_agent_id: null, ai_autoreply_disabled: false }]
    mockState.deals = [{ id: 'deal-10', pipeline_id: 'pipe-1', stage_id: 'stg-1' }]
  })

  it('declares valid agent tools definition array', () => {
    expect(AGENT_TOOLS.length).toBeGreaterThanOrEqual(4)
    const names = AGENT_TOOLS.map((t) => t.function.name)
    expect(names).toContain('schedule_meeting')
    expect(names).toContain('qualify_lead')
    expect(names).toContain('update_crm_stage')
    expect(names).toContain('transfer_to_human')
  })

  it('schedules a meeting in CRM calendar', async () => {
    const result = await executeAgentTool(
      'schedule_meeting',
      {
        title: 'Reunião com Roberto',
        scheduled_start: '2026-11-20T15:00:00Z',
        duration_minutes: 45,
        notes: 'Cliente quer fechar plano anual',
      },
      {
        accountId: 'acct-1',
        conversationId: 'conv-10',
        contactId: 'contact-5',
      },
    )

    expect(result.success).toBe(true)
    expect(mockState.meetings).toHaveLength(1)
    expect(mockState.meetings[0].title).toBe('Reunião com Roberto')
    expect(mockState.meetings[0].contact_id).toBe('contact-5')
    expect(mockState.meetings[0].deal_id).toBe('deal-10')
  })

  it('qualifies a lead with BANT scoring and stage suggestion', async () => {
    const result = await executeAgentTool(
      'qualify_lead',
      {
        budget_status: 'approved',
        authority_status: 'decision_maker',
        need_summary: 'Necessidade de automatizar vendas pelo WhatsApp',
        timeline_status: 'immediate',
      },
      {
        accountId: 'acct-1',
        conversationId: 'conv-10',
        contactId: 'contact-5',
      },
    )

    expect(result.success).toBe(true)
    expect((result.data as any).bant_score).toBe(100)
    expect((result.data as any).stage).toBe('scheduling')
    expect(mockState.qualifications).toHaveLength(1)
  })

  it('updates CRM deal stage in pipeline', async () => {
    const result = await executeAgentTool(
      'update_crm_stage',
      {
        stage_name: 'Reunião Agendada',
        notes: 'Cliente topou conversar na quinta-feira',
      },
      {
        accountId: 'acct-1',
        conversationId: 'conv-10',
      },
    )

    expect(result.success).toBe(true)
    expect((result.data as any).new_stage).toBe('Reunião Agendada')
    expect(mockState.deals[0].stage_id).toBe('stg-3')
  })

  it('transfers conversation to human and disables AI for the thread', async () => {
    const result = await executeAgentTool(
      'transfer_to_human',
      {
        reason: 'Cliente pediu atendimento com gerente comercial',
      },
      {
        accountId: 'acct-1',
        conversationId: 'conv-10',
      },
    )

    expect(result.success).toBe(true)
    expect(mockState.conversations[0].ai_autoreply_disabled).toBe(true)
    expect(mockState.conversations[0].assigned_agent_id).toBe('agent-123')
    expect(mockState.conversations[0].ai_handoff_summary).toContain(
      'Cliente pediu atendimento com gerente comercial',
    )
  })

  it('searches knowledge base', async () => {
    const result = await executeAgentTool(
      'search_knowledge_base',
      { query: 'qual o preço?' },
      { accountId: 'acct-1' },
    )

    expect(result.success).toBe(true)
    expect((result.data as any).snippets).toContain('Exemplo de resposta da base')
  })
})
