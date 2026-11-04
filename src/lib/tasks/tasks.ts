// ============================================================
// Task service — thin, validated writes for the `tasks` table
// (migration 047). The page renders the list; this module owns
// the rules: title required + bounded, due date parsed, status /
// priority enum-validated, everything scoped to the account.
//
// Policy map (matches 047 RLS): select viewer+, insert/update/
// delete agent+ — via is_account_member(account_id, …). A write by
// a non-member/non-agent fails at the DB; we surface the error to
// the caller instead of masking it (unlike best-effort history).
// ============================================================

import type { SupabaseClient } from "@supabase/supabase-js";

export const TASK_STATUSES = ["pending", "done", "canceled"] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const TASK_PRIORITIES = ["low", "normal", "high"] as const;
export type TaskPriority = (typeof TASK_PRIORITIES)[number];

export const MAX_TASK_TITLE_LENGTH = 120;

export class TaskValidationError extends Error {
  readonly status = 400 as const;
}

export interface CreateTaskInput {
  accountId: string;
  userId: string;
  title: string;
  notes?: string | null;
  /** ISO 8601 string, optional. */
  dueAt?: string | null;
  priority?: TaskPriority;
  assignedTo?: string | null;
  contactId?: string | null;
  dealId?: string | null;
  conversationId?: string | null;
}

export interface CreateTaskResult {
  id: string | null;
}

/** Create a task after validating the caller-supplied fields. */
export async function createTask(
  supabase: SupabaseClient,
  input: CreateTaskInput,
): Promise<CreateTaskResult> {
  const title = input.title.trim();
  if (!title) throw new TaskValidationError("Task title is required.");
  if (title.length > MAX_TASK_TITLE_LENGTH) {
    throw new TaskValidationError(
      `Task title must be at most ${MAX_TASK_TITLE_LENGTH} characters.`,
    );
  }
  if (input.dueAt && Number.isNaN(Date.parse(input.dueAt))) {
    throw new TaskValidationError("Invalid due date.");
  }
  const priority = input.priority ?? "normal";
  if (!TASK_PRIORITIES.includes(priority)) {
    throw new TaskValidationError(`Unknown priority: ${priority}`);
  }

  const { data, error } = await supabase
    .from("tasks")
    .insert({
      account_id: input.accountId,
      user_id: input.userId,
      title,
      notes: input.notes ?? null,
      due_at: input.dueAt ?? null,
      priority,
      assigned_to: input.assignedTo ?? null,
      contact_id: input.contactId ?? null,
      deal_id: input.dealId ?? null,
      conversation_id: input.conversationId ?? null,
    })
    .select("id")
    .single();

  if (error) throw error;
  return { id: (data as { id: string }).id ?? null };
}

export interface SetTaskStatusInput {
  accountId: string;
  taskId: string;
  status: TaskStatus;
}

/** Flip pending → done / canceled (sets/resets completed_at). */
export async function setTaskStatus(
  supabase: SupabaseClient,
  input: SetTaskStatusInput,
): Promise<boolean> {
  if (!TASK_STATUSES.includes(input.status)) {
    throw new TaskValidationError(`Unknown status: ${input.status}`);
  }
  const patch: Record<string, unknown> = {
    status: input.status,
    completed_at: input.status === "done" ? new Date().toISOString() : null,
  };
  const { error } = await supabase
    .from("tasks")
    .update(patch)
    .eq("id", input.taskId)
    .eq("account_id", input.accountId);
  return !error;
}

export interface DeleteTaskInput {
  accountId: string;
  taskId: string;
}

export async function deleteTask(
  supabase: SupabaseClient,
  input: DeleteTaskInput,
): Promise<boolean> {
  const { error } = await supabase
    .from("tasks")
    .delete()
    .eq("id", input.taskId)
    .eq("account_id", input.accountId);
  return !error;
}