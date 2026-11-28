import { describe, expect, it } from 'vitest';
import {
  inviteMemberTemplate,
  passwordResetTemplate,
  signupConfirmationTemplate,
} from './templates';

describe('transactional email templates', () => {
  it('renders branded confirmation email with safe links and text fallback', () => {
    const template = signupConfirmationTemplate({
      fullName: '<Ana>',
      confirmUrl: 'https://example.com/verify?token=abc&next=/dashboard',
      brandName: 'Minha Marca',
      brand: { name: 'Minha Marca', primaryColor: '#123456' },
    });

    expect(template.subject).toContain('Minha Marca');
    expect(template.html).toContain('background:#123456');
    expect(template.html).toContain('&lt;Ana&gt;');
    expect(template.html).toContain('meta name="viewport"');
    expect(template.text).toContain('https://example.com/verify');
  });

  it('does not render unsafe protocols in action links', () => {
    const template = passwordResetTemplate({
      fullName: 'Pessoa',
      resetUrl: 'javascript:alert(1)',
      brandName: 'Wootech',
    });

    expect(template.html).not.toContain('javascript:');
    expect(template.html).toContain('href="#"');
  });

  it('keeps invitation details in both HTML and text versions', () => {
    const template = inviteMemberTemplate({
      inviterName: 'Maria',
      accountName: 'Imobiliária Central',
      role: 'admin',
      inviteUrl: 'https://example.com/join/abc',
      brandName: 'Wootech',
      expiresInDays: 7,
    });

    expect(template.html).toContain('Imobiliária Central');
    expect(template.html).toContain('Aceitar convite');
    expect(template.text).toContain('7 dias');
  });
});
