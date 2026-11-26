// ============================================================
// Shared lead ingestion logic for external funnels (Typebot, WhatsApp, web forms).
//
// Automatically finds or creates the contact in the CRM, synchronizes
// tags and notes, resolves the destination pipeline and stage (with
// safe defaults if omitted), and creates the deal in the sales pipeline.
// ============================================================

import type { SupabaseClient } from '@supabase/supabase-js';
import {
  findOrCreateContact,
  resolveAuditUserId,
  setContactTags,
  ContactError,
} from './contacts';
import { parseInternationalPhone } from '@/lib/whatsapp/phone-utils';
import { resolveNextRoundRobinAgent } from '@/lib/routing/round-robin';

export interface FunnelLeadInput {
  phone: string;
  name?: string | null;
  email?: string | null;
  company?: string | null;
  pipeline_id?: string | null;
  stage_id?: string | null;
  deal_title?: string | null;
  value?: number | string | null;
  currency?: string | null;
  origin?: string | null;
  notes?: string | null;
  tags?: string[] | null;
  expected_close_date?: string | null;
  custom_fields?: Record<string, string | number | boolean | null> | null;
}

export interface IngestedLeadResult {
  contact: {
    id: string;
    phone: string;
    name: string | null;
    email: string | null;
    created: boolean;
  };
  deal: {
    id: string;
    title: string;
    pipeline_id: string;
    stage_id: string;
    value: number;
    currency: string;
    status: string;
    origin: string | null;
    assigned_to?: string | null;
    assigned_agent_id?: string | null;
    created_at: string;
  };
}

/**
 * Ingest a lead from an external funnel (e.g. Typebot webhook).
 *
 * Guaranteed invariants:
 * 1. Contact is deduplicated by international phone number.
 * 2. Tags are appended/updated if provided.
 * 3. Pipeline & stage fall back to the account's active pipeline and
 *    initial stage if not explicitly supplied, ensuring incoming leads
 *    never get dropped due to missing configuration IDs in the bot.
 */
