/**
 * Flow runner.
 *
 * The single entry point `dispatchInboundToFlows` is called by the
 * WhatsApp webhook on every inbound message *for an account that has
 * opted into the Flows beta*. It decides whether the message belongs
 * to an active conversation flow (advance it) or matches the entry
 * trigger of an active flow (start a new run) — and reports back to
 * the webhook so the webhook knows whether to also fire automations.
 *
 * Architecture in a sentence: the runner walks the customer through
 * a DB-stored node graph, suspending only at nodes that need
 * customer input. Each tap or text reply wakes it back up.
 *
 * What lives here vs elsewhere:
 *   - Pure decision logic (which button matched, where to advance to,
 *     when to fallback) — here.
 *   - DB shape (table reads/writes) — here.
 *   - Meta API calls — `meta-send.ts` (engineSendInteractive*).
 *   - Policy resolution (reprompt vs handoff vs end) — `fallback.ts`.
 *   - Type definitions — `types.ts`.
 *
 * Concurrency model:
 *   - Idempotency on `meta_message_id`: the runner refuses to advance
 *     an active run twice for the same Meta message — protects against
 *     Meta's retries.
 *   - Optimistic UPDATE with `current_node_key` precondition: two
 *     simultaneous taps for the same run collide at the DB layer; the
 *     second is a no-op.
 *   - Partial unique index `idx_one_active_run_per_contact`: two
 *     simultaneous starts for the same contact collide; the second
 *     INSERT raises 23505 and the runner catches & exits.
 */

import { supabaseAdmin } from "./admin-client";
import {
  createFormSession,
  type FormSessionRow,
} from "./form-sessions";
import {
  engineSendInteractiveButtons,
  engineSendInteractiveList,
  engineSendMedia,
  engineSendVoice,
  engineSendText,
} from "./meta-send";
import { decideFallback, resolveFallbackPolicy } from "./fallback";
import { addContactTagAndDispatch } from "@/lib/contacts/tag-events";
import { removeContactTag } from "@/lib/contacts/tag-write";
import { loadAiConfig } from "@/lib/ai/config";
import { generateReply } from "@/lib/ai/generate";
import { logAiUsage } from "@/lib/ai/usage";
import { createPixBilling } from "@/lib/payments/abacatepay";
import {
  type AiChatNodeConfig,
  type CollectInputNodeConfig,
  type ConditionNodeConfig,
  type DispatchInboundInput,
  type DispatchInboundResult,
  type FlowNodeRow,
  type FlowRow,
  type FlowRunRow,
  type ParsedInbound,
  type SendButtonsNodeConfig,
  type SendListNodeConfig,
  type SendMediaNodeConfig,
  type SendVoiceNodeConfig,
  type SendMessageNodeConfig,
  type SetTagNodeConfig,
  type StartNodeConfig,
  type KeywordTriggerConfig,
  type AbSplitNodeConfig,
  type MetaFlowNodeConfig,
} from "./types";

// ============================================================
// Pure helpers — extracted so engine.test.ts can exercise them
// without a Supabase / Meta mock.
// ============================================================

/**
 * Given a node + the customer's reply_id, return the next_node_key
 * to advance to, or `null` if no option matches.
 */
export function matchReplyId(
  node: { node_type: string; config: Record<string, unknown> },
  reply_id: string,
): string | null {
  if (node.node_type === "send_buttons") {
    const cfg = node.config as unknown as SendButtonsNodeConfig;
    const hit = cfg.buttons?.find((b) => b.reply_id === reply_id);
    return hit?.next_node_key ?? null;
  }
  if (node.node_type === "send_list") {
    const cfg = node.config as unknown as SendListNodeConfig;
    for (const section of cfg.sections ?? []) {
      const hit = section.rows?.find((r) => r.reply_id === reply_id);
      if (hit) return hit.next_node_key;
    }
    return null;
  }
  return null;
}

function normalizeOptionComparison(str: string): string {
  return str
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[\uFE0F\u20E3]/g, "")
    .toLowerCase()
    .trim();
}

const ORDINAL_MAP: Record<string, number> = {
  primeiro: 0,
  primeira: 0,
  segundo: 1,
  segunda: 1,
  terceiro: 2,
  terceira: 2,
  quarto: 3,
  quarta: 3,
  quinto: 4,
  quinta: 4,
  sexto: 5,
  sexta: 5,
};

/**
 * Match a raw text reply against a buttons or list node.
 * Supports:
 *   1. 1-based digit index (e.g. "1", "1.", "1️⃣", "#1", "opcao 1", "primeiro")
 *   2. Exact, case-insensitive, accent-insensitive or partial title match
 *   3. Direct reply_id match
 * Enables seamless flow navigation on non-official WhatsApp connectors (WAHA)
 * and clients without native interactive button rendering.
 */
