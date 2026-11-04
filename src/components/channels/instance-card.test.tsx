import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { InstanceCard, type ConnectedChannel } from './instance-card';

describe('InstanceCard', () => {
  const mockChannel: ConnectedChannel = {
    id: 'chan-1',
    name: 'Linha Vendas Matriz',
    phone_number_id: '+5511988442211',
    provider: 'woohub',
    connection_state: 'connected',
    totalMessages: 1248,
    inboundCount: 782,
    outboundCount: 466,
    conversationsCount: 84,
    lastMessageText: 'Olá, gostaria de saber mais.',
    lastMessageAt: '2026-10-23T18:00:00Z',
  };

  it('renders instance card with metrics and details without throwing', () => {
    const html = renderToStaticMarkup(
      React.createElement(InstanceCard, {
        channel: mockChannel,
        isDefaultProvider: true,
        onViewMessages: vi.fn(),
        onSyncMessages: vi.fn(),
        onDisconnect: vi.fn(),
      })
    );

    expect(html).toContain('Linha Vendas Matriz');
    expect(html).toContain('+5511988442211');
    expect(html).toContain('Conectado &amp; Online');
    expect(html).toContain('Canal Principal');
    expect(html).toContain('1.248');
    expect(html).toContain('782');
    expect(html).toContain('466');
    expect(html).toContain('84');
    expect(html).toContain('Ver Mensagens Importadas');
    expect(html).toContain('Sincronizar');
  });

  it('renders secondary badge when not default provider', () => {
    const html = renderToStaticMarkup(
      React.createElement(InstanceCard, {
        channel: { ...mockChannel, name: 'Linha Suporte' },
        isDefaultProvider: false,
        onViewMessages: vi.fn(),
        onSyncMessages: vi.fn(),
        onDisconnect: vi.fn(),
      })
    );

    expect(html).toContain('Linha Suporte');
    expect(html).toContain('Secundário');
  });
});