export async function ingestFunnelLead(
  db: SupabaseClient,
  accountId: string,
  input: FunnelLeadInput
): Promise<IngestedLeadResult> {
  if (!input.phone || typeof input.phone !== 'string') {
    throw new ContactError("'phone' is required", 400);
  }

  const sanitizedPhone = parseInternationalPhone(input.phone);
  if (!sanitizedPhone) {
    throw new ContactError(
      "'phone' must be an international phone number with a leading + (e.g. +5511999998888)",
      400
    );
  }

  // 1. Audit user for the account
  const auditUserId = await resolveAuditUserId(db, accountId);

  // 2. Find or create the contact (re-prefix '+' since findOrCreateContact validates E.164 with '+')
  const contactRes = await findOrCreateContact(db, accountId, auditUserId, {
    phone: `+${sanitizedPhone}`,
    name: input.name?.trim() || null,
    email: input.email?.trim() || null,
    company: input.company?.trim() || null,
  });

  // 3. Attach tags if provided
  if (Array.isArray(input.tags) && input.tags.length > 0) {
    try {
      await setContactTags(db, accountId, auditUserId, contactRes.id, input.tags);
    } catch (tagErr) {
      console.warn('[leads/ingest] Tag sync non-fatal warning:', tagErr);
    }
  }

  // 4. Resolve destination pipeline
  let pipelineId = input.pipeline_id?.trim() || null;
  if (pipelineId) {
    const { data: pipeCheck } = await db
      .from('pipelines')
      .select('id')
      .eq('id', pipelineId)
      .eq('account_id', accountId)
      .maybeSingle();

    if (!pipeCheck) {
      throw new ContactError(
        `Pipeline '${pipelineId}' not found for this account`,
        404
      );
    }
  } else {
    // Pick the first available pipeline for the account
    const { data: firstPipe } = await db
      .from('pipelines')
      .select('id')
      .eq('account_id', accountId)
      .order('created_at', { ascending: true })
      .limit(1)
      .maybeSingle();

    if (firstPipe) {
      pipelineId = (firstPipe as { id: string }).id;
    } else {
      // Auto-bootstrap default pipeline if the account has none
      const { data: createdPipe, error: pipeErr } = await db
        .from('pipelines')
        .insert({
          user_id: auditUserId,
          account_id: accountId,
          name: 'Funil Comercial',
        })
        .select('id')
        .single();

      if (pipeErr || !createdPipe) {
        throw new ContactError('Failed to initialize default pipeline for lead', 500);
      }
      pipelineId = createdPipe.id;

      // Seed initial stage
      await db.from('pipeline_stages').insert({
        pipeline_id: pipelineId,
        name: 'Novo Lead',
        position: 0,
        color: '#3b82f6',
      });
    }
  }

  // 5. Resolve destination stage
  let stageId = input.stage_id?.trim() || null;
  if (stageId) {
    const { data: stageCheck } = await db
      .from('pipeline_stages')
      .select('id')
      .eq('id', stageId)
      .eq('pipeline_id', pipelineId)
      .maybeSingle();

    if (!stageCheck) {
      throw new ContactError(
        `Stage '${stageId}' not found in pipeline '${pipelineId}'`,
        404
      );
    }
  } else {
    // Pick the earliest stage in the pipeline
    const { data: firstStage } = await db
      .from('pipeline_stages')
      .select('id')
      .eq('pipeline_id', pipelineId)
      .order('position', { ascending: true })
      .limit(1)
      .maybeSingle();

    if (firstStage) {
      stageId = (firstStage as { id: string }).id;
    } else {
      // Create a default initial stage if pipeline had none
      const { data: createdStage, error: stageErr } = await db
        .from('pipeline_stages')
        .insert({
          pipeline_id: pipelineId,
          name: 'Novo Lead',
          position: 0,
          color: '#3b82f6',
        })
        .select('id')
        .single();

      if (stageErr || !createdStage) {
        throw new ContactError('Failed to resolve pipeline stage', 500);
      }
      stageId = createdStage.id;
    }
  }

  // 6. Compute deal attributes
  const title =
    input.deal_title?.trim() ||
    `Lead: ${input.name?.trim() || sanitizedPhone}`;

  let numericValue = 0;
  if (typeof input.value === 'number') {
    numericValue = input.value;
  } else if (typeof input.value === 'string') {
    const parsed = parseFloat(input.value.replace(/[^0-9.-]+/g, ''));
    if (!isNaN(parsed)) numericValue = parsed;
  }

  const origin = input.origin?.trim() || 'Funil WhatsApp / Bot';
  const currency = (input.currency?.trim() || 'BRL').toUpperCase();

  // 6.5 Resolve assigned agent via Round-Robin if active
  let assignedAgentId: string | null = null;
  try {
    assignedAgentId = await resolveNextRoundRobinAgent(db, accountId);
  } catch (rrErr) {
    console.warn('[leads/ingest] Round-robin resolution non-fatal warning:', rrErr);
  }

  // 7. Create deal
  const { data: deal, error: dealErr } = await db
    .from('deals')
    .insert({
      account_id: accountId,
      user_id: auditUserId,
      assigned_to: assignedAgentId || undefined,
      assigned_agent_id: assignedAgentId || null,
      pipeline_id: pipelineId,
      stage_id: stageId,
      contact_id: contactRes.id,
      title,
      value: numericValue,
      currency,
      notes: input.notes?.trim() || null,
      origin,
      status: 'open',
      expected_close_date: input.expected_close_date || null,
    })
    .select('id, title, pipeline_id, stage_id, value, currency, status, origin, assigned_to, assigned_agent_id, created_at')
    .single();

  if (dealErr || !deal) {
    console.error('[leads/ingest] Deal insert error:', dealErr);
    throw new ContactError('Failed to create deal in pipeline', 500);
  }

  // 8. If an agent was assigned via Round-Robin, log history and assign open conversation
  if (assignedAgentId) {
    try {
      await db.from('deal_events').insert({
        account_id: accountId,
        actor_user_id: auditUserId,
        deal_id: deal.id,
        event_type: 'lead_assigned',
        metadata: { strategy: 'round_robin', assigned_agent_id: assignedAgentId },
      });

      // Synchronize with conversation if contact already has an unassigned one
      await db
        .from('conversations')
        .update({ assigned_agent_id: assignedAgentId })
        .eq('account_id', accountId)
        .eq('contact_id', contactRes.id)
        .is('assigned_agent_id', null);
    } catch (eventErr) {
      console.warn('[leads/ingest] Assignment sync warning:', eventErr);
    }
  }

  return {
    contact: {
      id: contactRes.id,
      phone: sanitizedPhone,
      name: input.name?.trim() || null,
      email: input.email?.trim() || null,
      created: contactRes.created,
    },
    deal: {
      id: deal.id,
      title: deal.title,
      pipeline_id: deal.pipeline_id,
      stage_id: deal.stage_id,
      value: Number(deal.value),
      currency: deal.currency,
      status: deal.status,
      origin: deal.origin,
      assigned_to: deal.assigned_to || assignedAgentId,
      assigned_agent_id: deal.assigned_agent_id || assignedAgentId,
      created_at: deal.created_at,
    },
  };
}
