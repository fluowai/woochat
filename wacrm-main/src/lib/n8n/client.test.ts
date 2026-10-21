import { describe, expect, it, vi, afterEach } from 'vitest';

import {
  N8nError,
  apiUrl,
  callWebhook,
  detectTrigger,
  isDispatchableTrigger,
  listAllWorkflows,
  listWorkflows,
  normalizeBaseUrl,
  testConnection,
  webhookUrl,
} from './client';

const CREDENTIALS = {
  baseUrl: 'https://n8n.example.com',
  apiKey: 'n8n_api_secret',
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('normalizeBaseUrl', () => {
  it('adds https:// when the scheme is missing', () => {
    expect(normalizeBaseUrl('n8n.example.com')).toBe('https://n8n.example.com');
  });

  it('strips trailing slashes', () => {
    expect(normalizeBaseUrl('https://n8n.example.com/')).toBe(
      'https://n8n.example.com'
    );
    expect(normalizeBaseUrl('https://n8n.example.com///')).toBe(
      'https://n8n.example.com'
    );
  });

  it('strips a pasted API root', () => {
    expect(normalizeBaseUrl('https://n8n.example.com/api/v1')).toBe(
      'https://n8n.example.com'
    );
    expect(normalizeBaseUrl('https://n8n.example.com/api')).toBe(
      'https://n8n.example.com'
    );
  });

  it('keeps a path prefix (n8n mounted under one)', () => {
    expect(normalizeBaseUrl('https://host.example.com/n8n')).toBe(
      'https://host.example.com/n8n'
    );
    expect(normalizeBaseUrl('https://host.example.com/n8n/api/v1')).toBe(
      'https://host.example.com/n8n'
    );
  });

  it('keeps an explicit port and lowercases the host', () => {
    expect(normalizeBaseUrl('http://N8N.Local:5678/')).toBe(
      'http://n8n.local:5678'
    );
  });

  it('drops query strings and fragments', () => {
    expect(normalizeBaseUrl('https://n8n.example.com/?a=1#x')).toBe(
      'https://n8n.example.com'
    );
  });

  it('rejects anything that is not an http(s) URL', () => {
    expect(normalizeBaseUrl('ftp://n8n.example.com')).toBeNull();
    expect(normalizeBaseUrl('javascript:alert(1)')).toBeNull();
    expect(normalizeBaseUrl('')).toBeNull();
    expect(normalizeBaseUrl('   ')).toBeNull();
    expect(normalizeBaseUrl(null)).toBeNull();
    expect(normalizeBaseUrl(42)).toBeNull();
  });
});

describe('apiUrl / webhookUrl', () => {
  it('builds API URLs under /api/v1', () => {
    expect(apiUrl('https://n8n.example.com', '/workflows')).toBe(
      'https://n8n.example.com/api/v1/workflows'
    );
  });

  it('keeps a path prefix', () => {
    expect(apiUrl('https://host.example.com/n8n', 'workflows')).toBe(
      'https://host.example.com/n8n/api/v1/workflows'
    );
  });

  it('serialises query parameters and skips empty ones', () => {
    const url = apiUrl('https://n8n.example.com', '/workflows', {
      limit: 10,
      cursor: undefined,
      active: false,
    });
    expect(url).toBe(
      'https://n8n.example.com/api/v1/workflows?limit=10&active=false'
    );
  });

  it('builds webhook URLs', () => {
    expect(webhookUrl('https://n8n.example.com', 'lead')).toBe(
      'https://n8n.example.com/webhook/lead'
    );
    expect(webhookUrl('https://n8n.example.com/', '/lead/')).toBe(
      'https://n8n.example.com/webhook/lead'
    );
  });
});

describe('detectTrigger', () => {
  it('detects a webhook node and its path', () => {
    const trigger = detectTrigger([
      {
        name: 'Webhook',
        type: 'n8n-nodes-base.webhook',
        parameters: { path: 'lead' },
      },
    ]);
    expect(trigger.type).toBe('webhook');
    expect(trigger.path).toBe('lead');
    expect(trigger.method).toBe('POST');
  });

  it('honours a GET webhook', () => {
    const trigger = detectTrigger([
      {
        name: 'Webhook',
        type: 'n8n-nodes-base.webhook',
        parameters: { path: 'lead', httpMethod: 'GET' },
      },
    ]);
    expect(trigger.method).toBe('GET');
  });

  it('detects a form trigger as a webhook', () => {
    const trigger = detectTrigger([
      { type: 'n8n-nodes-base.formtrigger', parameters: { path: 'form' } },
    ]);
    expect(trigger.type).toBe('webhook');
    expect(trigger.path).toBe('form');
  });

  it('detects schedule, manual and other triggers', () => {
    expect(
      detectTrigger([{ type: 'n8n-nodes-base.scheduletrigger' }]).type
    ).toBe('schedule');
    expect(detectTrigger([{ type: 'n8n-nodes-base.manualtrigger' }]).type).toBe(
      'manual'
    );
    expect(
      detectTrigger([{ type: 'n8n-nodes-base.executeworkflowtrigger' }]).type
    ).toBe('other');
  });

  it('reports a webhook without a path as not dispatchable', () => {
    const trigger = detectTrigger([
      { type: 'n8n-nodes-base.webhook', parameters: {} },
    ]);
    expect(trigger.type).toBe('webhook');
    expect(trigger.path).toBeNull();
    expect(isDispatchableTrigger(trigger)).toBe(false);
  });

  it('tolerates a missing node list', () => {
    expect(detectTrigger(undefined).type).toBe('other');
    expect(detectTrigger(null).type).toBe('other');
  });
});

describe('listWorkflows', () => {
  it('sends the API key in the X-N8N-API-KEY header', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ data: [], nextCursor: null }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );
    vi.stubGlobal('fetch', fetchMock);

    await listWorkflows(CREDENTIALS);

    const [, init] = fetchMock.mock.calls[0];
    expect((init.headers as Record<string, string>)['X-N8N-API-KEY']).toBe(
      'n8n_api_secret'
    );
    expect(
      (init.headers as Record<string, string>).Authorization
    ).toBeUndefined();
  });

  it('parses the { data, nextCursor } envelope', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            data: [{ id: 'w1', name: 'Lead', active: true }],
            nextCursor: 'abc',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      )
    );

    const result = await listWorkflows(CREDENTIALS);
    expect(result.data).toHaveLength(1);
    expect(result.data[0].name).toBe('Lead');
    expect(result.nextCursor).toBe('abc');
  });

  it('accepts a bare array response', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify([{ id: 'w1', name: 'Lead', active: true }]),
          {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }
        )
      )
    );

    const result = await listWorkflows(CREDENTIALS);
    expect(result.data).toHaveLength(1);
    expect(result.nextCursor).toBeNull();
  });

  it('maps 401 onto an unauthorized error', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ message: 'Unauthorized' }), {
          status: 401,
        })
      )
    );

    await expect(listWorkflows(CREDENTIALS)).rejects.toMatchObject({
      code: 'unauthorized',
      status: 401,
    });
  });

  it('never follows redirects', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(null, { status: 302 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(listWorkflows(CREDENTIALS)).rejects.toBeInstanceOf(N8nError);
    expect(fetchMock.mock.calls[0][1].redirect).toBe('manual');
  });
});

