import { createHmac } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const selectMock = vi.fn();
const maybeSingleMock = vi.fn();
const eqMock = vi.fn(() => ({ maybeSingle: maybeSingleMock }));

vi.mock('@supabase/supabase-js', () => ({
  createClient: vi.fn(() => ({
    from: vi.fn(() => ({ select: selectMock })),
  })),
}));

vi.mock('@/lib/engine/webhook-receiver', () => ({
  verifyEngineSignature: vi.fn((body: string, signature: string | null, secret: string) => {
    if (!signature) return false;
    const expected = createHmac('sha256', secret).update(body).digest('hex');
    return signature === expected || signature === `sha256=${expected}`;
  }),
  processEngineWebhookEvent: vi.fn().mockResolvedValue({ success: true, actionTaken: 'acknowledged' }),
}));

import { POST } from './route';
import { processEngineWebhookEvent } from '@/lib/engine/webhook-receiver';

const ACCOUNT_ID = '11111111-1111-4111-8111-111111111111';
const SECRET = 'engine-webhook-secret';

function request(body: Record<string, unknown>, signature?: string | null) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json', 'x-account-id': ACCOUNT_ID };
  if (signature) headers['x-engine-signature'] = signature;
  return new Request('http://localhost/api/engine/webhook', {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
}

describe('Engine webhook route authentication', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-role-key';
    selectMock.mockReturnValue({ eq: eqMock });
    eqMock.mockReturnValue({ maybeSingle: maybeSingleMock });
    maybeSingleMock.mockResolvedValue({ data: { webhook_secret: SECRET } });
  });

  it('rejects unsigned webhooks', async () => {
    const res = await POST(request({ event: 'flow.completed' }));
    expect(res.status).toBe(401);
    expect(processEngineWebhookEvent).not.toHaveBeenCalled();
  });

  it('rejects invalid signatures', async () => {
    const res = await POST(request({ event: 'flow.completed' }, 'sha256=deadbeef'));
    expect(res.status).toBe(401);
    expect(processEngineWebhookEvent).not.toHaveBeenCalled();
  });

  it('fails closed when the account has no webhook secret', async () => {
    maybeSingleMock.mockResolvedValue({ data: null });
    const body = JSON.stringify({ event: 'flow.completed' });
    const signature = createHmac('sha256', SECRET).update(body).digest('hex');
    const res = await POST(request({ event: 'flow.completed' }, signature));
    expect(res.status).toBe(503);
    expect(processEngineWebhookEvent).not.toHaveBeenCalled();
  });

  it('accepts a correctly signed webhook', async () => {
    const payload = { event: 'flow.completed', flow_id: 'flow-1' };
    const signature = createHmac('sha256', SECRET).update(JSON.stringify(payload)).digest('hex');
    const res = await POST(request(payload, signature));
    expect(res.status).toBe(200);
    expect(processEngineWebhookEvent).toHaveBeenCalledTimes(1);
  });
});
