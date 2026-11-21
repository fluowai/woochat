import { NextRequest, NextResponse } from 'next/server';
import {
  FormSessionError,
  getFormSessionByToken,
  isAnswerObject,
  processFormResume,
  submitFormSession,
} from '@/lib/flows/form-sessions';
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
        { status: 'submitted', resume_pending: session.resume_pending, resume_needs_review: session.resume_needs_review },
        { status: 200 }
      );
    }

    return NextResponse.json({ success: true, data: session });
  } catch (err) {
    console.error('[flows] Falha ao consultar formulário público', err);
    return NextResponse.json({ error: 'Não foi possível consultar o formulário.' }, { status: 500 });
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
    if (!isAnswerObject(body) || !isAnswerObject(body.answers)) {
      return NextResponse.json(
        { error: 'Respostas não enviadas ou em formato inválido' },
        { status: 400 }
      );
    }

    const { session, answers } = await submitFormSession(token, body.answers);

    if (session.flow_run_id) {
      const db = supabaseAdmin();
      await processFormResume(db, session, (beginAdvance) =>
        resumeFlowRunAfterFormSubmit(db, session, answers, beginAdvance),
      );
    }

    return NextResponse.json({
      success: true,
      message: 'Informações enviadas com sucesso!',
    });
  } catch (err) {
    if (err instanceof FormSessionError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error('[flows] Falha ao receber formulário público', err);
    return NextResponse.json({ error: 'Não foi possível enviar o formulário.' }, { status: 500 });
  }
}
