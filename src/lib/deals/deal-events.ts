// ============================================================
// Deal history — immutable `deal_events` rows (migration 047).
//
// The CRM writes a concise audit trail every time a deal changes
// stage. It is best-effort on purpose: history must never break a
// drag, so failures are logged and swallowed, never thrown.
// ============================================================

import type { SupabaseClient } from "@supabase/supabase-js";

export interface RecordStageChangeInput {
  accountId: string;
  /** Current auth.uid(); the actor recorded on the event. */
  userId: string;
  dealId: string;
  /** Previous stage, or null when recorded outside a board. */
  fromStageId: string | null;
  toStageId: string;
}

/** Append a `stage_changed` event. Returns false (not throws) on error. */
export async function recordDealStageChange(
  supabase: SupabaseClient,
  input: RecordStageChangeInput,
): Promise<boolean> {
  const { error } = await supabase.from("deal_events").insert({
    account_id: input.accountId,
    actor_user_id: input.userId,
    deal_id: input.dealId,
    event_type: "stage_changed",
    from_stage_id: input.fromStageId,
    to_stage_id: input.toStageId,
  });

  if (error) {
    // Non-fatal: the move already persisted; history is a trace,
    // not a gate. Log for observability only.
    console.warn("[recordDealStageChange] failed to record history:", error.message);
    return false;
  }

  // Trigger downstream CRM integrations (e.g., pause active prospecting cadences
  // when moving to Won/Lost/Meeting) safely in the background.
  if (typeof window !== "undefined") {
    fetch("/api/crm/stage-trigger", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        dealId: input.dealId,
        fromStageId: input.fromStageId,
        toStageId: input.toStageId,
      }),
    }).catch(() => {});
  }

  return true;
}