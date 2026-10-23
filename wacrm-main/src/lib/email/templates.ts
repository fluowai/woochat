// ============================================================
// Email templates — HTML + text versions for every transactional
// message the app sends through Resend.
//
// All templates are functions that take a small payload and return
// `{ subject, html, text }` ready for `resend.emails.send()`.
// ============================================================

export interface EmailTemplate {
  subject: string;
  html: string;
  text: string;
}

export interface SignupConfirmationParams {
  fullName: string;
  confirmUrl: string;
  brandName: string;
}

export interface PasswordResetParams {
  fullName: string;
  resetUrl: string;
  brandName: string;
}

export interface InviteMemberParams {
  inviterName: string;
  accountName: string;
  role: string;
  inviteUrl: string;
  brandName: string;
  expiresInDays: number;
}

/** Wrap body content in a simple, responsive HTML shell. */
function shell(brandName: string, body: string): string {
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${brandName}</title>
  <style>
    body { margin: 0; padding: 0; background-color: #0b0f17; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; }
    .container { max-width: 640px; margin: 0 auto; padding: 32px 16px; }
    .card { background-color: #111827; border: 1px solid #1f2937; border-radius: 12px; padding: 32px; }
    .brand { color: #6366f1; font-size: 14px; font-weight: 600; letter-spacing: 0.5px; text-transform: uppercase; }
    h1 { color: #f9fafb; font-size: 24px; font-weight: 700; margin: 16px 0 8px; }
    p { color: #9ca3af; font-size: 16px; line-height: 1.6; margin: 8px 0; }
    .button { display: inline-block; background-color: #6366f1; color: #ffffff !important; text-decoration: none; padding: 12px 24px; border-radius: 8px; font-weight: 600; font-size: 14px; margin: 24px 0; }
    .footer { color: #4b5563; font-size: 12px; margin-top: 32px; text-align: center; }
    a { color: #818cf8; }
  </style>
</head>
<body>
  <div class="container">
    <div class="card">
      <div class="brand">${brandName}</div>
      ${body}
    </div>
    <div class="footer">
      ${brandName} &mdash; Automatizado. Por favor, não responda a este e-mail.
    </div>
  </div>
</body>
</html>`;
}

/** Account creation confirmation email. */
export function signupConfirmationTemplate(
  params: SignupConfirmationParams,
): EmailTemplate {
  const { fullName, confirmUrl, brandName } = params;
  const subject = `Bem-vindo(a) ao ${brandName} — confirme seu e-mail`;

  const body = `
    <h1>Olá, ${fullName}!</h1>
    <p>Obrigado por se registrar no <strong>${brandName}</strong>. Para ativar sua conta, clique no link abaixo para confirmar seu e-mail:</p>
    <p style="text-align: center;">
      <a href="${confirmUrl}" class="button">Confirmar e-mail</a>
    </p>
    <p>Se o botão não aparecer, copie e cole o link abaixo no seu navegador:</p>
    <p style="word-break: break-all; font-size: 12px;">${confirmUrl}</p>
    <p>Este link expira em 24 horas.</p>
  `;

  const text = `Olá, ${fullName}!

Obrigado por se registrar no ${brandName}. Para ativar sua conta, confirme seu e-mail acessando o link abaixo:

${confirmUrl}

Este link expira em 24 horas.`;

  return { subject, html: shell(brandName, body), text };
}

/** Password reset email. */
export function passwordResetTemplate(
  params: PasswordResetParams,
): EmailTemplate {
  const { fullName, resetUrl, brandName } = params;
  const subject = `Recuperação de senha — ${brandName}`;

  const body = `
    <h1>Olá, ${fullName}!</h1>
    <p>Recebemos um pedido para redefinir a senha da sua conta no <strong>${brandName}</strong>. Clique no link abaixo para criar uma nova senha:</p>
    <p style="text-align: center;">
      <a href="${resetUrl}" class="button">Redefinir senha</a>
    </p>
    <p>Se o botão não aparecer, copie e cole o link abaixo no seu navegador:</p>
    <p style="word-break: break-all; font-size: 12px;">${resetUrl}</p>
    <p>Este link expira em 1 hora. Se você não fez esse pedido, pode ignorar este e-mail com segurança.</p>
  `;

  const text = `Olá, ${fullName}!

Recebemos um pedido para redefinir a senha da sua conta no ${brandName}. Acesse o link abaixo para criar uma nova senha:

${resetUrl}

Este link expira em 1 hora. Se você não fez esse pedido, pode ignorar este e-mail com segurança.`;

  return { subject, html: shell(brandName, body), text };
}

/** Team invitation email. */
export function inviteMemberTemplate(
  params: InviteMemberParams,
): EmailTemplate {
  const { inviterName, accountName, role, inviteUrl, brandName, expiresInDays } = params;
  const subject = `${inviterName} convidou você para o ${accountName} — ${brandName}`;

  const body = `
    <h1>Convite para ${accountName}</h1>
    <p><strong>${inviterName}</strong> convidou você para se juntar à conta <strong>${accountName}</strong> no <strong>${brandName}</strong> com a função de <strong>${role}</strong>.</p>
    <p style="text-align: center;">
      <a href="${inviteUrl}" class="button">Aceitar convite</a>
    </p>
    <p>Se o botão não aparecer, copie e cole o link abaixo no seu navegador:</p>
    <p style="word-break: break-all; font-size: 12px;">${inviteUrl}</p>
    <p>Este convite expira em ${expiresInDays} dia(s). Se você não tem interesse, pode ignorar este e-mail.</p>
  `;

  const text = `${inviterName} convidou você para se juntar à conta ${accountName} no ${brandName} com a função de ${role}.

Acesse o link abaixo para aceitar o convite:

${inviteUrl}

Este convite expira em ${expiresInDays} dia(s).`;

  return { subject, html: shell(brandName, body), text };
}