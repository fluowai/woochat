import type { SupabaseClient } from '@supabase/supabase-js';
import { engineSendText } from './meta-send';

interface PaidPayment {
  id: string;
  flow_run_id: string | null;
  amount_cents: number;
}

export async function resumeFlowRunAfterPayment(db: SupabaseClient, payment: PaidPayment) {
  const { data: run, error: runError } = await db
    .from('flow_runs')
    .select('*')
    .eq('id', payment.flow_run_id)
    .eq('status', 'active')
    .maybeSingle();
  if (runError || !run) return;

  const vars = { ...(run.vars ?? {}), payment_status: 'paid', payment_id: payment.id, payment_amount_cents: payment.amount_cents };
  const { error: varsError } = await db.from('flow_runs').update({ vars }).eq('id', run.id);
  if (varsError) return;

  const { error: eventError } = await db.from('flow_run_events').insert({
    flow_run_id: run.id,
    event_type: 'payment_paid',
    node_key: run.current_node_key,
    payload: { payment_id: payment.id },
  });
  if (eventError) return;

  const { data: node, error: nodeError } = await db
    .from('flow_nodes')
    .select('config')
    .eq('flow_id', run.flow_id)
    .eq('node_key', run.current_node_key)
    .maybeSingle();
  if (nodeError) return;

  const next = node?.config?.next_node_key;
  if (next) {
    const { error: advanceError } = await db
      .from('flow_runs')
      .update({ current_node_key: next, last_advanced_at: new Date().toISOString() })
      .eq('id', run.id)
      .eq('status', 'active');
    if (advanceError) return;
  }

  if (run.conversation_id && run.contact_id) {
    await engineSendText({
      accountId: run.account_id,
      userId: run.user_id,
      conversationId: run.conversation_id,
      contactId: run.contact_id,
      text: '✅ Pagamento confirmado! Vamos continuar seu atendimento.',
    });
  }
}
