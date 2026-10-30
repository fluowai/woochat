import { NextResponse } from 'next/server';
import { requirePlatformRole } from '@/lib/saas/platform-access';
import { sendEmailTest } from '@/lib/email/service';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(request: Request) {
  try {
    await requirePlatformRole('mega_admin');
    const body = (await request.json().catch(() => null)) as {
      to?: unknown;
      kind?: unknown;
    } | null;

    const to = typeof body?.to === 'string' ? body.to.trim().toLowerCase() : '';
    const kind = body?.kind;
    if (
      !EMAIL_RE.test(to) ||
      !['verification', 'password_reset', 'invitation'].includes(String(kind))
    ) {
      return NextResponse.json(
        { error: 'Informe um e-mail e um template válidos.' },
        { status: 400 }
      );
    }

    const result = await sendEmailTest(
      to,
      kind as 'verification' | 'password_reset' | 'invitation'
    );
    if (!result.success) {
      return NextResponse.json({ error: result.error }, { status: 502 });
    }

    return NextResponse.json({ success: true, messageId: result.messageId });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : 'Não foi possível enviar o teste.';
    return NextResponse.json(
      { error: message },
      { status: message.includes('restrito') ? 403 : 500 }
    );
  }
}