export function matchTextToOption(
  node: { node_type: string; config: Record<string, unknown> },
  rawText: string,
): string | null {
  const text = rawText.trim().toLowerCase();
  if (!text) return null;

  const deEmojified = rawText.replace(/[\uFE0F\u20E3]/g, "").trim().toLowerCase();
  const digitMatch = deEmojified.match(/^(?:opcao|opção|número|numero|item|#)?\s*(\d+)/i);
  let selectedIndex = digitMatch ? parseInt(digitMatch[1], 10) - 1 : -1;

  if (selectedIndex < 0) {
    const firstWord = deEmojified.split(/\s+/)[0];
    if (firstWord in ORDINAL_MAP) {
      selectedIndex = ORDINAL_MAP[firstWord];
    }
  }

  const normText = normalizeOptionComparison(rawText);

  if (node.node_type === "send_buttons") {
    const cfg = node.config as unknown as SendButtonsNodeConfig;
    if (!cfg.buttons?.length) return null;

    if (selectedIndex >= 0 && selectedIndex < cfg.buttons.length) {
      return cfg.buttons[selectedIndex].next_node_key ?? null;
    }

    for (const b of cfg.buttons) {
      const title = (b.title || "").trim().toLowerCase();
      const normTitle = normalizeOptionComparison(b.title || "");
      if (
        title === text ||
        text.includes(title) ||
        title.includes(text) ||
        normTitle === normText ||
        (normText.length >= 3 && normTitle.includes(normText)) ||
        (normTitle.length >= 3 && normText.includes(normTitle))
      ) {
        return b.next_node_key ?? null;
      }
      if (b.reply_id && b.reply_id.toLowerCase() === text) {
        return b.next_node_key ?? null;
      }
    }
  }

  if (node.node_type === "send_list") {
    const cfg = node.config as unknown as SendListNodeConfig;
    if (!cfg.sections?.length) return null;

    const allRows = cfg.sections.flatMap((s) => s.rows || []);

    if (selectedIndex >= 0 && selectedIndex < allRows.length) {
      return allRows[selectedIndex].next_node_key ?? null;
    }

    for (const r of allRows) {
      const title = (r.title || "").trim().toLowerCase();
      const normTitle = normalizeOptionComparison(r.title || "");
      if (
        title === text ||
        text.includes(title) ||
        title.includes(text) ||
        normTitle === normText ||
        (normText.length >= 3 && normTitle.includes(normText)) ||
        (normTitle.length >= 3 && normText.includes(normTitle))
      ) {
        return r.next_node_key ?? null;
      }
      if (r.reply_id && r.reply_id.toLowerCase() === text) {
        return r.next_node_key ?? null;
      }
    }
  }

  return null;
}

/**
 * Case-insensitive contains/exact match against a list of keywords.
 * Used by the trigger evaluator. Stable enough that the v3 builder
 * UI can preview matches by passing canned strings.
 */
export function matchesKeywordTrigger(
  text: string,
  cfg: KeywordTriggerConfig,
): boolean {
  if (!text || !cfg.keywords?.length) return false;
  const matchType = cfg.match_type ?? "contains";
  const haystack = cfg.case_sensitive ? text : text.toLowerCase();
  for (const raw of cfg.keywords) {
    if (!raw) continue;
    const needle = cfg.case_sensitive ? raw : raw.toLowerCase();
    if (matchType === "exact" ? haystack === needle : haystack.includes(needle)) {
      return true;
    }
  }
  return false;
}

/**
 * The strings an inbound message offers to a flow's *entry* trigger.
 *
 * Typed text offers itself. A button / list tap offers two: the visible
 * title — what the customer would have typed had the button not been
 * there — and the stable reply_id, because the automation engine's
 * `interactive_reply` trigger routes on the id, so an author moving a
 * menu into a flow reaches for the same value.
 *
 * Matching the id does mean a keyword that happens to be a substring of
 * an id can fire (ids are author-controlled slugs, defaulting to
 * `btn_1`). That is the same substring semantic keyword triggers
 * already have for typed text, and the alternative — ignoring the id —
 * silently breaks the author who keyed on it.
 */
export function entryTriggerTexts(message: ParsedInbound): string[] {
  if (message.kind === "text") return [message.text];
  return [...new Set([message.reply_title, message.reply_id])].filter(
    (v): v is string => Boolean(v && v.trim()),
  );
}

/** Nodes that advance to a next_node_key without waiting for input. */
export function isAutoAdvancing(node_type: string): boolean {
  return (
    node_type === "start" ||
    node_type === "send_message" ||
    node_type === "send_media" ||
    node_type === "send_voice" ||
    node_type === "condition" ||
    node_type === "set_tag" ||
    node_type === "embed" ||
    node_type === "set_variable" ||
    node_type === "wait_delay" ||
    node_type === "redirect" ||
    node_type === "code_script" ||
    node_type === "webhook" ||
    node_type === "http_fetch" ||
    node_type === "ai_chat" ||
    node_type === "crm_lead" ||
    node_type === "send_email" ||
    node_type === "google_sheets"
  );
}

/** Nodes that send a prompt and suspend awaiting a customer reply. */
export function isSuspending(node_type: string): boolean {
  return (
    node_type === "send_buttons" ||
    node_type === "send_list" ||
    node_type === "collect_input" ||
    node_type === "collect_number" ||
    node_type === "collect_email" ||
    node_type === "collect_phone" ||
    node_type === "collect_date" ||
    node_type === "rating" ||
    node_type === "collect_file" ||
    node_type === "payment" ||
    node_type === "meta_flow"
  );
}

/** Nodes that end the run. */
export function isTerminal(node_type: string): boolean {
  return node_type === "handoff" || node_type === "end";
}

/**
 * Evaluate a `condition` node's predicate against the current run
 * state. Exported pure for unit testing — the engine wraps it with a
 * DB lookup for `tag` / `contact_field` subjects.
 */
export function evaluateConditionPredicate(args: {
  operator: ConditionNodeConfig["operator"];
  /**
   * Resolved value of the subject. `undefined` means the subject is
   * absent (no var with that key / no such tag / contact field is
   * null). Pure function: caller does the DB lookup.
   */
  subjectValue: string | undefined;
  /** The configured comparison value, when applicable. */
  configValue: string | undefined;
}): boolean {
  switch (args.operator) {
    case "present":
      return args.subjectValue !== undefined && args.subjectValue !== "";
    case "absent":
      return args.subjectValue === undefined || args.subjectValue === "";
    case "equals":
      if (args.subjectValue === undefined) return false;
      return args.subjectValue === (args.configValue ?? "");
    case "contains":
      if (args.subjectValue === undefined) return false;
      return args.subjectValue.includes(args.configValue ?? "");
  }
}

// ============================================================
// DB I/O — wrapped in tiny helpers so the dispatch flow stays
// readable. Errors surface as thrown — the entry point catches.
// ============================================================

type AdminClient = ReturnType<typeof supabaseAdmin>;

async function loadActiveRunForContact(
  db: AdminClient,
  accountId: string,
  contactId: string,
): Promise<FlowRunRow | null> {
  // The partial unique index `idx_one_active_run_per_contact` was
  // rebuilt in migration 017 over `(account_id, contact_id)` — so
  // "two active runs for one contact in one account" is impossible
  // by design. But a future migration glitch or manual SQL could
  // create one, and .maybeSingle() throws on >1 row — which would
  // kill dispatch for that contact's webhook entirely. .limit(1) is
  // forgiving: pick the newest, let the cron sweep clean up the
  // stale one.
  const { data, error } = await db
    .from("flow_runs")
    .select("*")
    .eq("account_id", accountId)
    .eq("contact_id", contactId)
    .eq("status", "active")
    .order("started_at", { ascending: false })
    .limit(1);
  if (error) {
    console.error("[flows] loadActiveRunForContact error:", error.message);
    return null;
  }
  const rows = (data as FlowRunRow[] | null) ?? [];
  return rows[0] ?? null;
}

async function loadFlow(
  db: AdminClient,
  flowId: string,
): Promise<FlowRow | null> {
  const { data, error } = await db
    .from("flows")
    .select("*")
    .eq("id", flowId)
    .maybeSingle();
  if (error) {
    console.error("[flows] loadFlow error:", error.message);
    return null;
  }
  return (data as FlowRow | null) ?? null;
}

/**
 * Load every node of a flow in one round trip and key them by
 * `node_key`. The advance loop is then in-memory — a 5-node
 * auto-advancing chain costs one SELECT, not five.
 *
 * Returns an empty map on error so the caller can still dispatch
 * cleanly (every subsequent .get() returns undefined → the run
 * fails with node_not_found, same as the old per-node lookup).
 */
async function loadAllNodes(
  db: AdminClient,
  flowId: string,
): Promise<Map<string, FlowNodeRow>> {
  const { data, error } = await db
    .from("flow_nodes")
    .select("*")
    .eq("flow_id", flowId);
  if (error) {
    console.error("[flows] loadAllNodes error:", error.message);
    return new Map();
  }
  const map = new Map<string, FlowNodeRow>();
  for (const row of (data ?? []) as FlowNodeRow[]) {
    map.set(row.node_key, row);
  }
  return map;
}

async function logEvent(
  db: AdminClient,
  flowRunId: string,
  event_type:
    | "started"
    | "node_entered"
    | "message_sent"
    | "reply_received"
    | "fallback_fired"
    | "handoff"
    | "timeout"
    | "error"
    | "completed",
  node_key: string | null,
  payload: Record<string, unknown> = {},
): Promise<void> {
  const { error } = await db.from("flow_run_events").insert({
    flow_run_id: flowRunId,
    event_type,
    node_key,
    payload,
  });
  if (error) {
    // Logging failure is non-fatal — surface but don't throw.
    console.error("[flows] logEvent error:", error.message);
  }
}

/**
 * Idempotency check — has a `reply_received` event with this Meta
 * message_id already been recorded for any of the contact's flow
 * runs? If yes, the inbound is a duplicate (Meta retry) and we
 * exit without re-advancing.
 *
 * Implementation note: scoped to runs belonging to this user/contact
 * so the lookup is cheap (the index on flow_run_events(flow_run_id,
 * event_type) plus the small set of runs per contact).
 */
async function isDuplicateInbound(
  db: AdminClient,
  accountId: string,
  contactId: string,
  metaMessageId: string,
): Promise<boolean> {
  // Fetch ALL run ids for this contact in this account (active +
  // historical). Bounded by how many flows the customer has been
  // through — small.
  const { data: runs } = await db
    .from("flow_runs")
    .select("id")
    .eq("account_id", accountId)
    .eq("contact_id", contactId);
  if (!runs?.length) return false;
  const runIds = runs.map((r) => (r as { id: string }).id);

  const { count } = await db
    .from("flow_run_events")
    .select("id", { count: "exact", head: true })
    .in("flow_run_id", runIds)
    .eq("event_type", "reply_received")
    .filter("payload->>meta_message_id", "eq", metaMessageId);
  return (count ?? 0) > 0;
}

async function findEntryFlow(
  db: AdminClient,
  accountId: string,
  message: ParsedInbound,
  isFirstInbound: boolean,
  channelId?: string | null,
): Promise<FlowRow | null> {
  // A tap used to be rejected outright here, on the reasoning that
  // interactive replies are responses to existing prompts. That holds
  // only while a prompt is outstanding — and this function runs solely
  // when the contact has NO active run, so there is nothing the tap
  // could be answering. What it actually blocked was issue #490: an
  // *automation* sends the buttons, the customer taps one, and the flow
  // whose keyword matches that button never starts. Retyping the label
  // by hand worked, which is the tell — same words, different envelope.
  const candidates = entryTriggerTexts(message);

  // Pull all active flows for this account. Active set is bounded
  // (the builder discourages double-trigger overlap; partial index
  // makes the lookup index-supported).
  const { data: flows, error } = await db
    .from("flows")
    .select("*")
    .eq("account_id", accountId)
    .eq("status", "active")
    .order("created_at", { ascending: true });
  if (error || !flows) return null;

  const typed = flows as FlowRow[];
  let bestFlow: FlowRow | null = null;
  let bestScore = -1;

  for (const flow of typed) {
    const triggerCfg = (flow.trigger_config as Record<string, any>) || {};
    // Channel matching: if the flow specifies a WhatsApp channel/instance, enforce matching channel
    const flowChannelId = triggerCfg.channel_id;
    if (flowChannelId && channelId && flowChannelId !== channelId) {
      continue;
    }
    const hasChannelAffinity = Boolean(flowChannelId && channelId && flowChannelId === channelId);

    if (flow.trigger_type === "keyword") {
      const cfg = flow.trigger_config as KeywordTriggerConfig;
      let matchedKind: "exact" | "contains" | null = null;
      for (const text of candidates) {
        if (!text || !cfg.keywords?.length) continue;
        const haystack = cfg.case_sensitive ? text.trim() : text.trim().toLowerCase();
        for (const raw of cfg.keywords) {
          if (!raw) continue;
          const needle = cfg.case_sensitive ? raw.trim() : raw.trim().toLowerCase();
          if (haystack === needle) {
            matchedKind = "exact";
            break;
          }
          if (cfg.match_type !== "exact" && haystack.includes(needle)) {
            matchedKind = matchedKind ?? "contains";
          }
        }
        if (matchedKind === "exact") break;
      }

      if (matchedKind) {
        // Base score: exact (100) vs contains (50) + channel affinity bonus (20)
        const score = (matchedKind === "exact" ? 100 : 50) + (hasChannelAffinity ? 20 : 0);
        if (score > bestScore) {
          bestScore = score;
          bestFlow = flow;
        }
      }
    } else if (flow.trigger_type === "first_inbound_message" && isFirstInbound) {
      const score = 10 + (hasChannelAffinity ? 20 : 0);
      if (score > bestScore) {
        bestScore = score;
        bestFlow = flow;
      }
    }
    // 'manual' triggers do not auto-start from inbound messages.
  }
  return bestFlow;
}

/**
 * Sync flow run variables and contact information into the linked CRM Pipeline.
 * Creates or updates a Deal card in the specified pipeline and stage.
 */
async function syncFlowRunToPipelineDeal(
  db: AdminClient,
  run: FlowRunRow,
  specificConfig?: {
    pipeline_id?: string;
    stage_id?: string;
    deal_title?: string;
    value?: number;
  },
): Promise<void> {
  try {
    if (!run.contact_id) return;

    // 1. Fetch flow to inspect trigger_config (linked pipeline and stage)
    const { data: flow } = await db
      .from("flows")
      .select("id, name, trigger_config")
      .eq("id", run.flow_id)
      .maybeSingle();

    const triggerCfg = (flow?.trigger_config as Record<string, any>) || {};
    // The toggle is explicit: legacy flows and the builder default to true.
    // This prevents a flow linked to a pipeline from silently skipping CRM
    // persistence while still allowing intentional chat-only flows.
    if (triggerCfg.auto_create_deal === false && !specificConfig) return;
    let targetPipelineId = specificConfig?.pipeline_id || triggerCfg.pipeline_id;
    let targetStageId = specificConfig?.stage_id || triggerCfg.stage_id;

    // If no pipeline configured on flow or node, fallback to account's first/default pipeline
    if (!targetPipelineId) {
      const { data: firstPipe } = await db
        .from("pipelines")
        .select("id")
        .eq("account_id", run.account_id)
        .order("created_at", { ascending: true })
        .limit(1)
        .maybeSingle();
      targetPipelineId = firstPipe?.id;
    }

    if (!targetPipelineId) return;

    // 2. Fetch contact info
    const { data: contact } = await db
      .from("contacts")
      .select("id, name, phone, email, company")
      .eq("id", run.contact_id)
      .maybeSingle();

    // 3. Ensure captured email or name from vars are saved to contacts if not already
    const emailVar = (run.vars?.email || run.vars?.["e-mail"] || run.vars?.lead_email) as string | undefined;
    const nameVar = (run.vars?.name || run.vars?.nome || run.vars?.lead_name) as string | undefined;
    const companyVar = (run.vars?.company || run.vars?.empresa) as string | undefined;

    const contactUpdate: Record<string, string> = {};
    if (emailVar && typeof emailVar === "string" && emailVar.includes("@") && (!contact?.email || contact.email !== emailVar)) {
      contactUpdate.email = emailVar.trim();
    }
    if (nameVar && typeof nameVar === "string" && nameVar.trim().length >= 2 && (!contact?.name || contact.name === contact?.phone)) {
      contactUpdate.name = nameVar.trim();
    }
    if (companyVar && typeof companyVar === "string" && companyVar.trim().length >= 2 && !contact?.company) {
      contactUpdate.company = companyVar.trim();
    }
    if (Object.keys(contactUpdate).length > 0) {
      await db.from("contacts").update(contactUpdate).eq("id", run.contact_id);
    }

    // 4. Check if an open deal already exists for this contact in this pipeline (deduplicate)
    const { data: existingDeal, error: existingDealError } = await db
      .from("deals")
      .select("id")
      .eq("account_id", run.account_id)
      .eq("contact_id", run.contact_id)
      .eq("pipeline_id", targetPipelineId)
      .eq("status", "open")
      .maybeSingle();

    if (existingDealError) {
      console.error("[flows] failed to inspect pipeline deal:", existingDealError.message);
      return;
    }

    if (existingDeal) {
      // Deal already exists for this contact in this pipeline — update notes with latest vars
      const notesParts = Object.entries(run.vars || {})
        .filter(([k]) => !k.startsWith("_"))
        .map(([k, v]) => `${k}: ${v}`);
      if (notesParts.length > 0) {
        const { error: updateError } = await db
          .from("deals")
          .update({
            notes: `Variáveis do funil "${flow?.name || "WhatsApp"}":\n` + notesParts.join("\n"),
          })
          .eq("id", existingDeal.id);
        if (updateError) console.error("[flows] failed to update pipeline deal:", updateError.message);
      }
      return;
    }

    // 5. Resolve stage if needed
    if (!targetStageId) {
      const { data: firstStage } = await db
        .from("pipeline_stages")
        .select("id")
        .eq("pipeline_id", targetPipelineId)
        .order("position", { ascending: true })
        .limit(1)
        .maybeSingle();
      targetStageId = firstStage?.id;
    }

    if (!targetStageId) return;

    // 6. Title and notes
    const contactName = nameVar?.trim() || contact?.name || contact?.phone || "Novo Lead";
    const dealTitle = specificConfig?.deal_title
      ? interpolateVars(specificConfig.deal_title, run.vars)
      : `Lead: ${contactName}`;

    const notesParts = Object.entries(run.vars || {})
      .filter(([k]) => !k.startsWith("_"))
      .map(([k, v]) => `${k}: ${v}`);

    const notes = notesParts.length > 0
      ? `Lead gerado pelo Funil "${flow?.name || "WhatsApp"}":\n` + notesParts.join("\n")
      : `Lead gerado pelo funil ${flow?.name || "WhatsApp"}`;

    // 7. Insert deal (create card in pipeline)
    const { error: insertError } = await db.from("deals").insert({
      account_id: run.account_id,
      user_id: run.user_id,
      pipeline_id: targetPipelineId,
      stage_id: targetStageId,
      contact_id: run.contact_id,
      title: dealTitle,
      value: specificConfig?.value ?? 0,
      currency: "BRL",
      origin: `Funil: ${flow?.name || "WhatsApp"}`,
      status: "open",
      notes,
    });
    if (insertError) {
      console.error("[flows] failed to create pipeline deal:", insertError.message);
    }
  } catch (dealErr) {
    console.error("[flows] syncFlowRunToPipelineDeal error:", dealErr);
  }
}

// ============================================================
// Node executors — each handles ONE node type. send_buttons and
// send_list also persist `last_prompt_message_id` so the inbox
// thread can quote the prompt the customer is replying to.
// ============================================================

async function sendButtonsAndSuspend(
  db: AdminClient,
  run: FlowRunRow,
  node: FlowNodeRow,
): Promise<{ outcome: "advanced"; node_key: string }> {
  const cfg = node.config as unknown as SendButtonsNodeConfig;
  // Every customer-visible string is interpolated against run.vars —
  // same treatment send_message / collect_input already get (#553).
  // `reply_id` is deliberately NOT interpolated: it is the routing key
  // matchReplyId compares the tapped button against, so it must reach
  // Meta byte-for-byte as authored. Interpolation can push a title past
  // Meta's 20-char cap; meta-api's validator throws a descriptive error
  // and the caller logs it — we never truncate silently.
  const { whatsapp_message_id } = await engineSendInteractiveButtons({
    accountId: run.account_id,
    userId: run.user_id,
    conversationId: run.conversation_id!,
    contactId: run.contact_id!,
    bodyText: interpolateVars(cfg.text, run.vars),
    headerText: interpolateOptionalVars(cfg.header_text, run.vars),
    footerText: interpolateOptionalVars(cfg.footer_text, run.vars),
    buttons: cfg.buttons.map((b) => ({
      id: b.reply_id,
      title: interpolateVars(b.title, run.vars),
    })),
  });
  await logEvent(db, run.id, "message_sent", node.node_key, {
    node_type: "send_buttons",
    whatsapp_message_id,
  });
  // Look up our internal message id so we can stash it on the run.
  // Cheap — indexed on `messages.message_id`.
  const { data: msg } = await db
    .from("messages")
    .select("id")
    .eq("message_id", whatsapp_message_id)
    .maybeSingle();
  await db
    .from("flow_runs")
    .update({
      last_prompt_message_id: (msg as { id: string } | null)?.id ?? null,
    })
    .eq("id", run.id);
  return { outcome: "advanced", node_key: node.node_key };
}

async function sendListAndSuspend(
  db: AdminClient,
  run: FlowRunRow,
  node: FlowNodeRow,
): Promise<{ outcome: "advanced"; node_key: string }> {
  const cfg = node.config as unknown as SendListNodeConfig;
  // See sendButtonsAndSuspend — interpolate every visible string,
  // never the row `reply_id`.
  const { whatsapp_message_id } = await engineSendInteractiveList({
    accountId: run.account_id,
    userId: run.user_id,
    conversationId: run.conversation_id!,
    contactId: run.contact_id!,
    bodyText: interpolateVars(cfg.text, run.vars),
    buttonLabel: interpolateVars(cfg.button_label, run.vars),
    headerText: interpolateOptionalVars(cfg.header_text, run.vars),
    footerText: interpolateOptionalVars(cfg.footer_text, run.vars),
    sections: cfg.sections.map((s) => ({
      title: interpolateOptionalVars(s.title, run.vars),
      rows: s.rows.map((r) => ({
        id: r.reply_id,
        title: interpolateVars(r.title, run.vars),
        description: interpolateOptionalVars(r.description, run.vars),
      })),
    })),
  });
  await logEvent(db, run.id, "message_sent", node.node_key, {
    node_type: "send_list",
    whatsapp_message_id,
  });
  const { data: msg } = await db
    .from("messages")
    .select("id")
    .eq("message_id", whatsapp_message_id)
    .maybeSingle();
  await db
    .from("flow_runs")
    .update({
      last_prompt_message_id: (msg as { id: string } | null)?.id ?? null,
    })
    .eq("id", run.id);
  return { outcome: "advanced", node_key: node.node_key };
}

async function executeHandoff(
  db: AdminClient,
  run: FlowRunRow,
  node: FlowNodeRow,
): Promise<void> {
  const cfg = node.config as { assign_to?: string; note?: string; completion_message?: string };
  const convUpdate: Record<string, unknown> = {
    status: "pending",
    updated_at: new Date().toISOString(),
  };
  if (cfg.assign_to) convUpdate.assigned_agent_id = cfg.assign_to;
  if (run.conversation_id) {
    await db
      .from("conversations")
      .update(convUpdate)
      .eq("id", run.conversation_id);
  }
  await logEvent(db, run.id, "handoff", node.node_key, {
    note: cfg.note ?? null,
    assigned_to: cfg.assign_to ?? null,
  });
  await endRun(db, run.id, "handed_off", "handoff_node");
}

async function sendCompletionMessage(
  run: FlowRunRow,
  node: FlowNodeRow,
  fallback: string,
): Promise<void> {
  if (!run.conversation_id || !run.contact_id) return;
  const cfg = node.config as { completion_message?: string };
  await engineSendText({
    accountId: run.account_id,
    userId: run.user_id,
    conversationId: run.conversation_id,
    contactId: run.contact_id,
    text: interpolateVars(cfg.completion_message?.trim() || fallback, run.vars),
  });
}

/**
 * Resolve a condition node's subject value from DB / run state, then
 * call the pure `evaluateConditionPredicate`. Splits out so the
 * predicate itself stays unit-testable without a Supabase mock.
 *
 * Subject sources:
 *   - `var` → `flow_runs.vars[subject_key]` (captured by collect_input
 *     or http_fetch in v2).
 *   - `tag` → present iff `contact_tags(contact_id, tag_id)` exists.
 *     `subject_key` IS the tag UUID; the SELECT returns 1 row or 0.
 *   - `contact_field` → one of name/email/phone/company on `contacts`.
 */
async function evaluateConditionNode(
  db: AdminClient,
  run: FlowRunRow,
  cfg: ConditionNodeConfig,
): Promise<boolean> {
  let subjectValue: string | undefined;
  if (cfg.subject === "var") {
    const v = run.vars[cfg.subject_key];
    subjectValue = typeof v === "string" ? v : v === undefined ? undefined : String(v);
  } else if (cfg.subject === "tag") {
    const { count } = await db
      .from("contact_tags")
      .select("contact_id", { count: "exact", head: true })
      .eq("contact_id", run.contact_id!)
      .eq("tag_id", cfg.subject_key);
    // For tags, "present" really is the only meaningful test — the
    // `present`/`absent` operators are the natural fit. equals/contains
    // against a tag UUID would still work mechanically (compare its
    // existence to the value).
    subjectValue = (count ?? 0) > 0 ? cfg.subject_key : undefined;
  } else {
    const ALLOWED = ["name", "email", "phone", "company"] as const;
    type AllowedField = (typeof ALLOWED)[number];
    if (!ALLOWED.includes(cfg.subject_key as AllowedField)) {
      throw new Error(`unsupported contact_field: ${cfg.subject_key}`);
    }
    const { data } = await db
      .from("contacts")
      .select(cfg.subject_key)
      .eq("id", run.contact_id!)
      .maybeSingle();
    const raw = (data as Record<string, unknown> | null)?.[cfg.subject_key];
    subjectValue = typeof raw === "string" && raw.length > 0 ? raw : undefined;
  }
  return evaluateConditionPredicate({
    operator: cfg.operator,
    subjectValue,
    configValue: cfg.value,
  });
}

/**
 * Tiny `{{vars.foo}}` interpolation. Used by send_message + collect_input
 * prompt text so a captured `name` can show up in the next prompt
 * ("Thanks {{vars.name}}, what's your email?"). Missing vars render as
 * empty string — the same behavior as the automations engine.
 */
function interpolateVars(template: string, vars: Record<string, unknown>): string {
  if (!template) return "";
  return template.replace(/\{\{vars\.([a-zA-Z0-9_]+)\}\}/g, (_, key) => {
    const v = vars[key];
    return v === undefined || v === null ? "" : String(v);
  });
}

/**
 * `interpolateVars` for optional config fields (header_text, footer_text,
 * list section titles, row descriptions). An absent field stays absent
 * — `interpolateVars(undefined)` would return "" and meta-api treats
 * header/footer/description by truthiness, so "" is harmless there, but
 * keeping `undefined` means the payload we log and send matches what
 * the author configured rather than sprouting empty strings.
 */
function interpolateOptionalVars(
  template: string | undefined,
  vars: Record<string, unknown>,
): string | undefined {
  return template === undefined || template === null
    ? undefined
    : interpolateVars(template, vars);
}

async function endRun(
  db: AdminClient,
  runId: string,
  status: "completed" | "handed_off" | "timed_out" | "failed",
  reason: string,
): Promise<void> {
  await db
    .from("flow_runs")
    .update({
      status,
      ended_at: new Date().toISOString(),
      end_reason: reason,
    })
    .eq("id", runId);
}

// ============================================================
// The synchronous advance loop. Walks through auto-advance nodes
// until it hits one that suspends (send_buttons/send_list) or
// terminates (handoff/end). Each suspending node persists the
// new current_node_key before returning.
// ============================================================

async function advanceFromNodeKey(
  db: AdminClient,
  run: FlowRunRow,
  startNodeKey: string,
  nodes: Map<string, FlowNodeRow>,
  suppressCompletionMessage = false,
): Promise<{ outcome: "advanced" | "completed" | "handed_off" }> {
  let currentKey: string | null = startNodeKey;
  // Defensive cap — if a flow has a cycle (which the validator
  // SHOULD catch but doesn't yet in v1), we bail rather than loop.
  for (let safety = 0; safety < 64; safety += 1) {
    if (!currentKey) {
      await logEvent(db, run.id, "error", null, {
        reason: "next_node_key was null mid-advance",
      });
      await endRun(db, run.id, "failed", "missing_next_node");
      return { outcome: "completed" };
    }
    const node: FlowNodeRow | null = nodes.get(currentKey) ?? null;
    if (!node) {
      await logEvent(db, run.id, "error", currentKey, {
        reason: "node_not_found",
      });
      await endRun(db, run.id, "failed", "node_not_found");
      return { outcome: "completed" };
    }
    await logEvent(db, run.id, "node_entered", node.node_key, {
      node_type: node.node_type,
    });

    if (node.node_type === "start") {
      currentKey = (node.config as unknown as StartNodeConfig).next_node_key;
      continue;
    }
    if (node.node_type === "send_message") {
      const cfg = node.config as unknown as SendMessageNodeConfig;
      try {
        const { whatsapp_message_id } = await engineSendText({
          accountId: run.account_id,
    userId: run.user_id,
          conversationId: run.conversation_id!,
          contactId: run.contact_id!,
          text: interpolateVars(cfg.text, run.vars),
        });
        await logEvent(db, run.id, "message_sent", node.node_key, {
          node_type: "send_message",
          whatsapp_message_id,
        });
      } catch (err) {
        await logEvent(db, run.id, "error", node.node_key, {
          reason: "send_text_failed",
          detail: err instanceof Error ? err.message : String(err),
        });
        await endRun(db, run.id, "failed", "send_text_failed");
        return { outcome: "completed" };
      }
      currentKey = cfg.next_node_key;
      continue;
    }
    if (node.node_type === "send_media") {
      const cfg = node.config as unknown as SendMediaNodeConfig;
      try {
        const { whatsapp_message_id } = await engineSendMedia({
          accountId: run.account_id,
    userId: run.user_id,
          conversationId: run.conversation_id!,
          contactId: run.contact_id!,
          kind: cfg.media_type,
          link: cfg.media_url,
          caption: cfg.caption
            ? interpolateVars(cfg.caption, run.vars)
            : undefined,
          filename: cfg.filename,
        });
        await logEvent(db, run.id, "message_sent", node.node_key, {
          node_type: "send_media",
          media_type: cfg.media_type,
          whatsapp_message_id,
        });
      } catch (err) {
        await logEvent(db, run.id, "error", node.node_key, {
          reason: "send_media_failed",
          detail: err instanceof Error ? err.message : String(err),
        });
        await endRun(db, run.id, "failed", "send_media_failed");
        return { outcome: "completed" };
      }
      currentKey = cfg.next_node_key;
      continue;
    }
    if (node.node_type === "send_voice") {
      const cfg = node.config as unknown as SendVoiceNodeConfig;
      try {
        const result = await engineSendVoice({ accountId: run.account_id, userId: run.user_id, conversationId: run.conversation_id!, contactId: run.contact_id!, text: interpolateVars(cfg.text, run.vars), voiceProfileId: cfg.voice_profile_id, speed: cfg.speed });
        await logEvent(db, run.id, "message_sent", node.node_key, { node_type: "send_voice", whatsapp_message_id: result.whatsapp_message_id });
      } catch (err) {
        await logEvent(db, run.id, "error", node.node_key, { reason: "send_voice_failed", detail: err instanceof Error ? err.message : String(err) });
        await endRun(db, run.id, "failed", "send_voice_failed");
        return { outcome: "completed" };
      }
      currentKey = cfg.next_node_key;
      continue;
    }
    if (node.node_type === "payment") {
      const cfg = node.config as { text?: string; amount?: number; currency?: string; payment_link_url?: string; var_key?: string; next_node_key?: string };
      try {
        const amountCents = Math.round(Number(cfg.amount ?? 0) * 100);
        const { data: contact } = await db.from("contacts").select("name,email,phone").eq("id", run.contact_id!).maybeSingle();
        const billing = cfg.payment_link_url
          ? { checkoutUrl: interpolateVars(cfg.payment_link_url, run.vars), qrCodeText: null, qrCodeUrl: null, providerBillingId: null, status: "PENDING" }
          : await createPixBilling({
              amountCents,
              description: interpolateVars(cfg.text || "Pagamento", run.vars).slice(0, 120),
              customer: contact ? { name: contact.name, email: contact.email, cellphone: contact.phone } : undefined,
              metadata: { account_id: run.account_id, flow_run_id: run.id, contact_id: run.contact_id ?? "" },
            });
        if (billing.providerBillingId) {
          await db.from("pix_payments").insert({
            account_id: run.account_id,
            flow_run_id: run.id,
            contact_id: run.contact_id,
            provider: "abacatepay",
            provider_billing_id: billing.providerBillingId,
            status: billing.status,
            amount_cents: amountCents,
            currency: "BRL",
            checkout_url: billing.checkoutUrl,
            qr_code_text: billing.qrCodeText,
            qr_code_url: billing.qrCodeUrl,
            metadata: { node_key: node.node_key },
          });
        }
        const paymentText = [
          interpolateVars(cfg.text || "Para continuar, realize o pagamento via PIX:", run.vars),
          billing.qrCodeText ? `\nPIX copia e cola:\n${billing.qrCodeText}` : "",
          billing.checkoutUrl ? `\nLink para pagamento: ${billing.checkoutUrl}` : "",
          "\nAssim que o pagamento for confirmado, eu continuo seu atendimento automaticamente.",
        ].join("");
        await engineSendText({ accountId: run.account_id, userId: run.user_id, conversationId: run.conversation_id!, contactId: run.contact_id!, text: paymentText });
      } catch (err) {
        await logEvent(db, run.id, "error", node.node_key, { reason: "payment_creation_failed", detail: err instanceof Error ? err.message : String(err) });
        await endRun(db, run.id, "failed", "payment_creation_failed");
        return { outcome: "completed" };
      }
      const advanced = await advanceCurrentNodeKey(db, run.id, run.current_node_key, node.node_key);
      if (!advanced) await logEvent(db, run.id, "error", node.node_key, { reason: "lost_race_during_payment" });
      return { outcome: "advanced" };
    }
    if (
      node.node_type === "collect_input" ||
      node.node_type.startsWith("collect_") ||
      node.node_type === "rating"
    ) {
      // Send the prompt and suspend. Customer's next TEXT reply will
      // wake us up via handleReplyForActiveRun's collect_input branch.
      const cfg = node.config as unknown as CollectInputNodeConfig;
      const prompt = cfg.prompt_text || (node.config as any).text || "Por favor, responda para continuar:";
      try {
        const { whatsapp_message_id } = await engineSendText({
          accountId: run.account_id,
          userId: run.user_id,
          conversationId: run.conversation_id!,
          contactId: run.contact_id!,
          text: interpolateVars(prompt, run.vars),
        });
        await logEvent(db, run.id, "message_sent", node.node_key, {
          node_type: node.node_type,
          whatsapp_message_id,
        });
        const { data: msg } = await db
          .from("messages")
          .select("id")
          .eq("message_id", whatsapp_message_id)
          .maybeSingle();
        await db
          .from("flow_runs")
          .update({
            last_prompt_message_id: (msg as { id: string } | null)?.id ?? null,
          })
          .eq("id", run.id);
      } catch (err) {
        await logEvent(db, run.id, "error", node.node_key, {
          reason: "collect_input_prompt_failed",
          detail: err instanceof Error ? err.message : String(err),
        });
        await endRun(db, run.id, "failed", "collect_input_prompt_failed");
        return { outcome: "completed" };
      }
      const advanced = await advanceCurrentNodeKey(
        db,
        run.id,
        run.current_node_key,
        node.node_key,
      );
      if (!advanced) {
        await logEvent(db, run.id, "error", node.node_key, {
          reason: "lost_race_during_advance",
        });
      }
      return { outcome: "advanced" };
    }
    if (node.node_type === "ai_chat") {
      const cfg = node.config as unknown as AiChatNodeConfig;
      const saveVar = cfg.save_to_var || "resposta_ia";
      const systemPrompt = interpolateVars(
        cfg.system_prompt || "Você é um assistente comercial atencioso e consultivo.",
        run.vars,
      );
      const rawUserPrompt = cfg.user_prompt || "{{last_user_message}}";
      const userPrompt = interpolateVars(rawUserPrompt, {
        ...run.vars,
        last_user_message: run.vars.last_user_message || (run.vars.text ?? ""),
      });

      try {
        const aiConfig = await loadAiConfig(db as any, run.account_id);
        if (aiConfig) {
          const requestedModel = cfg.model || "freellm";
          const isFreeLlm =
            requestedModel.startsWith("freellm") ||
            aiConfig.usePlatformCredits ||
            aiConfig.provider === "freellm";

          const provider = isFreeLlm ? "freellm" : aiConfig.provider;
          const endpointType = requestedModel === "freellm:responses"
            ? "responses"
            : requestedModel === "freellm:messages"
            ? "messages"
            : (aiConfig.freellmEndpointType || "chat_completions");

          const effectiveModel = isFreeLlm ? "auto" : (cfg.model || aiConfig.model || "gpt-4o");

          const activeConfig = {
            ...aiConfig,
            provider,
            model: effectiveModel,
            freellmEndpointType: endpointType,
          };

          const reply = await generateReply({
            config: activeConfig,
            systemPrompt,
            messages: [{ role: "user", content: userPrompt }],
            toolContext: {
              accountId: run.account_id,
              conversationId: run.conversation_id ?? undefined,
              contactId: run.contact_id ?? undefined,
              userId: run.user_id ?? undefined,
            },
          });

          if (reply?.text) {
            run.vars = {
              ...run.vars,
              [saveVar]: reply.text,
            };
            await db
              .from("flow_runs")
              .update({ vars: run.vars })
              .eq("id", run.id);

            await logEvent(db, run.id, "node_entered", node.node_key, {
              node_type: "ai_chat",
              model: requestedModel,
              provider,
              save_to_var: saveVar,
            });

            if (reply.usage) {
              await logAiUsage(db as any, {
                accountId: run.account_id,
                conversationId: run.conversation_id,
                mode: "auto_reply",
                provider,
                model: effectiveModel,
                usage: reply.usage,
              });
            }
          }
        }
      } catch (err) {
        console.error("[flow_ai_chat] execution failed:", err);
        await logEvent(db, run.id, "error", node.node_key, {
          reason: "ai_chat_execution_failed",
          detail: err instanceof Error ? err.message : String(err),
        });
      }

      currentKey = cfg.next_node_key || "";
      continue;
    }
    if (
      node.node_type === "set_variable" ||
      node.node_type === "wait_delay" ||
      node.node_type === "redirect" ||
      node.node_type === "code_script" ||
      node.node_type === "webhook" ||
      node.node_type === "http_fetch" ||
      node.node_type === "crm_lead" ||
      node.node_type === "send_email" ||
      node.node_type === "google_sheets"
    ) {
      if (node.node_type === "set_variable") {
        const cfg = node.config as { var_key?: string; value?: string };
        if (cfg.var_key) {
          run.vars = {
            ...run.vars,
            [cfg.var_key]: interpolateVars(cfg.value ?? "", run.vars),
          };
          await db
            .from("flow_runs")
            .update({ vars: run.vars })
            .eq("id", run.id);
        }
      }
      if (node.node_type === "crm_lead") {
        await syncFlowRunToPipelineDeal(db, run, node.config as any);
      }
      currentKey = (node.config as { next_node_key?: string }).next_node_key || "";
      continue;
    }
    if (node.node_type === "embed") {
      const cfg = node.config as { url?: string; caption?: string; next_node_key?: string };
      if (cfg.url) {
        try {
          await engineSendText({
            accountId: run.account_id,
            userId: run.user_id,
            conversationId: run.conversation_id!,
            contactId: run.contact_id!,
            text: cfg.caption ? `${interpolateVars(cfg.caption, run.vars)}\n${cfg.url}` : cfg.url,
          });
        } catch {
          // non-fatal
        }
      }
      currentKey = cfg.next_node_key || "";
      continue;
    }
    if (node.node_type === "meta_flow") {
      const cfg = node.config as unknown as MetaFlowNodeConfig;
      let session: FormSessionRow;
      try {
        session = await createFormSession({
          accountId: run.account_id,
          flowId: run.flow_id,
          flowRunId: run.id,
          nodeKey: node.node_key,
          contactId: run.contact_id || undefined,
          conversationId: run.conversation_id || undefined,
          title: cfg.title || "Formulário de Atendimento",
          description: cfg.description || undefined,
          submitLabel: cfg.submit_label || "Enviar Informações",
          schema: cfg.fields || [],
          expiryHours: cfg.expiry_hours || 24,
        });
        const { data, error } = await db.from("flow_runs")
          .update({ current_node_key: node.node_key, waiting_form_session_id: session.id, last_prompt_message_id: null })
          .eq("id", run.id).eq("status", "active").select("id").maybeSingle();
        if (error || !data) throw new Error("Não foi possível vincular o formulário ao atendimento.", { cause: error });
      } catch (error) {
        console.error("[flows] Falha ao preparar formulário", run.id, error);
        await endRun(db, run.id, "failed", "meta_flow_session_failed");
        return { outcome: "completed" };
      }

      const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/+$/, "");
      const formUrl = `${siteUrl}/f/${session.token}`;
      const rawText = cfg.body_text || "Por favor, preencha o formulário abaixo para continuarmos:";
      const text = interpolateVars(rawText, run.vars);
      const cta = cfg.flow_cta || "Abrir Formulário";
      const fullText = `${text}\n\n${cta}\n${formUrl}`;

      try {
        const { whatsapp_message_id } = await engineSendText({
          accountId: run.account_id,
          userId: run.user_id,
          conversationId: run.conversation_id!,
          contactId: run.contact_id!,
          text: fullText,
        });
        await logEvent(db, run.id, "message_sent", node.node_key, {
          node_type: "meta_flow",
          flow_id: cfg.flow_id,
          whatsapp_message_id,
        });

        const { data: msg } = await db
          .from("messages")
          .select("id")
          .eq("message_id", whatsapp_message_id)
          .maybeSingle();

        await db
          .from("flow_runs")
          .update({
            last_prompt_message_id: (msg as { id: string } | null)?.id ?? null,
          })
          .eq("id", run.id)
          .eq("waiting_form_session_id", session.id);

        return { outcome: "advanced" };
      } catch (err) {
        await logEvent(db, run.id, "error", node.node_key, {
          reason: "meta_flow_send_failed",
          detail: err instanceof Error ? err.message : String(err),
        });
        await db.from("flow_form_sessions").update({ status: "expired" })
          .eq("id", session.id).eq("status", "pending");
        await endRun(db, run.id, "failed", "meta_flow_send_failed");
        return { outcome: "completed" };
      }
    }
    if (node.node_type === "ab_split") {
      const cfg = node.config as unknown as AbSplitNodeConfig;
      const split = typeof cfg.split_percentage === "number" ? cfg.split_percentage : 50;
      const roll = Math.random() * 100;
      const branch = roll < split ? "A" : "B";
      const nextKey = branch === "A" ? cfg.branch_a_next_node_key : cfg.branch_b_next_node_key;
      await logEvent(db, run.id, "node_entered", node.node_key, {
        node_type: "ab_split",
        branch_chosen: branch,
        split_percentage: split,
      });
      currentKey = nextKey || "";
      continue;
    }
    if (node.node_type === "condition") {
      const cfg = node.config as unknown as ConditionNodeConfig;
      let branch: "true" | "false";
      try {
        branch = (await evaluateConditionNode(db, run, cfg))
          ? "true"
          : "false";
      } catch (err) {
        await logEvent(db, run.id, "error", node.node_key, {
          reason: "condition_evaluation_failed",
          detail: err instanceof Error ? err.message : String(err),
        });
        await endRun(db, run.id, "failed", "condition_evaluation_failed");
        return { outcome: "completed" };
      }
      currentKey =
        branch === "true" ? cfg.true_next : cfg.false_next;
      await logEvent(db, run.id, "node_entered", node.node_key, {
        condition_result: branch,
        advancing_to: currentKey,
      });
      continue;
    }
    if (node.node_type === "set_tag") {
      const cfg = node.config as unknown as SetTagNodeConfig;
      try {
        if (cfg.mode === "add") {
          await addContactTagAndDispatch({
            db,
            accountId: run.account_id,
            contactId: run.contact_id!,
            tagId: cfg.tag_id,
            context: {
              conversation_id: run.conversation_id ?? undefined,
              vars: run.vars,
            },
          });
        } else {
          await removeContactTag(db, {
            accountId: run.account_id,
            contactId: run.contact_id!,
            tagId: cfg.tag_id,
          });
        }
      } catch (err) {
        // Non-fatal — log + advance. A tag-write failure shouldn't
        // strand the customer mid-flow.
        await logEvent(db, run.id, "error", node.node_key, {
          reason: "set_tag_failed",
          detail: err instanceof Error ? err.message : String(err),
        });
      }
      currentKey = cfg.next_node_key;
      continue;
    }
    if (node.node_type === "send_buttons") {
      // Same failure contract as send_message / send_media /
      // collect_input above: log + fail the run. Previously an
      // exception here (Meta error, or meta-api's length validation —
      // now reachable via interpolation, see sendButtonsAndSuspend)
      // escaped to dispatchInboundToFlows' catch, which only
      // console.error'd and left the run active + stuck on the prior
      // node with nothing in flow_run_events.
      try {
        await sendButtonsAndSuspend(db, run, node);
      } catch (err) {
        await logEvent(db, run.id, "error", node.node_key, {
          reason: "send_buttons_failed",
          detail: err instanceof Error ? err.message : String(err),
        });
        await endRun(db, run.id, "failed", "send_buttons_failed");
        return { outcome: "completed" };
      }
      // Persist the new current_node_key via optimistic UPDATE.
      const advanced = await advanceCurrentNodeKey(
        db,
        run.id,
        run.current_node_key,
        node.node_key,
      );
      if (!advanced) {
        await logEvent(db, run.id, "error", node.node_key, {
          reason: "lost_race_during_advance",
        });
      }
      return { outcome: "advanced" };
    }
    if (node.node_type === "send_list") {
      try {
        await sendListAndSuspend(db, run, node);
      } catch (err) {
        await logEvent(db, run.id, "error", node.node_key, {
          reason: "send_list_failed",
          detail: err instanceof Error ? err.message : String(err),
        });
        await endRun(db, run.id, "failed", "send_list_failed");
        return { outcome: "completed" };
      }
      const advanced = await advanceCurrentNodeKey(
        db,
        run.id,
        run.current_node_key,
        node.node_key,
      );
      if (!advanced) {
        await logEvent(db, run.id, "error", node.node_key, {
          reason: "lost_race_during_advance",
        });
      }
      return { outcome: "advanced" };
    }
    if (node.node_type === "handoff") {
      await syncFlowRunToPipelineDeal(db, run);
      if (!suppressCompletionMessage) {
        await sendCompletionMessage(
          run,
          node,
          "Obrigado por compartilhar seus dados! Nosso time foi notificado e dará continuidade ao seu atendimento em breve.",
        );
      }
      await executeHandoff(db, run, node);
      return { outcome: "handed_off" };
    }
    if (node.node_type === "end") {
      await syncFlowRunToPipelineDeal(db, run);
      if (!suppressCompletionMessage) {
        await sendCompletionMessage(
          run,
          node,
          "Obrigado por participar! Recebemos seus dados e, se houver uma recompensa ou material, ele será enviado conforme combinado. Até breve!",
        );
      }
      await logEvent(db, run.id, "completed", node.node_key);
      await endRun(db, run.id, "completed", "end_node");
      return { outcome: "completed" };
    }
    // Unknown node type — shouldn't happen given the CHECK constraint.
    await logEvent(db, run.id, "error", node.node_key, {
      reason: `unknown_node_type:${node.node_type}`,
    });
    await endRun(db, run.id, "failed", "unknown_node_type");
    return { outcome: "completed" };
  }
  // Safety break — log + fail.
  await logEvent(db, run.id, "error", currentKey, {
    reason: "advance_loop_safety_break",
  });
  await endRun(db, run.id, "failed", "advance_loop_overflow");
  return { outcome: "completed" };
}

/**
 * Optimistic UPDATE — only advance current_node_key when it matches
 * the value we read at the top of dispatch. If another webhook beat
 * us, the row's pointer has already moved and our UPDATE returns
 * zero rows; we treat that as a no-op and let the other run continue.
 */
async function advanceCurrentNodeKey(
  db: AdminClient,
  runId: string,
  expectedOldKey: string | null,
  newKey: string,
): Promise<boolean> {
  // PostgREST: when expectedOldKey is null we can't `.eq` (would match
  // any row); use `.is('current_node_key', null)` instead.
  let q = db
    .from("flow_runs")
    .update({
      current_node_key: newKey,
      last_advanced_at: new Date().toISOString(),
    })
    .eq("id", runId)
    .eq("status", "active");
  if (expectedOldKey === null) {
    q = q.is("current_node_key", null);
  } else {
    q = q.eq("current_node_key", expectedOldKey);
  }
  const { data, error } = await q.select("id");
  if (error) {
    console.error("[flows] advanceCurrentNodeKey error:", error.message);
    return false;
  }
  return Array.isArray(data) && data.length > 0;
}

// ============================================================
// Public entry point — the webhook calls this on every inbound.
// ============================================================

export async function dispatchInboundToFlows(
  input: DispatchInboundInput & { isFirstInboundMessage: boolean },
): Promise<DispatchInboundResult> {
  const db = supabaseAdmin();
  try {
    const activeRun = await loadActiveRunForContact(
      db,
      input.accountId,
      input.contactId,
    );

    // Idempotency — only matters if there's already a run for this
    // contact. For new runs, the partial unique index catches duplicate
    // starts at INSERT time.
    if (activeRun) {
      const dupe = await isDuplicateInbound(
        db,
        input.accountId,
        input.contactId,
        input.message.meta_message_id,
      );
      if (dupe) {
        return {
          consumed: true,
          flow_run_id: activeRun.id,
          outcome: "duplicate_inbound_ignored",
        };
      }
      // One SELECT for the whole flow's nodes — advance loop is now
      // in-memory. See loadAllNodes.
      const nodes = await loadAllNodes(db, activeRun.flow_id);
      return handleReplyForActiveRun(db, activeRun, input.message, nodes);
    }

    // Resolve channelId if omitted
    let channelId = input.channelId;
    if (!channelId && input.conversationId) {
      const { data: conv } = await db
        .from("conversations")
        .select("channel_id")
        .eq("id", input.conversationId)
        .maybeSingle();
      channelId = conv?.channel_id;
    }

    // No active run → look for a flow whose entry trigger matches.
    const flow = await findEntryFlow(
      db,
      input.accountId,
      input.message,
      input.isFirstInboundMessage,
      channelId,
    );
    if (!flow || !flow.entry_node_id) {
      return { consumed: false, outcome: "no_match" };
    }
    const nodes = await loadAllNodes(db, flow.id);
    return startNewRun(db, flow, input, nodes);
  } catch (err) {
    console.error(
      "[flows] dispatchInboundToFlows threw:",
      err instanceof Error ? err.message : err,
    );
    return { consumed: false, outcome: "no_match" };
  }
}

async function handleReplyForActiveRun(
  db: AdminClient,
  run: FlowRunRow,
  message: ParsedInbound,
  nodes: Map<string, FlowNodeRow>,
): Promise<DispatchInboundResult> {
  // Note: we intentionally do NOT persist the raw customer text. A
  // `collect_input` prompt that asks "what's your card number?" would
  // otherwise leave the PAN sitting in flow_run_events.payload forever,
  // visible to anyone with access to the runs viewer or the events
  // table. Length is enough for "did they actually reply?" debugging;
  // for the captured value itself, the `node_entered` event already
  // records `captured_key` + `captured_length` after the var is stored.
  await logEvent(db, run.id, "reply_received", run.current_node_key, {
    meta_message_id: message.meta_message_id,
    reply_kind: message.kind,
    reply_id: message.kind === "interactive_reply" ? message.reply_id : null,
    text_length: message.kind === "text" ? message.text.length : null,
  });

  if (!run.current_node_key) {
    // Defensive — a run with status='active' but no current node is
    // malformed. Fail the run rather than spin.
    await endRun(db, run.id, "failed", "active_run_missing_current_node");
    return {
      consumed: true,
      flow_run_id: run.id,
      outcome: "no_match",
    };
  }

  const currentNode = nodes.get(run.current_node_key) ?? null;
  if (!currentNode) {
    await endRun(db, run.id, "failed", "current_node_not_found");
    return { consumed: true, flow_run_id: run.id, outcome: "no_match" };
  }

  // Two ways a reply can advance:
  //   1. Interactive button/list tap on a send_buttons/send_list node.
  //   2. Text reply on a collect_input node — capture into vars.
  //
  // Everything else falls through to the fallback policy below.
  let matched: string | null = null;
  if (
    message.kind === "interactive_reply" &&
    (currentNode.node_type === "send_buttons" ||
      currentNode.node_type === "send_list")
  ) {
    matched = matchReplyId(currentNode, message.reply_id);
  } else if (
    message.kind === "text" &&
    (currentNode.node_type === "send_buttons" ||
      currentNode.node_type === "send_list")
  ) {
    matched = matchTextToOption(currentNode, message.text);
  } else if (
    message.kind === "text" &&
    (currentNode.node_type === "collect_input" ||
      currentNode.node_type.startsWith("collect_") ||
      currentNode.node_type === "rating" ||
      currentNode.node_type === "payment")
  ) {
    const cfg = currentNode.config as unknown as CollectInputNodeConfig;
    const captured = message.text.trim();
    if (captured.length > 0 && cfg.var_key) {
      // Persist captured value + reset reprompt count atomically.
      const newVars = { ...run.vars, [cfg.var_key]: captured };
      const { error: capErr } = await db
        .from("flow_runs")
        .update({
          vars: newVars,
          reprompt_count: 0,
        })
        .eq("id", run.id);
      if (!capErr) {
        // Mirror the UPDATE in-memory so downstream interpolation in
        // the advance loop sees the captured var without us having to
        // re-SELECT the whole row.
        run.vars = newVars;
        run.reprompt_count = 0;

        // Persist captured contact info (email, name, company) directly to contacts table
        if (run.contact_id) {
          const varLower = cfg.var_key.toLowerCase();
          const isEmail =
            currentNode.node_type === "collect_email" ||
            varLower === "email" ||
            varLower === "e-mail" ||
            varLower === "lead_email";
          const isName =
            varLower === "name" ||
            varLower === "nome" ||
            varLower === "lead_name";
          const isCompany =
            varLower === "company" ||
            varLower === "empresa";

          const contactPatch: Record<string, string> = {};
          if (isEmail && captured.includes("@") && captured.includes(".")) {
            contactPatch.email = captured;
          }
          if (isName && captured.length >= 2) {
            contactPatch.name = captured;
          }
          if (isCompany && captured.length >= 2) {
            contactPatch.company = captured;
          }
          if (Object.keys(contactPatch).length > 0) {
            await db
              .from("contacts")
              .update(contactPatch)
              .eq("id", run.contact_id);
          }
          if (isEmail || isName) {
            await syncFlowRunToPipelineDeal(db, run);
          }
        }

        await logEvent(db, run.id, "node_entered", currentNode.node_key, {
          captured_key: cfg.var_key,
          captured_length: captured.length,
        });
        matched = cfg.next_node_key;
      }
    }
  } else if (currentNode.node_type === "meta_flow") {
    if (!run.waiting_form_session_id) {
      return { consumed: true, flow_run_id: run.id, outcome: "fallback_fired" };
    }
    const { data: latestSession } = await db
      .from("flow_form_sessions")
      .select("token, status")
      .eq("id", run.waiting_form_session_id)
      .eq("flow_run_id", run.id)
      .eq("node_key", currentNode.node_key)
      .gt("expires_at", new Date().toISOString())
      .maybeSingle();

    if (latestSession && latestSession.status === "pending") {
      const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/+$/, "");
      const formUrl = `${siteUrl}/f/${latestSession.token}`;
      try {
        await engineSendText({
          accountId: run.account_id,
          userId: run.user_id,
          conversationId: run.conversation_id!,
          contactId: run.contact_id!,
          text: `Para continuar seu atendimento, por favor preencha o formulário no link abaixo:\n🔗 ${formUrl}`,
        });
      } catch {
        // non-fatal
      }
      return {
        consumed: true,
        flow_run_id: run.id,
        outcome: "fallback_fired",
      };
    }
    return { consumed: true, flow_run_id: run.id, outcome: "fallback_fired" };
  }

  if (matched) {
    // Reset reprompt count on a successful match. Skip the write when
    // already 0 — the collect_input capture branch above already
    // zeroed it, and interactive-reply matches against a fresh run
    // (post-prior-reset) are also already 0. The previous re-read of
    // the whole row was needed only because we weren't mirroring the
    // capture UPDATE into the in-memory `run`; now that we do, the
    // local copy is the source of truth.
    if (run.reprompt_count !== 0) {
      const { error } = await db
        .from("flow_runs")
        .update({ reprompt_count: 0 })
        .eq("id", run.id);
      if (!error) run.reprompt_count = 0;
    }
    const outcome = await advanceFromNodeKey(db, run, matched, nodes);
    return {
      consumed: true,
      flow_run_id: run.id,
      outcome: outcome.outcome,
    };
  }

  // No match → fallback. Apply the policy.
  const policy = resolveFallbackPolicy(
    (await loadFlow(db, run.flow_id))?.fallback_policy,
  );
  const newReprompts = run.reprompt_count + 1;
  await db
    .from("flow_runs")
    .update({ reprompt_count: newReprompts })
    .eq("id", run.id);

  const action = decideFallback({ policy, reprompt_count: newReprompts });
  await logEvent(db, run.id, "fallback_fired", run.current_node_key, {
    action: action.type,
    reprompt_count: newReprompts,
  });
  if (action.type === "ignore") {
    // Don't consume — let automations have a shot at it.
    return { consumed: false, flow_run_id: run.id, outcome: "no_match" };
  }
  if (action.type === "reprompt") {
    // Re-send the same prompt. Same node, no current_node_key change.
    // The interactive helpers interpolate run.vars themselves, so a
    // reprompt renders the same text the original prompt did. A send
    // failure here is logged but does not end the run — the customer
    // still has the original prompt on screen and can retry.
    try {
      if (currentNode.node_type === "send_buttons") {
        await sendButtonsAndSuspend(db, run, currentNode);
      } else if (currentNode.node_type === "send_list") {
        await sendListAndSuspend(db, run, currentNode);
      } else if (
        currentNode.node_type === "collect_input" ||
        currentNode.node_type.startsWith("collect_") ||
        currentNode.node_type === "rating" ||
        currentNode.node_type === "payment"
      ) {
        // Customer typed something we couldn't accept (empty after trim,
        // or var_key missing — rare). Re-send the prompt so they try again.
        const cfg = currentNode.config as unknown as CollectInputNodeConfig;
        const prompt = cfg.prompt_text || (currentNode.config as any).text || "Por favor, responda para continuar:";
        await engineSendText({
          accountId: run.account_id,
          userId: run.user_id,
          conversationId: run.conversation_id!,
          contactId: run.contact_id!,
          text: interpolateVars(prompt, run.vars),
        });
      }
    } catch (err) {
      await logEvent(db, run.id, "error", currentNode.node_key, {
        reason: "reprompt_send_failed",
        detail: err instanceof Error ? err.message : String(err),
      });
    }
    return { consumed: true, flow_run_id: run.id, outcome: "fallback_fired" };
  }
  if (action.type === "handoff") {
    if (run.conversation_id) {
      await db
        .from("conversations")
        .update({ status: "pending", updated_at: new Date().toISOString() })
        .eq("id", run.conversation_id);
    }
    await logEvent(db, run.id, "handoff", run.current_node_key, {
      reason: "fallback_exhausted",
    });
    await endRun(db, run.id, "handed_off", "fallback_exhausted");
    return { consumed: true, flow_run_id: run.id, outcome: "handed_off" };
  }
  // action.type === 'end'
  await endRun(db, run.id, "completed", "fallback_exhausted_end");
  return { consumed: true, flow_run_id: run.id, outcome: "completed" };
}

