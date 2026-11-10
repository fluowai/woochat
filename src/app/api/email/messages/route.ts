import { NextResponse } from 'next/server';
import { getCurrentAccount, toErrorResponse } from '@/lib/auth/account';
import { sendCommercialEmail } from '@/lib/email/smtp-client';

export async function GET(request: Request) {
  try {
    const ctx = await getCurrentAccount();
    const { searchParams } = new URL(request.url);
    const limit = Math.min(Number(searchParams.get('limit') || 50), 200);

    const [{ data: messages, error: msgErr }, { data: suppressed, error: supErr }] = await Promise.all([
      ctx.supabase
        .from('email_messages')
        .select('*')
        .eq('account_id', ctx.accountId)
        .order('sent_at', { ascending: false })
        .limit(limit),
      ctx.supabase
        .from('email_suppression_list')
        .select('*')
        .eq('account_id', ctx.accountId)
        .order('created_at', { ascending: false })
        .limit(100),
    ]);

    if (msgErr) return NextResponse.json({ error: msgErr.message }, { status: 400 });
    if (supErr) return NextResponse.json({ error: supErr.message }, { status: 400 });

    return NextResponse.json({
      messages: messages || [],
      suppressed: suppressed || [],
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await getCurrentAccount();
    const body = await request.json().catch(() => ({}));
    const { to, subject, text, leadId, contactId } = body;

    if (!to || !subject || !text) {
      return NextResponse.json(
        { error: 'Destinatário, assunto e mensagem são obrigatórios.' },
        { status: 400 }
      );
    }

    const result = await sendCommercialEmail({
      accountId: ctx.accountId,
      to,
      subject,
      text,
      leadId,
      contactId,
    });

    if (!result.success) {
      return NextResponse.json(
        { error: result.skipReason || result.error || 'Falha ao enviar e-mail' },
        { status: result.skipped ? 409 : 400 }
      );
    }

    return NextResponse.json({
      success: true,
      messageId: result.messageId,
      message: 'E-mail comercial enviado com sucesso!',
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}
