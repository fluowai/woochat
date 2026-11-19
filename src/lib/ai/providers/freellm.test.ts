import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import {
  generateFreeLlm,
  normalizeFreeLlmBaseUrl,
  resolveFreeLlmEndpoint,
} from './freellm'
import { AiError } from '../types'
import { FREELLM_DEFAULT_BASE_URL } from '../defaults'

vi.mock('../admin-client', () => ({
  supabaseAdmin: () => ({
    from: (table: string) => {
      if (table === 'conversations') {
        return {
          update: () => ({ eq: () => Promise.resolve({ error: null }) }),
        }
      }
      return {
        insert: () => ({
          select: () => ({
            single: () => Promise.resolve({ data: { id: 'mock-id' }, error: null }),
          }),
        }),
        update: () => ({ eq: () => Promise.resolve({ error: null }) }),
        select: () => ({ eq: () => ({ maybeSingle: () => Promise.resolve({ data: null, error: null }) }) }),
      }
    },
  }),
}))

describe('FreeLLM URL Normalization & Resolution', () => {
  it('defaults to https://free.wootech.com.br/v1 when null or empty', () => {
    expect(normalizeFreeLlmBaseUrl(null)).toBe('https://free.wootech.com.br/v1')
    expect(normalizeFreeLlmBaseUrl('')).toBe('https://free.wootech.com.br/v1')
    expect(normalizeFreeLlmBaseUrl('  ')).toBe('https://free.wootech.com.br/v1')
  })

  it('strips trailing slashes from valid base URLs', () => {
    expect(normalizeFreeLlmBaseUrl('https://free.wootech.com.br/v1///')).toBe(
      'https://free.wootech.com.br/v1',
    )
  })

  it('resolves chat/completions endpoint correctly', () => {
    const endpoint = resolveFreeLlmEndpoint(
      'https://free.wootech.com.br/v1',
      'chat_completions',
    )
    expect(endpoint).toBe('https://free.wootech.com.br/v1/chat/completions')
  })

  it('resolves responses endpoint correctly', () => {
    const endpoint = resolveFreeLlmEndpoint(
      'https://free.wootech.com.br/v1',
      'responses',
    )
    expect(endpoint).toBe('https://free.wootech.com.br/v1/responses')
  })

  it('resolves messages (Anthropic compatible) endpoint correctly', () => {
    const endpoint = resolveFreeLlmEndpoint(
      'https://free.wootech.com.br/v1',
      'messages',
    )
    expect(endpoint).toBe('https://free.wootech.com.br/v1/messages')
  })
})

