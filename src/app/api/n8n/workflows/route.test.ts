import { describe, expect, it, vi, beforeEach } from 'vitest';

// ------------------------------------------------------------
// Route-level coverage for the selection semantics of
// /api/n8n/workflows (POST).
//
// Two defects are guarded here:
//
//   - `isEnabled` used to be read as "anything that is not false",
//     so the string "false" enabled the workflow;
//   - the custom webhook header was always written (NULL included),
//     so editing the event list of a workflow whose n8n Webhook node
//     requires header authentication silently deleted the header.
//
// The header is now tri-state: absent = leave it alone, null = clear
// it, string = set it.
// ------------------------------------------------------------

const h = vi.hoisted(() => ({
  upsert: vi.fn(),
  listSelections: vi.fn(),
  loadConnection: vi.fn(),
  getWorkflow: vi.fn(),
  listAllWorkflows: vi.fn(),
  checkN8nUrl: vi.fn(),
}));

vi.mock('next/server', () => ({
  NextResponse: {
    json: (body: unknown, init?: { status?: number }) => ({
      body,
      status: init?.status ?? 200,
    }),
  },
}));

vi.mock('@/lib/auth/account', () => ({
  requireRole: async () => ({
    accountId: 'acc-1',
    userId: 'user-1',
    role: 'owner',
    supabase: {},
  }),
  toErrorResponse: () => ({ body: { error: 'boom' }, status: 500 }),
}));

vi.mock('@/lib/n8n/store', () => ({
  listSelections: h.listSelections,
  loadConnection: h.loadConnection,
  upsertSelection: h.upsert,
}));

vi.mock('@/lib/n8n/host-guard', () => ({
  checkN8nUrl: h.checkN8nUrl,
}));

// The route reads the connection with the service-role client (the
// encrypted API key is a column-level secret the member-scoped client
// cannot read).
vi.mock('@/lib/flows/admin-client', () => ({
  supabaseAdmin: () => ({}),
}));

vi.mock('@/lib/n8n/client', async () => {
  const actual =
    await vi.importActual<typeof import('@/lib/n8n/client')>(
      '@/lib/n8n/client'
    );
  return {
    ...actual,
    getWorkflow: h.getWorkflow,
    listAllWorkflows: h.listAllWorkflows,
  };
});

import { GET, POST } from './route';

const WORKFLOW = {
  id: 'wf-1',
  name: 'Lead',
  active: true,
  nodes: [
    {
      name: 'Webhook',
      type: 'n8n-nodes-base.webhook',
      parameters: { path: 'lead', httpMethod: 'POST' },
    },
  ],
};

function request(body: unknown): Request {
  return new Request('http://localhost/api/n8n/workflows', {
    method: 'POST',
    body: JSON.stringify(body),
    headers: { 'Content-Type': 'application/json' },
  });
}

beforeEach(() => {
  h.upsert.mockReset();
  h.listSelections.mockReset();
  h.loadConnection.mockReset();
  h.getWorkflow.mockReset();
  h.listAllWorkflows.mockReset();
  h.checkN8nUrl.mockReset();

  h.upsert.mockResolvedValue(undefined);
  h.listSelections.mockResolvedValue([]);
  h.loadConnection.mockResolvedValue({
    id: 'conn-1',
    accountId: 'acc-1',
    baseUrl: 'https://n8n.example.com',
    webhookBaseUrl: null,
    apiKey: 'n8n_api_secret',
    isActive: true,
    lastVerifiedAt: null,
    lastError: null,
    createdAt: '2026-01-01T00:00:00.000Z',
  });
  h.getWorkflow.mockResolvedValue(WORKFLOW);
  h.listAllWorkflows.mockResolvedValue([WORKFLOW]);
  h.checkN8nUrl.mockResolvedValue({ allowed: true });
});

describe('POST /api/n8n/workflows', () => {
  it('rejects an isEnabled that is not a boolean', async () => {
    const res = await POST(
      request({
        workflowId: 'wf-1',
        events: ['message.received'],
        isEnabled: 'false',
      })
    );

    expect(res.status).toBe(400);
    expect(h.upsert).not.toHaveBeenCalled();
  });

  it('leaves the stored header alone when the body does not mention it', async () => {
    const res = await POST(
      request({ workflowId: 'wf-1', events: ['message.received'] })
    );

    expect(res.status).toBe(201);
    expect(h.upsert).toHaveBeenCalledTimes(1);
    const call = h.upsert.mock.calls[0][1];
    expect(call.webhookHeaderName).toBeUndefined();
    expect(call.webhookHeaderValue).toBeUndefined();
  });

  it('stores the header name and value', async () => {
    const res = await POST(
      request({
        workflowId: 'wf-1',
        events: ['message.received'],
        webhookHeaderName: 'X-Webhook-Token',
        webhookHeaderValue: 'secret',
      })
    );

    expect(res.status).toBe(201);
    const call = h.upsert.mock.calls[0][1];
    expect(call.webhookHeaderName).toBe('X-Webhook-Token');
    expect(call.webhookHeaderValue).toBe('secret');
  });

  it('clears the header when the name is null', async () => {
    const res = await POST(
      request({
        workflowId: 'wf-1',
        events: ['message.received'],
        webhookHeaderName: null,
      })
    );

    expect(res.status).toBe(201);
    const call = h.upsert.mock.calls[0][1];
    expect(call.webhookHeaderName).toBeNull();
    expect(call.webhookHeaderValue).toBeNull();
  });

  it('rejects a header name that is not a valid HTTP header name', async () => {
    const res = await POST(
      request({
        workflowId: 'wf-1',
        events: ['message.received'],
        webhookHeaderName: 'X Token: secret',
      })
    );

    expect(res.status).toBe(400);
    expect(h.upsert).not.toHaveBeenCalled();
  });

  it('rejects a header value that would inject another header', async () => {
    const res = await POST(
      request({
        workflowId: 'wf-1',
        events: ['message.received'],
        webhookHeaderName: 'X-Token',
        webhookHeaderValue: 'abc\r\nX-Evil: 1',
      })
    );

    expect(res.status).toBe(400);
    expect(h.upsert).not.toHaveBeenCalled();
  });

  it('rejects a value sent without a name', async () => {
    const res = await POST(
      request({
        workflowId: 'wf-1',
        events: ['message.received'],
        webhookHeaderValue: 'secret',
      })
    );

    expect(res.status).toBe(400);
    expect(h.upsert).not.toHaveBeenCalled();
  });
});

describe('GET /api/n8n/workflows', () => {
  it('returns the header name of a selected workflow', async () => {
    h.listSelections.mockResolvedValue([
      {
        id: 'sel-1',
        workflowId: 'wf-1',
        name: 'Lead',
        isActive: true,
        triggerType: 'webhook',
        triggerPath: 'lead',
        triggerMethod: 'POST',
        events: ['message.received'],
        isEnabled: true,
        lastTriggeredAt: null,
        triggerCount: 0,
        failureCount: 0,
        createdAt: '2026-01-01T00:00:00.000Z',
        webhookHeaderName: 'X-Webhook-Token',
      },
    ]);

    const res = await GET();
    const body = res.body as unknown as {
      workflows: { id: string; webhookHeaderName: string | null }[];
    };

    expect(body.workflows[0].webhookHeaderName).toBe('X-Webhook-Token');
  });
});
