import { describe, it, expect } from 'vitest';
import { appendUnsubscribeFooter } from './smtp-client';

describe('SMTP Commercial Email Client', () => {
  it('appends LGPD compliant opt-out footer with tenant and email parameters', () => {
    const { textWithFooter, htmlWithFooter } = appendUnsubscribeFooter(
      'Olá João, gostaria de agendar uma demonstração?',
      'acc-123',
      'joao@empresa.com.br'
    );

    expect(textWithFooter).toContain('cancele sua inscrição');
    expect(textWithFooter).toContain('accountId=acc-123');
    expect(textWithFooter).toContain('email=joao%40empresa.com.br');

    expect(htmlWithFooter).toContain('clique aqui para descadastrar');
    expect(htmlWithFooter).toContain('Olá João, gostaria de agendar uma demonstração?');
  });
});