describe('generateFreeLlm — Chat Completions (/v1/chat/completions)', () => {
  const originalFetch = globalThis.fetch

  beforeEach(() => {
    vi.restoreAllMocks()
  })

  afterEach(() => {
    globalThis.fetch = originalFetch
  })

  it('sends correct request and normalizes token usage', async () => {
    let capturedUrl = ''
    let capturedBody: any = null
    let capturedHeaders: any = null

    globalThis.fetch = vi.fn().mockImplementation(async (url, init) => {
      capturedUrl = String(url)
      capturedBody = JSON.parse(init.body as string)
      capturedHeaders = init.headers
      return new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: 'Olá! Como posso ajudar você hoje?',
              },
            },
          ],
          usage: {
            prompt_tokens: 15,
            completion_tokens: 10,
            total_tokens: 25,
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )
    })

    const result = await generateFreeLlm({
      apiKey: 'freellm-test-key-123',
      model: 'auto',
      systemPrompt: 'Você é um assistente.',
      messages: [{ role: 'user', content: 'Oi' }],
      timeoutMs: 5000,
      baseUrl: 'https://free.wootech.com.br/v1',
      endpointType: 'chat_completions',
    })

    expect(capturedUrl).toBe('https://free.wootech.com.br/v1/chat/completions')
    expect(capturedHeaders.Authorization).toBe('Bearer freellm-test-key-123')
    expect(capturedBody.model).toBe('auto')
    expect(capturedBody.messages[0]).toEqual({
      role: 'system',
      content: 'Você é um assistente.',
    })
    expect(capturedBody.messages[1]).toEqual({
      role: 'user',
      content: 'Oi',
    })

    expect(result.text).toBe('Olá! Como posso ajudar você hoje?')
    expect(result.usage).toEqual({
      promptTokens: 15,
      completionTokens: 10,
      totalTokens: 25,
    })
  })

  it('supports platform credits token usage without bearer header', async () => {
    let capturedHeaders: any = null

    globalThis.fetch = vi.fn().mockImplementation(async (_url, init) => {
      capturedHeaders = init.headers
      return new Response(
        JSON.stringify({
          choices: [{ message: { content: 'Resposta com créditos da plataforma.' } }],
          usage: { prompt_tokens: 8, completion_tokens: 6, total_tokens: 14 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )
    })

    const result = await generateFreeLlm({
      apiKey: '__PLATFORM_CREDITS__',
      model: 'auto',
      systemPrompt: 'System',
      messages: [{ role: 'user', content: 'Teste' }],
      timeoutMs: 5000,
      baseUrl: 'https://free.wootech.com.br/v1',
      endpointType: 'chat_completions',
    })

    expect(capturedHeaders.Authorization).toBeUndefined()
    expect(result.text).toBe('Resposta com créditos da plataforma.')
    expect(result.usage?.totalTokens).toBe(14)
  })

  it('executes autonomous tool calls returned by the model', async () => {
    let callCount = 0

    globalThis.fetch = vi.fn().mockImplementation(async () => {
      callCount++
      if (callCount === 1) {
        return new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: null,
                  tool_calls: [
                    {
                      id: 'call_1',
                      type: 'function',
                      function: {
                        name: 'transfer_to_human',
                        arguments: JSON.stringify({ reason: 'Dúvida complexa' }),
                      },
                    },
                  ],
                },
              },
            ],
            usage: { prompt_tokens: 20, completion_tokens: 10, total_tokens: 30 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }

      return new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: 'Transferindo para um especialista humano agora.',
              },
            },
          ],
          usage: { prompt_tokens: 35, completion_tokens: 15, total_tokens: 50 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )
    })

    const result = await generateFreeLlm({
      apiKey: 'key',
      model: 'auto',
      systemPrompt: 'System',
      messages: [{ role: 'user', content: 'Quero falar com um humano' }],
      timeoutMs: 5000,
      toolContext: {
        accountId: 'acc-123',
        conversationId: 'conv-123',
      },
      endpointType: 'chat_completions',
    })

    expect(result.text).toBe('Transferindo para um especialista humano agora.')
    expect(result.actions).toBeDefined()
    expect(result.actions?.length).toBe(1)
    expect(result.actions?.[0].tool).toBe('transfer_to_human')
  })
})