describe('listAllWorkflows', () => {
  it('follows the cursor until it runs out', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: [{ id: 'w1', name: 'A', active: true }],
            nextCursor: 'c1',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: [{ id: 'w2', name: 'B', active: true }],
            nextCursor: null,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      );
    vi.stubGlobal('fetch', fetchMock);

    const all = await listAllWorkflows(CREDENTIALS);
    expect(all.map((w) => w.id)).toEqual(['w1', 'w2']);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(String(fetchMock.mock.calls[1][0])).toContain('cursor=c1');
  });
});

describe('testConnection', () => {
  it('reports how many workflows came back', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            data: [{ id: 'w1', name: 'A', active: true }],
            nextCursor: null,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      )
    );

    await expect(testConnection(CREDENTIALS)).resolves.toEqual({
      workflowCount: 1,
    });
  });
});

describe('callWebhook', () => {
  it('POSTs the payload to the workflow webhook', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response('ok', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const result = await callWebhook(CREDENTIALS, {
      path: 'lead',
      payload: { event: 'message.received' },
    });

    expect(result.status).toBe(200);
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toBe('https://n8n.example.com/webhook/lead');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual({ event: 'message.received' });
  });

  it('sends the payload as a query parameter on a GET webhook', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response('ok', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    await callWebhook(CREDENTIALS, {
      path: 'lead',
      method: 'GET',
      payload: { event: 'message.received' },
    });

    const [url, init] = fetchMock.mock.calls[0];
    expect(init.method).toBe('GET');
    expect(init.body).toBeUndefined();
    expect(String(url)).toContain('payload=');
  });

  it('uses the webhook base URL when the instance overrides it', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response('ok', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    await callWebhook(
      {
        baseUrl: 'https://n8n.example.com',
        apiKey: 'k',
        webhookBaseUrl: 'https://hooks.example.com',
      },
      { path: 'lead', payload: {} }
    );

    expect(String(fetchMock.mock.calls[0][0])).toBe(
      'https://hooks.example.com/webhook/lead'
    );
  });

  it('sends the custom header when one is configured', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response('ok', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    await callWebhook(CREDENTIALS, {
      path: 'lead',
      payload: {},
      headers: { 'X-Webhook-Token': 'abc' },
    });

    const [, init] = fetchMock.mock.calls[0];
    expect((init.headers as Record<string, string>)['X-Webhook-Token']).toBe(
      'abc'
    );
  });

  it('raises an error when the webhook rejects the call', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ message: 'not registered' }), {
          status: 404,
        })
      )
    );

    await expect(
      callWebhook(CREDENTIALS, { path: 'lead', payload: {} })
    ).rejects.toMatchObject({ code: 'not_found' });
  });
});
