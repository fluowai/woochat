// ============================================================
// Email service — thin wrapper around the Resend client.
//
// All callers import from this module, never from `client.ts`
// directly. This keeps the Resend SDK import in one place and
// makes it trivial to swap providers later.
// ============================================================

import { getResend, getFromEmail, getFromName } from './client';
import type { EmailTemplate } from './templates';
import {
  signupConfirmationTemplate,
  passwordResetTemplate,
  inviteMemberTemplate,
  type SignupConfirmationParams,
  type PasswordResetParams,
  type InviteMemberParams,
} from './templates';

export type {
  SignupConfirmationParams,
  PasswordResetParams,
  InviteMemberParams,
};

export interface SendResult {
  success: true;
  messageId: string;
}

export interface SendError {
  success: false;
  error: string;
}

export type EmailResult = SendResult | SendError;

async function send(to: string, template: EmailTemplate): Promise<EmailResult> {
  try {
    const resend = getResend();
    const { data, error } = await resend.emails.send({
      from: `${getFromName()} <${getFromEmail()}>`,
      to: [to],
      subject: template.subject,
      html: template.html,
      text: template.text,
    });

    if (error) {
      console.error('[email] Resend send error:', error);
      return { success: false, error: error.message };
    }

    return { success: true, messageId: data?.id ?? 'unknown' };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error('[email] Unexpected send failure:', err);
    return { success: false, error: message };
  }
}

/** Send account-creation confirmation email. */
export async function sendSignupConfirmation(
  to: string,
  params: SignupConfirmationParams
): Promise<EmailResult> {
  return send(to, signupConfirmationTemplate(params));
}

/** Send password-reset email. */
export async function sendPasswordReset(
  to: string,
  params: PasswordResetParams
): Promise<EmailResult> {
  return send(to, passwordResetTemplate(params));
}

/** Send team-invitation email. */
export async function sendInviteMember(
  to: string,
  params: InviteMemberParams
): Promise<EmailResult> {
  return send(to, inviteMemberTemplate(params));
}

/** Send a safe preview message from the admin email console. */
export async function sendEmailTest(
  to: string,
  kind: 'verification' | 'password_reset' | 'invitation'
): Promise<EmailResult> {
  const demoUrl = 'https://example.com/preview-link';
  const brandName = process.env.NEXT_PUBLIC_BRAND_NAME || 'Wootech CRM';

  if (kind === 'verification') {
    return sendSignupConfirmation(to, {
      fullName: 'Pessoa de teste',
      confirmUrl: demoUrl,
      brandName,
    });
  }

  if (kind === 'password_reset') {
    return sendPasswordReset(to, {
      fullName: 'Pessoa de teste',
      resetUrl: demoUrl,
      brandName,
    });
  }

  return sendInviteMember(to, {
    inviterName: 'Administrador',
    accountName: brandName,
    role: 'admin',
    inviteUrl: demoUrl,
    brandName,
    expiresInDays: 7,
  });
}
