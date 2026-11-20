import { NextRequest, NextResponse } from 'next/server';
import { getFormSessionByToken, submitFormSession } from '@/lib/flows/form-sessions';
import { resumeFlowRunAfterFormSubmit } from '@/lib/flows/engine';
import { supabaseAdmin } from '@/lib/flows/admin-client';

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await context.params;
    if (!token) {
      return NextResponse.json({ error: 'Token não fornecido' }, { status: 400 });
    }

    const session = await getFormSessionByToken(token);
    if (!session) {
      return NextResponse.json({ error: 'Formulário não encontrado' }, { status: 404 });
    }

    if (session.status === 'expired') {
      return NextResponse.json(
        { error: 'Este formulário expirou. Solicite um novo link.', status: 'expired' },
        { status: 410 }
      );
    }

    if (session.status === 'submitted') {
      return NextResponse.json(
        { error: 'Este formulário já foi respondido.', status: 'submitted' },
        { status: 200 }
      );
    }

    return NextResponse.json({ success: true, data: session });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await context.params;
    if (!token) {
      return NextResponse.json({ error: 'Token não fornecido' }, { status: 400 });
    }

    const body = await request.json().catch(() => null);
    if (!body || typeof body.answers !== 'object') {
      return NextResponse.json(
        { error: 'Respostas não enviadas ou em formato inválido' },
        { status: 400 }
      );
    }

    const { session, answers } = await submitFormSession(token, body.answers);

    // Retoma o fluxo no WhatsApp de forma assíncrona/imediata
    try {
      const db = supabaseAdmin();
      await resumeFlowRunAfterFormSubmit(db, session, answers).catch((resumeErr) => {
        console.error('[flows] Error resuming flow run after submit:', resumeErr);
      });
    } catch (resumeErr) {
      console.error('[flows] Error obtaining db for resume:', resumeErr);
    }

    return NextResponse.json({
      success: true,
      message: 'Informações enviadas com sucesso!',
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const status = message.includes('obrigatório')
      ? 422
      : message.includes('expirou')
      ? 410
      : message.includes('já foi enviado')
      ? 409
      : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
