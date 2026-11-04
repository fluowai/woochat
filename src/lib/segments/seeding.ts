// ============================================================
// Segment seeding — turns the account's `segment` column into real
// rows (pipeline + stages + custom fields) on first access.
//
// The CRM core never hardcodes vertical rules: everything comes from
// a SegmentDefinition (`@/lib/segments`). This module only knows how
// to persist a definition idempotently and report what it did.
//
// Compatibility: accounts created before migration 047 have no
// `segment` column. `loadAccountSegment` returns `available: false`
// then, so callers keep their legacy seed path instead of crashing.
// ============================================================

import type { SupabaseClient } from "@supabase/supabase-js";

import {
  buildCustomFieldSeeds,
  buildPipelineStageSeeds,
  isSegmentId,
  resolveSegment,
} from "./index";
import type { SegmentDefinition, SegmentId } from "./types";

export interface AccountSegmentLookup {
  /** False when the account has no `segment` column yet (pre-047). */
  available: boolean;
  /** The stored value, or null when the account never chose a segment. */
  segmentId: string | null;
}

/** Read the account's segment. Idempotent, never throws. */
export async function loadAccountSegment(
  supabase: SupabaseClient,
  accountId: string,
): Promise<AccountSegmentLookup> {
  const { data, error } = await supabase
    .from("accounts")
    .select("segment")
    .eq("id", accountId)
    .maybeSingle();

  if (error || !data) {
    // Pre-047 schema (column doesn't exist) or a transient DB error —
    // both mean "I don't know this account's segment": fall back to
    // legacy behavior instead of hard-failing first access.
    return { available: false, segmentId: null };
  }
  return { available: true, segmentId: (data as { segment?: string }).segment ?? null };
}

export interface SeedSegmentResourcesInput {
  accountId: string;
  userId: string;
  /** Seed custom_fields too. Best-effort: RLS requires admin+, so a
   *  non-admin caller gets `customFieldsSkipped: true`, not an error. */
  seedCustomFields?: boolean;
}

export interface SeedSegmentResourcesResult {
  /** True when the account predates migration 047 (no `segment` column). */
  legacy: boolean;
  segment: SegmentDefinition;
  /** True when a new pipeline was created for the account. */
  pipelineCreated: boolean;
  pipelineId: string | null;
  stagesInserted: number;
  customFieldsInserted: number;
  /** True when custom fields were skipped (already seeded or RLS). */
  customFieldsSkipped: boolean;
}

/**
 * Idempotently seed the account's segment resources: one pipeline
 * with the segment stages, plus the segment's contact custom fields.
 * Returns a report for the caller to act on (e.g. reload the board).
 */
