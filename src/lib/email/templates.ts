// Transactional email templates used by Resend.

export interface EmailTemplate { subject: string; html: string; text: string }
export interface EmailBrand { name: string; logoUrl?: string | null; primaryColor?: string | null; supportUrl?: string | null }
export interface SignupConfirmationParams { fullName: string; confirmUrl: string; brandName: string; brand?: EmailBrand }
export interface PasswordResetParams { fullName: string; resetUrl: string; brandName: string; brand?: EmailBrand }
export interface InviteMemberParams { inviterName: string; accountName: string; role: string; inviteUrl: string; brandName: string; expiresInDays: number; brand?: EmailBrand }

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character] ?? character);
}

function safeUrl(value: string): string {
  try { const url = new URL(value); return ['http:', 'https:'].includes(url.protocol) ? escapeHtml(url.toString()) : '#'; } catch { return '#'; }
}

function shell(brand: EmailBrand, preheader: string, body: string): string {
  const name = escapeHtml(brand.name);
  const primaryColor = /^#[0-9a-f]{6}$/i.test(brand.primaryColor ?? '') ? brand.primaryColor : '#ff6a00';
  const logo = brand.logoUrl
    ? `<img src="${safeUrl(brand.logoUrl)}" alt="${name}" height="36" style="display:block;max-width:180px;height:36px;width:auto;object-fit:contain;" />`
    : `<span style="color:#ffffff;font-size:18px;font-weight:800;letter-spacing:-.03em;">${name}</span>`;
  const support = brand.supportUrl ? `<a href="${safeUrl(brand.supportUrl)}" style="color:${primaryColor};text-decoration:none;">Fale com o suporte</a>` : 'Este é um e-mail automático; por favor, não responda.';
  return `<!doctype html><html lang="pt-BR"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><title>${name}</title></head><body style="margin:0;background:#f4f6f8;color:#182230;font-family:Arial,Helvetica,sans-serif;"><div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(preheader)}</div><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f6f8;padding:32px 12px;"><tr><td align="center"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:620px;background:#ffffff;border:1px solid #e5e9ef;border-radius:18px;overflow:hidden;box-shadow:0 8px 30px rgba(24,34,48,.07);"><tr><td style="background:#111827;padding:25px 32px;">${logo}</td></tr><tr><td style="padding:38px 40px 34px;">${body}</td></tr><tr><td style="border-top:1px solid #edf0f3;padding:22px 40px;color:#697586;font-size:12px;line-height:1.6;">${support}<br><span style="color:#9aa4b2;">Enviado com segurança por ${name}.</span></td></tr></table><p style="max-width:620px;margin:18px auto 0;color:#8a95a3;font-size:11px;line-height:1.5;">Se você não reconhece esta mensagem, pode ignorá-la com segurança.</p></td></tr></table></body></html>`;
}

function content(title: string, greeting: string, description: string, buttonLabel: string, url: string, note: string, brand: EmailBrand): string {
  const primaryColor = /^#[0-9a-f]{6}$/i.test(brand.primaryColor ?? '') ? brand.primaryColor : '#ff6a00';
  const safeButtonUrl = safeUrl(url);
  return `<h1 style="margin:0 0 12px;color:#182230;font-size:28px;line-height:1.2;letter-spacing:-.03em;">${escapeHtml(title)}</h1><p style="margin:0 0 20px;color:#405064;font-size:16px;line-height:1.65;">${greeting}</p><p style="margin:0;color:#405064;font-size:16px;line-height:1.65;">${description}</p><p style="margin:30px 0;text-align:center;"><a href="${safeButtonUrl}" style="display:inline-block;background:${primaryColor};border-radius:10px;color:#ffffff;text-decoration:none;padding:14px 24px;font-size:15px;font-weight:700;">${escapeHtml(buttonLabel)}</a></p><p style="margin:0 0 8px;color:#697586;font-size:13px;line-height:1.6;">${escapeHtml(note)}</p><p style="margin:0;word-break:break-all;color:#8a95a3;font-size:12px;line-height:1.5;"><a href="${safeButtonUrl}" style="color:${primaryColor};">${escapeHtml(url)}</a></p>`;
}

export function signupConfirmationTemplate(params: SignupConfirmationParams): EmailTemplate {
  const brand = params.brand ?? { name: params.brandName }; const name = params.fullName.trim() || 'Olá';
  return { subject: `Confirme seu e-mail para começar — ${params.brandName}`, text: `Olá, ${name}!\n\nSua conta em ${params.brandName} está quase pronta. Confirme seu e-mail pelo link abaixo:\n\n${params.confirmUrl}\n\nO link expira em 24 horas.`, html: shell(brand, 'Sua conta está quase pronta: confirme seu endereço de e-mail.', content('Confirme seu e-mail', `Olá, ${escapeHtml(name)}!`, `Sua conta em <strong>${escapeHtml(params.brandName)}</strong> está quase pronta. Confirme seu endereço para liberar o acesso ao sistema.`, 'Confirmar meu e-mail', params.confirmUrl, 'Este link expira em 24 horas.', brand)) };
}

export function passwordResetTemplate(params: PasswordResetParams): EmailTemplate {
  const brand = params.brand ?? { name: params.brandName }; const name = params.fullName.trim() || 'Olá';
  return { subject: `Redefina sua senha com segurança — ${params.brandName}`, text: `Olá, ${name}!\n\nRecebemos um pedido para redefinir sua senha em ${params.brandName}. Use o link abaixo:\n\n${params.resetUrl}\n\nO link expira em 1 hora. Se você não fez este pedido, ignore este e-mail.`, html: shell(brand, 'Recebemos seu pedido de recuperação de senha.', content('Redefina sua senha', `Olá, ${escapeHtml(name)}!`, `Recebemos um pedido para criar uma nova senha na sua conta do <strong>${escapeHtml(params.brandName)}</strong>.`, 'Criar nova senha', params.resetUrl, 'Este link expira em 1 hora. Se você não solicitou a alteração, nenhuma ação é necessária.', brand)) };
}

export function inviteMemberTemplate(params: InviteMemberParams): EmailTemplate {
  const brand = params.brand ?? { name: params.brandName };
  return { subject: `${params.inviterName} convidou você para ${params.accountName}`, text: `${params.inviterName} convidou você para participar de ${params.accountName} no ${params.brandName}, com a função de ${params.role}.\n\nAceite o convite pelo link abaixo:\n\n${params.inviteUrl}\n\nO convite expira em ${params.expiresInDays} dias.`, html: shell(brand, `Você recebeu um convite para participar de ${params.accountName}.`, content(`Convite para ${params.accountName}`, `<strong>${escapeHtml(params.inviterName)}</strong> convidou você para participar desta equipe no <strong>${escapeHtml(params.brandName)}</strong>, com a função de <strong>${escapeHtml(params.role)}</strong>.`, 'Aceite o convite para acessar o workspace e começar a colaborar com sua equipe.', 'Aceitar convite', params.inviteUrl, `Este convite expira em ${params.expiresInDays} dias.`, brand)) };
}
