import { NextResponse } from 'next/server';
import { getCurrentAccount, toErrorResponse } from '@/lib/auth/account';
import { runSdrTurn } from '@/lib/ai/sdr-agent';

export async function POST(request: Request) {
  try {
    const ctx = await getCurrentAccount();
    const body = await request.json().catch(() => ({}));
    const { messages, conversationId, contactId, leadId, persist } = body;

    if (!messages || !Array.isArray(messages) || messages.length === 0) {
      return NextResponse.json({ error: 'Histórico de mensagens é obrigatório.' }, { status: 400 });
    }

    const result = await runSdrTurn({
      accountId: ctx.accountId,
      messages,
      conversationId,
      contactId,
      leadId,
      persist: persist !== false,
    });

    return NextResponse.json({
      success: true,
      assessment: result,
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}
