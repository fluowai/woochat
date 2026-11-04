import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';

const h = vi.hoisted(() => ({
  listDispatchTargets: vi.fn(),
  loadConnection: vi.fn(),
  logExecution: vi.fn(),
  callWebhook: vi.fn(),
  checkN8nUrl: vi.fn(),
}));

vi.mock('./store', () => ({
  listDispatchTargets: h.listDispatchTargets,
  loadConnection: h.loadConnection,
  logExecution: h.logExecution,
}));

vi.mock('./client', async () => {
  const actual = await vi.importActual<typeof import('./client')>('./client');
  return { ...actual, callWebhook: h.callWebhook };
});

vi.mock('./host-guard', () => ({
  checkN8nUrl: h.checkN8nUrl,
}));

import { buildEventPayload, dispatchN8nEvent } from './dispatch';
import { N8nError } from './client';

const CONNECTION = {
  id: 'conn-1',
  accountId: 'acc-1',
  baseUrl: 'https://n8n.example.com',
  webhookBaseUrl: null,
  apiKey: 'n8n_api_secret',
  isActive: true,
  lastVerifiedAt: null,
  lastError: null,
  createdAt: '2026-01-01T00:00:00.000Z',
};

const TARGET = {
  id: 'sel-1',
  workflowId: 'wf-1',
  name: 'Lead',
  triggerPath: 'lead',
  triggerMethod: 'POST' as const,
  webhookHeaderName: null,
  webhookHeaderValue: null,
  events: ['message.received'],
};

const DB = { from: () => ({ rpc: vi.fn() }) } as never;

beforeEach(() => {
  h.listDispatchTargets.mockReset();
  h.loadConnection.mockReset();
  h.logExecution.mockReset();
  h.callWebhook.mockReset();
  h.checkN8nUrl.mockReset();
  h.checkN8nUrl.mockResolvedValue({ allowed: true });
  h.loadConnection.mockResolvedValue(CONNECTION);
  h.listDispatchTargets.mockResolvedValue([TARGET]);
  h.callWebhook.mockResolvedValue({ status: 200, body: 'ok' });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('buildEventPayload', () => {
  it('matches the outbound webhook payload shape', () => {
    const payload = buildEventPayload('acc-1', 'message.received', { a: 1 });
    expect(payload.event).toBe('message.received');
    expect(payload.account_id).toBe('acc-1');
    expect(payload.data).toEqual({ a: 1 });
    expect(payload.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(new Date(payload.occurred_at).toString()).not.toBe('Invalid Date');
  });
});

describe('dispatchN8nEvent', () => {
  it('does nothing when the account selected no workflow for the event', async () => {
    h.listDispatchTargets.mockResolvedValue([]);

    await dispatchN8nEvent(DB, 'acc-1', 'message.received', {});

    expect(h.callWebhook).not.toHaveBeenCalled();
    expect(h.logExecution).not.toHaveBeenCalled();
  });

  it('does nothing when the account has no n8n connection', async () => {
    h.loadConnection.mockResolvedValue(null);

    await dispatchN8nEvent(DB, 'acc-1', 'message.received', {});

    expect(h.callWebhook).not.toHaveBeenCalled();
  });

  it('does nothing when the connection is deactivated', async () => {
    h.loadConnection.mockResolvedValue({ ...CONNECTION, isActive: false });

    await dispatchN8nEvent(DB, 'acc-1', 'message.received', {});

    expect(h.callWebhook).not.toHaveBeenCalled();
  });

  it('refuses to dispatch to a host the operator blocks', async () => {
    h.checkN8nUrl.mockResolvedValue({ allowed: false, reason: 'blocked_host' });

    await dispatchN8nEvent(DB, 'acc-1', 'message.received', {});

    expect(h.callWebhook).not.toHaveBeenCalled();
  });

  it('checks the webhook host as well as the API host', async () => {
    h.loadConnection.mockResolvedValue({
      ...CONNECTION,
      webhookBaseUrl: 'https://hooks.example.com',
    });

    await dispatchN8nEvent(DB, 'acc-1', 'message.received', {});

    expect(h.checkN8nUrl).toHaveBeenCalledWith('https://n8n.example.com');
    expect(h.checkN8nUrl).toHaveBeenCalledWith('https://hooks.example.com');
  });

  it('refuses to dispatch when only the webhook host is blocked', async () => {
    // The webhook host is where the CRM payload actually lands, so a
    // block on it stops the delivery even when the API host is fine.
    h.loadConnection.mockResolvedValue({
      ...CONNECTION,
      webhookBaseUrl: 'https://hooks.internal.example',
    });
    h.checkN8nUrl.mockImplementation(async (url: string) =>
      url === 'https://hooks.internal.example'
        ? { allowed: false, reason: 'blocked_host' }
        : { allowed: true }
    );

    await dispatchN8nEvent(DB, 'acc-1', 'message.received', {});

    expect(h.callWebhook).not.toHaveBeenCalled();
    expect(h.logExecution).not.toHaveBeenCalled();
  });

  it('posts the event payload to the workflow webhook', async () => {
    await dispatchN8nEvent(DB, 'acc-1', 'message.received', { text: 'hi' });

    expect(h.callWebhook).toHaveBeenCalledTimes(1);
    const [credentials, options] = h.callWebhook.mock.calls[0];
    expect(credentials.baseUrl).toBe('https://n8n.example.com');
    expect(credentials.apiKey).toBe('n8n_api_secret');
    expect(options.path).toBe('lead');
    expect(options.method).toBe('POST');
    expect(options.payload.event).toBe('message.received');
    expect(options.payload.account_id).toBe('acc-1');
    expect(options.payload.data).toEqual({ text: 'hi' });
  });

  it('records a successful execution', async () => {
    await dispatchN8nEvent(DB, 'acc-1', 'message.received', {});

    expect(h.logExecution).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        accountId: 'acc-1',
        workflowRef: 'sel-1',
        workflowId: 'wf-1',
        event: 'message.received',
        status: 'success',
        statusCode: 200,
        error: null,
      })
    );
  });

  it('records a failed execution and never throws', async () => {
    h.callWebhook.mockRejectedValue(
      new N8nError('not_found', 'n8n webhook responded with 404', 404)
    );

    await expect(
      dispatchN8nEvent(DB, 'acc-1', 'message.received', {})
    ).resolves.toBeUndefined();

    expect(h.logExecution).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        status: 'failed',
        statusCode: 404,
        error: expect.stringContaining('404'),
      })
    );
  });

  it('forwards the custom webhook header when the workflow has one', async () => {
    h.listDispatchTargets.mockResolvedValue([
      {
        ...TARGET,
        webhookHeaderName: 'X-Webhook-Token',
        webhookHeaderValue: 'abc',
      },
    ]);

    await dispatchN8nEvent(DB, 'acc-1', 'message.received', {});

    const [, options] = h.callWebhook.mock.calls[0];
    expect(options.headers).toEqual({ 'X-Webhook-Token': 'abc' });
  });
});
