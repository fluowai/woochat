import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

vi.mock('@/components/ui/dialog', () => ({
  Dialog: ({ children, open }: any) => (open ? React.createElement('div', { 'data-testid': 'dialog' }, children) : null),
  DialogContent: ({ children, className }: any) => React.createElement('div', { className }, children),
  DialogHeader: ({ children }: any) => React.createElement('div', null, children),
  DialogTitle: ({ children }: any) => React.createElement('h2', null, children),
  DialogDescription: ({ children }: any) => React.createElement('p', null, children),
}));

import { InstanceMessagesModal } from './instance-messages-modal';

describe('InstanceMessagesModal', () => {
  const mockChannel = {
    id: 'chan-1',
    name: 'Linha Vendas Matriz',
    phone_number_id: '+5511988442211',
    provider: 'woohub',
    totalMessages: 1248,
    inboundCount: 782,
    outboundCount: 466,
    conversationsCount: 84,
  };

  it('renders modal header and structure when open', () => {
    const html = renderToStaticMarkup(
      React.createElement(InstanceMessagesModal, {
        open: true,
        onOpenChange: vi.fn(),
        channel: mockChannel,
        onSyncSuccess: vi.fn(),
      })
    );

    expect(html).toContain('Linha Vendas Matriz');
    expect(html).toContain('+5511988442211');
    expect(html).toContain('WooHub Baileys Multi-Device');
    expect(html).toContain('Total Importadas');
    expect(html).toContain('Recebidas (Clientes)');
    expect(html).toContain('Enviadas (Equipe/IA)');
    expect(html).toContain('Conversas Ativas');
    expect(html).toContain('Sincronizar');
    expect(html).toContain('Importar Histórico');
  });

  it('renders null when open is false', () => {
    const html = renderToStaticMarkup(
      React.createElement(InstanceMessagesModal, {
        open: false,
        onOpenChange: vi.fn(),
        channel: mockChannel,
      })
    );

    expect(html).toBe('');
  });
});