async function startNewRun(
  db: AdminClient,
  flow: FlowRow,
  input: DispatchInboundInput,
  nodes: Map<string, FlowNodeRow>,
): Promise<DispatchInboundResult> {
  // INSERT — partial unique index `idx_one_active_run_per_contact`
  // catches concurrent inserts with 23505. We catch and return as
  // consumed:true (the parallel webhook handles it).
  const { data: inserted, error: insErr } = await db
    .from("flow_runs")
    .insert({
      flow_id: flow.id,
      // Tenancy: NOT NULL post-017. The partial unique index
      // `idx_one_active_run_per_contact` is over (account_id,
      // contact_id) WHERE status='active', so two accounts sharing
      // a contact phone number each run their own flows independently.
      account_id: flow.account_id,
      // Audit: preserves the flow's author on the run row for log
      // attribution.
      user_id: flow.user_id,
      contact_id: input.contactId,
      conversation_id: input.conversationId,
      status: "active",
      current_node_key: flow.entry_node_id,
    })
    .select("*")
    .maybeSingle();
  if (insErr) {
    // 23505 = unique_violation → another webhook is starting the run.
    const msg = insErr.message ?? "";
    if (msg.includes("23505") || msg.includes("duplicate key")) {
      return { consumed: true, outcome: "duplicate_inbound_ignored" };
    }
    console.error("[flows] startNewRun insert error:", insErr.message);
    return { consumed: false, outcome: "no_match" };
  }
  const run = inserted as FlowRunRow;
  await logEvent(db, run.id, "started", flow.entry_node_id, {
    flow_id: flow.id,
    trigger_type: flow.trigger_type,
    meta_message_id: input.message.meta_message_id,
  });
  // Bump the flow's execution counter — used by the builder UI to
  // surface "X runs since activation" on the flow card.
  //
  // Atomic RPC (migration 012) rather than read-modify-write: two
  // concurrent webhooks starting runs for different contacts on the
  // same flow would otherwise both read N and both write N+1, losing
  // a count. Mirrors the automations engine's use of
  // `increment_automation_execution_count` (migration 007).
  const { error: incErr } = await db.rpc("increment_flow_execution_count", {
    p_flow_id: flow.id,
  });
  if (incErr) {
    // Non-fatal — the run itself succeeded; only the counter is off.
    console.error("[flows] execution_count rpc error:", incErr.message);
  }

  // Run the advance loop starting from the entry node.
  const outcome = await advanceFromNodeKey(db, run, flow.entry_node_id!, nodes, true);
  return {
    consumed: true,
    flow_run_id: run.id,
    outcome: outcome.outcome === "advanced" ? "started" : outcome.outcome,
  };
}

