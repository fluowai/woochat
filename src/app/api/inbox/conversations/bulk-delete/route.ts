import { NextResponse } from 'next/server';
import { requireRole, toErrorResponse } from '@/lib/auth/account';
import { supabaseAdmin } from '@/lib/flows/admin-client';

const DELETE_CHUNK_SIZE = 200;

export async function POST(request: Request) {
  try {
    const ctx = await requireRole('agent');
    const body = (await request.json().catch(() => null)) as {
      conversationIds?: string[];
      deleteAll?: boolean;
    } | null;

    if (!body) {
      return NextResponse.json({ error: 'Payload inválido.' }, { status: 400 });
    }

    const deleteAll = body.deleteAll === true;
    const conversationIds = Array.isArray(body.conversationIds)
      ? Array.from(
          new Set(body.conversationIds.map((id) => String(id).trim()).filter(Boolean))
        )
      : [];

    if (!deleteAll && conversationIds.length === 0) {
      return NextResponse.json(
        { error: 'Selecione ao menos uma conversa para excluir.' },
        { status: 400 }
      );
    }

    const db = supabaseAdmin();
    let deletedCount = 0;

    if (deleteAll) {
      // Load account conversation IDs so we also clean messages safely if any FK lacks cascade
      const { data: convRows, error: listErr } = await db
        .from('conversations')
        .select('id')
        .eq('account_id', ctx.accountId);

      if (listErr) {
        return NextResponse.json({ error: listErr.message }, { status: 400 });
      }

      const ids = (convRows || []).map((r) => String(r.id));
      for (let i = 0; i < ids.length; i += DELETE_CHUNK_SIZE) {
        const chunk = ids.slice(i, i + DELETE_CHUNK_SIZE);
        await db.from('messages').delete().in('conversation_id', chunk);
        const { count, error: delErr } = await db
          .from('conversations')
          .delete({ count: 'exact' })
          .eq('account_id', ctx.accountId)
          .in('id', chunk);

        if (delErr) {
          return NextResponse.json({ error: delErr.message }, { status: 400 });
        }
        deletedCount += count ?? 0;
      }
    } else {
      for (let i = 0; i < conversationIds.length; i += DELETE_CHUNK_SIZE) {
        const chunk = conversationIds.slice(i, i + DELETE_CHUNK_SIZE);
        // Verify tenant ownership before deleting messages
        const { data: owned } = await db
          .from('conversations')
          .select('id')
          .eq('account_id', ctx.accountId)
          .in('id', chunk);

        const ownedIds = (owned || []).map((r) => String(r.id));
        if (ownedIds.length === 0) continue;

        await db.from('messages').delete().in('conversation_id', ownedIds);
        const { count, error: delErr } = await db
          .from('conversations')
          .delete({ count: 'exact' })
          .eq('account_id', ctx.accountId)
          .in('id', ownedIds);

        if (delErr) {
          return NextResponse.json({ error: delErr.message }, { status: 400 });
        }
        deletedCount += count ?? 0;
      }
    }

    return NextResponse.json({ success: true, deletedCount });
  } catch (err) {
    return toErrorResponse(err);
  }
}

