import nodemailer from 'nodemailer';
import { createClient } from '@supabase/supabase-js';
import { getTenantIntegrationCredentials } from '@/lib/integrations/tenant-integrations';

function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('Supabase admin credentials missing.');
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}

export interface SendCommercialEmailInput {
  accountId: string;
  to: string;
  subject: string;
  text: string;
  html?: string;
  leadId?: string;
  contactId?: string;
  cadenceId?: string;
  enrollmentId?: string;
  inReplyTo?: string;
}

export interface SendCommercialEmailResult {
  success: boolean;
  skipped?: boolean;
  skipReason?: string;
  messageId?: string;
  error?: string;
}

/**
 * Check if email is in the tenant's LGPD/Bounce suppression list.
 */
export async function isEmailSuppressed(accountId: string, email: string): Promise<boolean> {
  if (!email) return true;
  const supabase = getSupabaseAdmin();
  const { data } = await supabase
    .from('email_suppression_list')
    .select('id')
    .eq('account_id', accountId)
    .ilike('email', email.trim())
    .maybeSingle();

  return !!data;
}

/**
 * Append compliant LGPD opt-out footer.
 */
export function appendUnsubscribeFooter(
  text: string,
  accountId: string,
  email: string
): { textWithFooter: string; htmlWithFooter: string } {
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000').replace(/\/+$/, '');
  const unsubscribeUrl = `${siteUrl}/api/email/unsubscribe?accountId=${encodeURIComponent(
    accountId
  )}&email=${encodeURIComponent(email)}`;

  const textWithFooter = `${text}\n\n---\nCaso não queira mais receber estes contatos, cancele sua inscrição aqui: ${unsubscribeUrl}`;
  const htmlBody = text.replace(/\n/g, '<br/>');
  const htmlWithFooter = `
    <div style="font-family: sans-serif; font-size: 14px; line-height: 1.6; color: #1f2937;">
      ${htmlBody}
      <hr style="margin-top: 24px; border: none; border-top: 1px solid #e5e7eb;" />
      <p style="font-size: 11px; color: #6b7280; margin-top: 12px;">
        Esta mensagem foi enviada para fins comerciais B2B. Caso deseje não receber futuros contatos,
        <a href="${unsubscribeUrl}" style="color: #4f46e5; text-decoration: underline;">clique aqui para descadastrar</a>.
      </p>
    </div>
  `.trim();

  return { textWithFooter, htmlWithFooter };
}

/**
 * Send commercial email via tenant SMTP credentials.
 */
export async function sendCommercialEmail(
  input: SendCommercialEmailInput
): Promise<SendCommercialEmailResult> {
  const { accountId, to, subject, text, leadId, contactId, cadenceId, enrollmentId, inReplyTo } = input;
  const supabase = getSupabaseAdmin();

  // 1. Check Suppression List
  const suppressed = await isEmailSuppressed(accountId, to);
  if (suppressed) {
    return {
      success: false,
      skipped: true,
      skipReason: 'E-mail está na lista de supressão (opt-out/bounce).',
    };
  }

  // 2. Load tenant SMTP integration
  const smtpIntegration = await getTenantIntegrationCredentials(accountId, 'smtp');
  const creds = smtpIntegration?.credentials ?? {};
  const cfg = smtpIntegration?.config ?? {};
  const smtpHost = String(creds.host || cfg.host || '').trim();
  const smtpUser = String(creds.user || cfg.user || '').trim();
  const smtpPass = String(creds.password || creds.pass || '').trim();

  if (!smtpIntegration || !smtpHost || !smtpUser || !smtpPass) {
    return {
      success: false,
      error: 'Integração SMTP não configurada para este tenant em Configurações > Integrações.',
    };
  }

  const fromEmail = String(creds.fromEmail || cfg.fromEmail || smtpUser);
  const fromName = String(creds.fromName || cfg.fromName || 'Comercial');
  const port = Number(creds.port || cfg.port || 587);
  const rawSecure = creds.secure ?? cfg.secure;
  const secure = rawSecure !== undefined ? Boolean(rawSecure) : port === 465;

  const { textWithFooter, htmlWithFooter } = appendUnsubscribeFooter(text, accountId, to);
  const finalHtml = input.html || htmlWithFooter;

  try {
    const transporter = nodemailer.createTransport({
      host: smtpHost,
      port,
      secure,
      auth: {
        user: smtpUser,
        pass: smtpPass,
      },
      tls: { rejectUnauthorized: false },
    });

    const info = await transporter.sendMail({
      from: `"${fromName}" <${fromEmail}>`,
      to,
      subject,
      text: textWithFooter,
      html: finalHtml,
      headers: inReplyTo ? { 'In-Reply-To': inReplyTo, References: inReplyTo } : undefined,
    });

    // 3. Log in email_messages
    await supabase.from('email_messages').insert({
      account_id: accountId,
      lead_id: leadId || null,
      contact_id: contactId || null,
      cadence_id: cadenceId || null,
      enrollment_id: enrollmentId || null,
      rfc_message_id: info.messageId,
      in_reply_to: inReplyTo || null,
      direction: 'outbound',
      from_email: fromEmail,
      to_email: to,
      subject,
      body_text: text,
      body_html: finalHtml,
      status: 'sent',
      sent_at: new Date().toISOString(),
    });

    return {
      success: true,
      messageId: info.messageId,
    };
  } catch (err: any) {
    const errMsg = err?.message || String(err);

    // Record failure
    await supabase.from('email_messages').insert({
      account_id: accountId,
      lead_id: leadId || null,
      contact_id: contactId || null,
      cadence_id: cadenceId || null,
      enrollment_id: enrollmentId || null,
      direction: 'outbound',
      from_email: fromEmail,
      to_email: to,
      subject,
      body_text: text,
      status: 'failed',
      error_message: errMsg,
      sent_at: new Date().toISOString(),
    });

    return {
      success: false,
      error: errMsg,
    };
  }
}
