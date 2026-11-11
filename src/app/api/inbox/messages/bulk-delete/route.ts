import { NextResponse } from 'next/server';
import { requireRole, toErrorResponse } from '@/lib/auth/account';
import { supabaseAdmin } from '@/lib/flows/admin-client';

const DELETE_CHUNK_SIZE = 200;

export async function POST(request: Request) {
  try {
    const ctx = await requireRole('agent');
    const body = (await request.json().catch(() => null)) as {
      conversationId?: string;
      messageIds?: string[];
      deleteAll?: boolean;
    } | null;

    if (!body || !body.conversationId) {
      return NextResponse.json(
        { error: 'conversationId é obrigatório.' },
        { status: 400 }
      );
    }

    const conversationId = body.conversationId;
    const deleteAll = body.deleteAll === true;
    const messageIds = Array.isArray(body.messageIds)
      ? Array.from(
          new Set(
            body.messageIds
              .map((id) => String(id).trim())
              .filter((id) => id && !id.startsWith('temp-'))
          )
        )
      : [];

    if (!deleteAll && messageIds.length === 0) {
      return NextResponse.json(
        { error: 'Selecione ao menos uma mensagem para excluir.' },
        { status: 400 }
      );
    }

    // Verify conversation ownership within this tenant
    const { data: conv, error: convErr } = await ctx.supabase
      .from('conversations')
      .select('id, account_id')
      .eq('id', conversationId)
      .eq('account_id', ctx.accountId)
      .maybeSingle();

    if (convErr || !conv) {
      return NextResponse.json(
        { error: 'Conversa não encontrada.' },
        { status: 404 }
      );
    }

    const db = supabaseAdmin();
    let deletedCount = 0;

    if (deleteAll) {
      const { count, error: delErr } = await db
        .from('messages')
        .delete({ count: 'exact' })
        .eq('conversation_id', conversationId);

      if (delErr) {
        return NextResponse.json({ error: delErr.message }, { status: 400 });
      }
      deletedCount = count ?? 0;
    } else {
      for (let i = 0; i < messageIds.length; i += DELETE_CHUNK_SIZE) {
        const chunk = messageIds.slice(i, i + DELETE_CHUNK_SIZE);
        const { count, error: delErr } = await db
          .from('messages')
          .delete({ count: 'exact' })
          .eq('conversation_id', conversationId)
          .in('id', chunk);

        if (delErr) {
          return NextResponse.json({ error: delErr.message }, { status: 400 });
        }
        deletedCount += count ?? 0;
      }
    }

    // Recompute conversation preview from newest remaining message
    const { data: latestMsg } = await db
      .from('messages')
      .select('content_text, content_type, created_at')
      .eq('conversation_id', conversationId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    const lastMessageText = latestMsg
      ? latestMsg.content_text || `[${latestMsg.content_type || 'mídia'}]`
      : null;
    const lastMessageAt = latestMsg ? latestMsg.created_at : null;

    await db
      .from('conversations')
      .update({
        last_message_text: lastMessageText,
        last_message_at: lastMessageAt,
        updated_at: new Date().toISOString(),
      })
      .eq('id', conversationId)
      .eq('account_id', ctx.accountId);

    return NextResponse.json({
      success: true,
      deletedCount,
      lastMessageText,
      lastMessageAt,
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}

