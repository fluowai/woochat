import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/flows/admin-client';

export const runtime = 'nodejs';

/**
 * GET /api/bot/[id]
 * Public endpoint to load a bot/flow definition for web conversational preview.
 * Open to public visitors without requiring authentication.
 */
export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    if (!id) {
      return NextResponse.json({ error: 'ID do funil não informado' }, { status: 400 });
    }

    const admin = supabaseAdmin();
    const [{ data: flow, error: flowErr }, { data: nodes, error: nodesErr }] = await Promise.all([
      admin
        .from('flows')
        .select('id, name, description, status, entry_node_id, trigger_type, created_at')
        .eq('id', id)
        .maybeSingle(),
      admin
        .from('flow_nodes')
        .select('*')
        .eq('flow_id', id)
        .order('created_at', { ascending: true }),
    ]);

    if (flowErr || !flow) {
      return NextResponse.json(
        { error: 'Funil não encontrado ou indisponível' },
        { status: 404 }
      );
    }

    if (nodesErr) {
      return NextResponse.json(
        { error: 'Falha ao carregar nós do funil' },
        { status: 500 }
      );
    }

    return NextResponse.json({
      ok: true,
      flow,
      nodes: nodes || [],
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Erro interno ao carregar funil';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
