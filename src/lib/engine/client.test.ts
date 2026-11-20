import { describe, expect, it, vi, beforeEach } from 'vitest';
import { WoodeskEngineClient } from './client';

describe('WoodeskEngineClient', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('checks health when engine responds 200 OK', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ version: '1.0.0-unlocked' }),
    } as Response);

    const client = new WoodeskEngineClient({ engineUrl: 'http://localhost:3123' });
    const health = await client.checkHealth();

    expect(health.status).toBe('healthy');
    expect(health.builder).toBe(true);
    expect(health.unlockedFeatures.enterprise).toBe(true);
    expect(health.unlockedFeatures.placesNearMe).toBe(true);
    expect(health.unlockedFeatures.unlimitedWorkspaces).toBe(true);
  });

  it('handles down engine gracefully without throwing', async () => {
    global.fetch = vi.fn().mockRejectedValue(new Error('Connection refused'));

    const client = new WoodeskEngineClient({ engineUrl: 'http://localhost:3123' });
    const health = await client.checkHealth();

    expect(health.status).toBe('down');
    expect(health.builder).toBe(false);
    expect(health.unlockedFeatures.enterprise).toBe(true);
  });

  it('lists flows and maps properties correctly', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        items: [
          { id: 101, name: 'Atendimento Inicial', active: true, enableInInbox: false },
          { id: 102, name: 'Google Meu Negócio Rota', active: true, enableInInbox: true },
        ],
        total: 2,
        hasMore: false,
      }),
    } as Response);

    const client = new WoodeskEngineClient({ engineUrl: 'http://localhost:3123' });
    const result = await client.listFlows();

    expect(result.items.length).toBe(2);
    expect(result.items[0].id).toBe('101');
    expect(result.items[0].name).toBe('Atendimento Inicial');
    expect(result.items[1].name).toBe('Google Meu Negócio Rota');
  });

  it('triggers webhook successfully', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ accepted: true, executionId: 'exec_999' }),
    } as Response);

    const client = new WoodeskEngineClient({ engineUrl: 'http://localhost:3123' });
    const result = await client.triggerWebhook('hw_token_123', {
      contactPhone: '+5511999999999',
      messageText: 'Lojas próximas',
    });

    expect(result.accepted).toBe(true);
    expect(result.executionId).toBe('exec_999');
  });
});