describe('generateFreeLlm — Messages (/v1/messages Anthropic compatible)', () => {
  const originalFetch = globalThis.fetch

  beforeEach(() => {
    vi.restoreAllMocks()
  })

  afterEach(() => {
    globalThis.fetch = originalFetch
  })

  it('sends Anthropic shape and parses content blocks and usage', async () => {
    let capturedUrl = ''
    let capturedBody: any = null

    globalThis.fetch = vi.fn().mockImplementation(async (url, init) => {
      capturedUrl = String(url)
      capturedBody = JSON.parse(init.body as string)
      return new Response(
        JSON.stringify({
          content: [
            { type: 'text', text: 'Resposta compatível com Claude via FreeLLM.' },
          ],
          usage: {
            input_tokens: 12,
            output_tokens: 8,
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )
    })

    const result = await generateFreeLlm({
      apiKey: 'freellm-ant-key',
      model: 'claude-3-5-haiku-20241022',
      systemPrompt: 'Você é um assistente Claude.',
      messages: [{ role: 'user', content: 'Olá' }],
      timeoutMs: 5000,
      baseUrl: 'https://free.wootech.com.br/v1',
      endpointType: 'messages',
    })

    expect(capturedUrl).toBe('https://free.wootech.com.br/v1/messages')
    expect(capturedBody.system).toBe('Você é um assistente Claude.')
    expect(capturedBody.messages[0]).toEqual({ role: 'user', content: 'Olá' })
    expect(result.text).toBe('Resposta compatível com Claude via FreeLLM.')
    expect(result.usage).toEqual({
      promptTokens: 12,
      completionTokens: 8,
      totalTokens: 20,
    })
  })
})

describe('generateFreeLlm — Responses (/v1/responses)', () => {
  const originalFetch = globalThis.fetch

  beforeEach(() => {
    vi.restoreAllMocks()
  })

  afterEach(() => {
    globalThis.fetch = originalFetch
  })

  it('routes to /v1/responses and handles direct response string', async () => {
    let capturedUrl = ''

    globalThis.fetch = vi.fn().mockImplementation(async (url) => {
      capturedUrl = String(url)
      return new Response(
        JSON.stringify({
          response: 'Resposta direta do endpoint /responses.',
          usage: { prompt_tokens: 5, completion_tokens: 7, total_tokens: 12 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )
    })

    const result = await generateFreeLlm({
      apiKey: 'test-key',
      model: 'auto',
      systemPrompt: 'System',
      messages: [{ role: 'user', content: 'Pergunta rápida' }],
      timeoutMs: 5000,
      baseUrl: 'https://free.wootech.com.br/v1',
      endpointType: 'responses',
    })

    expect(capturedUrl).toBe('https://free.wootech.com.br/v1/responses')
    expect(result.text).toBe('Resposta direta do endpoint /responses.')
    expect(result.usage?.totalTokens).toBe(12)
  })

  it('throws typed AiError on 401 unauthorized', async () => {
    globalThis.fetch = vi.fn().mockImplementation(async () => {
      return new Response(JSON.stringify({ error: { message: 'Invalid API key' } }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      })
    })

    await expect(
      generateFreeLlm({
        apiKey: 'bad-key',
        model: 'auto',
        systemPrompt: 'System',
        messages: [{ role: 'user', content: 'Oi' }],
        timeoutMs: 5000,
        baseUrl: 'https://free.wootech.com.br/v1',
      }),
    ).rejects.toMatchObject({
      code: 'invalid_key',
      status: 401,
    })
  })

  it('falls back to alternate model when primary model returns 503 or fails', async () => {
    let callCount = 0
    let requestedModels: string[] = []

    globalThis.fetch = vi.fn().mockImplementation(async (_url, init) => {
      callCount++
      const body = JSON.parse(init.body as string)
      requestedModels.push(body.model)

      if (callCount === 1) {
        return new Response(
          JSON.stringify({
            error: { message: 'Google API error 503: High demand', code: 'upstream_failed' },
          }),
          { status: 503, headers: { 'Content-Type': 'application/json' } },
        )
      }

      return new Response(
        JSON.stringify({
          choices: [{ message: { content: 'Resposta recuperada via modelo de fallback.' } }],
          usage: { prompt_tokens: 10, completion_tokens: 12, total_tokens: 22 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )
    })

    const result = await generateFreeLlm({
      apiKey: 'test-key',
      model: 'auto',
      systemPrompt: 'System',
      messages: [{ role: 'user', content: 'Oi' }],
      timeoutMs: 5000,
      baseUrl: 'https://free.wootech.com.br/v1',
      endpointType: 'chat_completions',
    })

    expect(result.text).toBe('Resposta recuperada via modelo de fallback.')
    expect(callCount).toBeGreaterThanOrEqual(2)
    expect(requestedModels[0]).toBe('auto')
    expect(requestedModels[1]).toBe('gemini-3.1-flash-lite')
  })
})
