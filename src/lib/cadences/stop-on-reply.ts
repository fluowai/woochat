import { createClient } from '@supabase/supabase-js';
import { normalizePhone } from '@/lib/whatsapp/phone-utils';

function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('Supabase admin credentials missing.');
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}

export interface InboundReplyEvent {
  accountId: string;
  phone?: string;
  email?: string;
  replyContent?: string;
}

/**
 * Handle incoming lead or contact message.
 * If enrolled in any active cadence with stop_on_reply enabled, cancel future steps.
 */
export async function handleIncomingLeadReply(event: InboundReplyEvent): Promise<{
  canceledEnrollments: string[];
}> {
  const { accountId, phone, email, replyContent } = event;
  if (!accountId || (!phone && !email)) {
    return { canceledEnrollments: [] };
  }

  const supabase = getSupabaseAdmin();
  const normalizedPhone = phone ? normalizePhone(phone) : null;

  // 1. Find leads matching phone or email
  const leadIds: string[] = [];
  if (normalizedPhone || email) {
    let query = supabase
      .from('prospecting_leads')
      .select('id')
      .eq('account_id', accountId);

    if (normalizedPhone && email) {
      query = query.or(`phone.ilike.%${normalizedPhone}%,email.ilike.${email}`);
    } else if (normalizedPhone) {
      query = query.ilike('phone', `%${normalizedPhone}%`);
    } else if (email) {
      query = query.ilike('email', email);
    }

    const { data: matchedLeads } = await query;
    if (matchedLeads) {
      matchedLeads.forEach((l) => leadIds.push(l.id));
    }
  }

  // 2. Also check contacts table
  const contactIds: string[] = [];
  if (normalizedPhone || email) {
    let query = supabase
      .from('contacts')
      .select('id')
      .eq('account_id', accountId);

    if (normalizedPhone && email) {
      query = query.or(`phone.ilike.%${normalizedPhone}%,email.ilike.${email}`);
    } else if (normalizedPhone) {
      query = query.ilike('phone', `%${normalizedPhone}%`);
    } else if (email) {
      query = query.ilike('email', email);
    }

    const { data: matchedContacts } = await query;
    if (matchedContacts) {
      matchedContacts.forEach((c) => contactIds.push(c.id));
    }
  }

  if (leadIds.length === 0 && contactIds.length === 0) {
    return { canceledEnrollments: [] };
  }

  // 3. Find active enrollments
  let enrollQuery = supabase
    .from('cadence_enrollments')
    .select('id, cadence_id, status, cadences(id, settings)')
    .eq('account_id', accountId)
    .eq('status', 'active');

  if (leadIds.length > 0 && contactIds.length > 0) {
    enrollQuery = enrollQuery.or(`lead_id.in.(${leadIds.join(',')}),contact_id.in.(${contactIds.join(',')})`);
  } else if (leadIds.length > 0) {
    enrollQuery = enrollQuery.in('lead_id', leadIds);
  } else {
    enrollQuery = enrollQuery.in('contact_id', contactIds);
  }

  const { data: enrollments, error: enrollErr } = await enrollQuery;
  if (enrollErr || !enrollments || enrollments.length === 0) {
    return { canceledEnrollments: [] };
  }

  const canceled: string[] = [];

  for (const enr of enrollments) {
    // Check cadence settings for stop_on_reply
    const cadence = enr.cadences as any;
    const stopOnReply = cadence?.settings?.stop_on_reply ?? true;

    if (stopOnReply) {
      // Mark enrollment as replied
      await supabase
        .from('cadence_enrollments')
        .update({
          status: 'replied',
          updated_at: new Date().toISOString(),
        })
        .eq('id', enr.id);

      // Log the reply interruption
      await supabase.from('cadence_logs').insert({
        account_id: accountId,
        enrollment_id: enr.id,
        cadence_id: enr.cadence_id,
        channel: email ? 'email' : 'whatsapp',
        status: 'replied',
        message_rendered: replyContent ? `Resposta recebida: "${replyContent.slice(0, 200)}"` : 'Resposta recebida do lead',
      });

      canceled.push(enr.id);
    }
  }

  return { canceledEnrollments: canceled };
}