export async function seedSegmentResources(
  supabase: SupabaseClient,
  input: SeedSegmentResourcesInput,
): Promise<SeedSegmentResourcesResult> {
  const lookup = await loadAccountSegment(supabase, input.accountId);

  if (!lookup.available) {
    return {
      legacy: true,
      segment: resolveSegment(null),
      pipelineCreated: false,
      pipelineId: null,
      stagesInserted: 0,
      customFieldsInserted: 0,
      customFieldsSkipped: true,
    };
  }

  const segment = resolveSegment(lookup.segmentId);

  // --- pipeline + stages -------------------------------------
  let pipelineCreated = false;
  let pipelineId: string | null = null;
  let stagesInserted = 0;

  const { data: existingPipeline } = await supabase
    .from("pipelines")
    .select("id")
    .eq("account_id", input.accountId)
    .limit(1)
    .maybeSingle();

  if (!existingPipeline) {
    const { data: pipeline, error } = await supabase
      .from("pipelines")
      .insert({ user_id: input.userId, account_id: input.accountId, name: segment.pipelineName })
      .select("id")
      .single();

    if (!error && pipeline) {
      pipelineCreated = true;
      pipelineId = (pipeline as { id: string }).id;
      const stagesPayload = buildPipelineStageSeeds(segment).map((s) => ({
        pipeline_id: pipelineId,
        name: s.name,
        color: s.color,
        position: s.position,
      }));
      const { data: stages, error: stagesErr } = await supabase
        .from("pipeline_stages")
        .insert(stagesPayload)
        .select("id");
      if (stagesErr) {
        console.warn("[seedSegmentResources] failed to seed stages:", stagesErr.message);
        stagesInserted = 0;
      } else {
        stagesInserted = stages?.length ?? stagesPayload.length;
      }
    }
  } else {
    pipelineId = (existingPipeline as { id: string }).id;
  }

  // --- custom fields -----------------------------------------
  let customFieldsInserted = 0;
  let customFieldsSkipped = true;

  if (input.seedCustomFields !== false) {
    const { data: existingField } = await supabase
      .from("custom_fields")
      .select("id")
      .eq("account_id", input.accountId)
      .limit(1)
      .maybeSingle();

    if (!existingField) {
      const seeds = buildCustomFieldSeeds(segment).map((f) => ({
        user_id: input.userId,
        account_id: input.accountId,
        field_name: f.field_name,
        field_type: f.field_type,
        field_options: f.field_options,
      }));
      const { error: fieldsErr } = await supabase.from("custom_fields").insert(seeds);
      if (fieldsErr) {
        // Most likely RLS (agent seeding). Not fatal.
        console.warn("[seedSegmentResources] failed to seed custom fields:", fieldsErr.message);
        customFieldsSkipped = true;
      } else {
        customFieldsSkipped = false;
        customFieldsInserted = seeds.length;
      }
    } else {
      customFieldsSkipped = false;
    }
  }

  return {
    legacy: false,
    segment,
    pipelineCreated,
    pipelineId,
    stagesInserted,
    customFieldsInserted,
    customFieldsSkipped,
  };
}

// ============================================================
// Segment choice (settings) — read + write the accounts.segment
// column. Writes go through the `accounts_update` RLS policy (017),
// which already restricts them to admins+; non-admin callers get an
// error rather than a silent no-op.
// ============================================================

export interface AccountSegmentStatus {
  /** False when the account has no `segment` column yet (pre-047). */
  available: boolean;
  /** The stored segment id, or null when unset/unknown. */
  segmentId: SegmentId | null;
  /** Resolved definition — falls back to the generic one. */
  segment: SegmentDefinition;
}

/** Read the account's segment choice, resolved to a definition. */
export async function getAccountSegment(
  supabase: SupabaseClient,
  accountId: string,
): Promise<AccountSegmentStatus> {
  const lookup = await loadAccountSegment(supabase, accountId);
  return {
    available: lookup.available,
    segmentId: isSegmentId(lookup.segmentId) ? lookup.segmentId : null,
    segment: resolveSegment(lookup.segmentId),
  };
}

export interface SetAccountSegmentInput {
  accountId: string;
  segmentId: SegmentId;
}

export interface SetAccountSegmentResult {
  ok: boolean;
  /** Present when `ok` is false (RLS denial, network, invalid id). */
  error?: string;
  /** The resolved definition for the requested id. */
  segment: SegmentDefinition;
}

/**
 * Persist the account's segment choice. Validates the id locally so a
 * typo never reaches the DB (and the CHECK constraint in 047 stays a
 * backstop, not the primary guard).
 */
export async function setAccountSegment(
  supabase: SupabaseClient,
  input: SetAccountSegmentInput,
): Promise<SetAccountSegmentResult> {
  const segment = resolveSegment(input.segmentId);

  if (!isSegmentId(input.segmentId)) {
    return { ok: false, error: "invalid-segment", segment };
  }

  const { error } = await supabase
    .from("accounts")
    .update({ segment: input.segmentId })
    .eq("id", input.accountId);

  if (error) {
    return { ok: false, error: error.message, segment };
  }
  return { ok: true, segment };
}