/**
 * Resumes an active flow run after a customer submits an interactive
 * Webview Form (Micro-Flow). Injects answers into vars, updates contact/deal,
 * logs the submission event, and advances the runner loop.
 */
export async function resumeFlowRunAfterFormSubmit(
  db: AdminClient,
  session: FormSessionRow,
  answers: Record<string, unknown>,
  beginAdvance: () => Promise<void>,
): Promise<{ resumed: boolean; error?: string; stale?: boolean }> {
  if (!session.flow_run_id) {
    return { resumed: false, error: "no_flow_run_id" };
  }

  const { data: run, error: runErr } = await db
    .from("flow_runs")
    .select("*")
    .eq("id", session.flow_run_id)
    .maybeSingle();

  if (runErr) {
    return { resumed: false, error: "flow_run_not_found" };
  }

  if (!run || run.status !== "active" || run.account_id !== session.account_id ||
      run.flow_id !== session.flow_id || run.current_node_key !== session.node_key ||
      run.waiting_form_session_id !== session.id) {
    return { resumed: false, stale: true };
  }

  const { data: nodes, error: nodesErr } = await db
    .from("flow_nodes")
    .select("*")
    .eq("flow_id", run.flow_id);

  if (nodesErr || !nodes) {
    return { resumed: false, error: "flow_nodes_not_found" };
  }

  const typedNodes = nodes as FlowNodeRow[];
  const currentNode = typedNodes.find((n) => n.node_key === session.node_key);
  if (!currentNode || currentNode.node_type !== "meta_flow") {
    return { resumed: false, stale: true };
  }

  const cfg = currentNode.config as unknown as MetaFlowNodeConfig;
  const nextKey = cfg.next_node_key;

  // Inject answers into vars
  const newVars: Record<string, string> = Object.assign(Object.create(null), run.vars || {});
  for (const [k, v] of Object.entries(answers)) {
    const strVal = String(v ?? "");
    if (!k.startsWith("_") && k !== "constructor" && k !== "prototype") newVars[k] = strVal;
    newVars[`form.${k}`] = strVal;
  }

  await beginAdvance();
  const { data: updatedRun, error: updateError } = await db.from("flow_runs")
    .update({ vars: newVars, reprompt_count: 0, waiting_form_session_id: null })
    .eq("id", run.id).eq("account_id", session.account_id)
    .eq("current_node_key", session.node_key).eq("waiting_form_session_id", session.id)
    .eq("status", "active").select("id").maybeSingle();
  if (updateError || !updatedRun) throw new Error("Não foi possível atualizar a execução do formulário.", { cause: updateError });

  // Map configured fields to contact fields
  if (run.contact_id && Array.isArray(session.schema)) {
    const contactPatch: Record<string, string> = {};
    for (const field of session.schema) {
      const ans = answers[field.id];
      if (ans !== undefined && ans !== null) {
        const strVal = String(ans).trim();
        if (field.map_to_contact_field && ["name", "email", "phone", "company"].includes(field.map_to_contact_field) && strVal) {
          contactPatch[field.map_to_contact_field] = strVal;
        } else {
          const idLower = field.id.toLowerCase();
          if ((idLower === "email" || field.type === "email") && strVal.includes("@")) {
            contactPatch.email = strVal;
          } else if ((idLower === "name" || idLower === "nome") && strVal.length >= 2) {
            contactPatch.name = strVal;
          } else if (idLower === "company" || idLower === "empresa") {
            contactPatch.company = strVal;
          }
        }
      }
    }
    if (Object.keys(contactPatch).length > 0) {
      const { error } = await db.from("contacts").update(contactPatch)
        .eq("id", run.contact_id).eq("account_id", session.account_id);
      if (error) throw new Error("Não foi possível atualizar o contato.", { cause: error });
    }
    await syncFlowRunToPipelineDeal(db, { ...run, vars: newVars });
  }

  run.vars = newVars;

  await logEvent(db, run.id, "node_entered", currentNode.node_key, {
    action: "form_submitted",
    answers_count: Object.keys(answers).length,
  });

  if (cfg.success_message) {
    try {
      await engineSendText({
        accountId: run.account_id,
        userId: run.user_id,
        conversationId: run.conversation_id!,
        contactId: run.contact_id!,
        text: interpolateVars(cfg.success_message, run.vars),
      });
    } catch {
      // non-fatal
    }
  }

  const nodesMap = new Map<string, FlowNodeRow>(typedNodes.map((n) => [n.node_key, n]));

  if (nextKey) {
    await advanceFromNodeKey(db, run, nextKey, nodesMap);
  } else {
    await endRun(db, run.id, "completed", "form_submitted_terminal");
  }

  const { data: finalRun, error: finalError } = await db.from("flow_runs")
    .select("status, current_node_key, waiting_form_session_id")
    .eq("id", run.id).maybeSingle();
  if (finalError || !finalRun || finalRun.status === "failed" ||
      (finalRun.status === "active" && finalRun.current_node_key === session.node_key && !finalRun.waiting_form_session_id)) {
    throw new Error("O fluxo não confirmou o avanço após o formulário.", { cause: finalError });
  }

  return { resumed: true };
}
