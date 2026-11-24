/**
 * Type definitions for the Flows runtime.
 *
 * These mirror the Supabase schema added in migration 010 (`flows`,
 * `flow_nodes`, `flow_runs`, `flow_run_events`) plus the discriminated
 * unions the engine uses to typecheck node configs.
 *
 * Schema invariants enforced here that the DB CHECK constraints don't:
 *   - Each node_type maps to one config shape — adding a new node_type
 *     requires adding the matching config interface AND extending
 *     `FlowNodeConfig` so the engine's exhaustiveness checks light up.
 *   - Edges live INSIDE the config (each button row / list row carries
 *     `next_node_key`). The DB schema doesn't model this — the
 *     validator (PR #3) catches missing or orphan edges at save time.
 *
 * `next_node_key` is the stable string id stored in `flow_nodes.node_key`,
 * not a UUID, so flows can be cloned / templated without rewriting
 * references in JSONB.
 */

// ============================================================
// Node configs (discriminated union by node_type)
// ============================================================

export interface StartNodeConfig {
  /** Stable node_key of the first real node to advance to. */
  next_node_key: string;
}

export interface SendMessageNodeConfig {
  /** Plain text sent to the customer; can interpolate {{vars.X}}. */
  text: string;
  /** Auto-advance target after the message lands at Meta. */
  next_node_key: string;
}

export interface SendButtonsNodeConfig {
  text: string;
  /** Optional header / footer lines around the buttons. */
  header_text?: string;
  footer_text?: string;
  /** 1-3 buttons; Meta cap enforced in meta-api validation. */
  buttons: Array<{
    /** Stable id sent back by Meta when this button is tapped. */
    reply_id: string;
    /** Visible label (≤ 20 chars per Meta). */
    title: string;
    /** node_key the runner advances to when this button is tapped. */
    next_node_key: string;
  }>;
}

export interface SendListNodeConfig {
  text: string;
  /** Label of the tap-to-expand button on the message bubble. */
  button_label: string;
  header_text?: string;
  footer_text?: string;
  /** 1-10 rows TOTAL across sections; cap enforced in meta-api. */
  sections: Array<{
    title?: string;
    rows: Array<{
      reply_id: string;
      title: string;
      description?: string;
      next_node_key: string;
    }>;
  }>;
}

/**
 * Sends a single image / video / document via WhatsApp, then
 * auto-advances. The media file is uploaded to the `flow-media`
 * Supabase Storage bucket by the builder; `media_url` is the public
 * URL Meta fetches at send time.
 *
 * Why one node with a `media_type` discriminator (rather than three
 * separate node types): Meta's send-side payload differs only in the
 * top-level key (`image` / `video` / `document`) and the
 * filename-on-document quirk. Modeling three node types would triple
 * the builder forms, engine cases, and add-menu entries for no
 * meaningful behavioural difference.
 */
export interface SendMediaNodeConfig {
  media_type: "image" | "video" | "document";
  /** Public URL Meta will fetch. Uploaded via the builder's file picker. */
  media_url: string;
  /** Optional caption shown under the media (Meta caps at 1024 chars). */
  caption?: string;
  /**
   * Filename shown in the recipient's chat. Documents only — Meta
   * ignores it for image/video. Defaults to the file's original name
   * at upload time; the user can edit it.
   */
  filename?: string;
  /** Auto-advance target after the send lands at Meta. */
  next_node_key: string;
}

export interface SendVoiceNodeConfig {
  text: string;
  voice_profile_id?: string;
  speed?: number;
  next_node_key: string;
}

export interface HandoffNodeConfig {
  /** Optional internal note written to flow_run_events.payload.note. */
  note?: string;
  /**
   * Optional agent user_id to assign on the conversation when this
   * node fires. Leave unset to flip the status without assignment.
   */
  assign_to?: string;
  /** Message sent to the lead before the conversation is handed to the team. */
  completion_message?: string;
}

/**
 * Captures the customer's next free-text reply into
 * `flow_runs.vars[var_key]`, then advances.
 *
 * v1.5 ships without runtime validation (`validation` is accepted on
 * the config for forward compat but ignored by the runner); the
 * builder still surfaces the field so users can author flows that
 * v2 will start enforcing.
 */
export interface CollectInputNodeConfig {
  /** Prompt text sent to the customer before they reply. */
  prompt_text: string;
  /**
   * Key under which to store the captured text in
   * `flow_runs.vars`. Stable identifier — used by downstream
   * `condition` nodes and `handoff` notes via interpolation.
   */
  var_key: string;
  /**
   * Reserved for v2. Accepted on the config but ignored by the v1.5
   * runner — captures any non-empty text.
   */
  validation?: "any" | "email" | "phone" | "regex";
  /** Used only when `validation === 'regex'`. */
  regex?: string;
  /** Node to advance to after capture. */
  next_node_key: string;
}

export type ConditionOperator =
  | "equals"
  | "contains"
  | "present"
  | "absent";

export type ConditionSubject = "var" | "tag" | "contact_field";

/**
 * Routes the run based on a predicate over the contact's tags,
 * profile fields, or stored vars. Always auto-advances — no Meta
 * call, no customer-side input.
 */
export interface ConditionNodeConfig {
  subject: ConditionSubject;
  /**
   * For `var`: the key in flow_runs.vars.
   * For `tag`: the tag UUID (matched against contact_tags).
   * For `contact_field`: one of 'name' | 'email' | 'phone' | 'company'.
   */
  subject_key: string;
  operator: ConditionOperator;
  /** Compared against `subject` for `equals`/`contains`. Ignored for `present`/`absent`. */
  value?: string;
  /** Node to advance to when the predicate evaluates true. */
  true_next: string;
  /** Node to advance to when it evaluates false. */
  false_next: string;
}

export interface SetTagNodeConfig {
  mode: "add" | "remove";
  /** Tag UUID. The builder picks from the user's existing tags. */
  tag_id: string;
  next_node_key: string;
}

// Terminal nodes stop the run and may optionally deliver the promised asset
// or a custom thank-you/confirmation message to the lead.
export interface EndNodeConfig {
  completion_message?: string;
}

// ============================================================
// Extended Typebot-compatible Node Configs
// ============================================================

export interface EmbedNodeConfig {
  url: string;
  caption?: string;
  next_node_key: string;
}

export interface CollectNumberNodeConfig {
  prompt_text: string;
  var_key: string;
  min?: number;
  max?: number;
  next_node_key: string;
}

export interface CollectEmailNodeConfig {
  prompt_text: string;
  var_key: string;
  retry_message?: string;
  next_node_key: string;
}

export interface CollectPhoneNodeConfig {
  prompt_text: string;
  var_key: string;
  default_country?: string;
  next_node_key: string;
}

export interface CollectDateNodeConfig {
  prompt_text: string;
  var_key: string;
  has_time?: boolean;
  min_date?: string;
  next_node_key: string;
}

export interface RatingNodeConfig {
  prompt_text: string;
  var_key: string;
  scale?: "1-5" | "1-10";
  icon_type?: "stars" | "numbers";
  next_node_key: string;
}

export interface CollectFileNodeConfig {
  prompt_text: string;
  var_key: string;
  allowed_types?: "any" | "image" | "document";
  next_node_key: string;
}

export interface PaymentNodeConfig {
  text: string;
  amount: number;
  currency?: string;
  payment_link_url?: string;
  var_key?: string;
  next_node_key: string;
}

export interface SetVariableNodeConfig {
  var_key: string;
  value: string;
  mode?: "static" | "expression" | "system";
  next_node_key: string;
}

export interface WaitDelayNodeConfig {
  delay_seconds: number;
  show_typing?: boolean;
  next_node_key: string;
}

export interface RedirectNodeConfig {
  url: string;
  open_in_new_tab?: boolean;
  next_node_key?: string;
}

export interface CodeScriptNodeConfig {
  code: string;
  output_var?: string;
  next_node_key: string;
}

export interface WebhookNodeConfig {
  url: string;
  method: "GET" | "POST" | "PUT" | "DELETE" | "PATCH";
  headers?: Array<{ key: string; value: string }>;
  body_json?: string;
  response_var_mapping?: Array<{ json_path: string; var_key: string }>;
  next_node_key: string;
}

export interface AiChatNodeConfig {
  system_prompt: string;
  user_prompt?: string;
  model?: string;
  temperature?: number;
  save_to_var: string;
  next_node_key: string;
}

export interface CrmLeadNodeConfig {
  deal_title?: string;
  pipeline_id?: string;
  stage_id?: string;
  value?: number;
  tags?: string[];
  notes?: string;
  next_node_key: string;
}

export interface SendEmailNodeConfig {
  to_email: string;
  subject: string;
  body_text: string;
  next_node_key: string;
}

export interface GoogleSheetsNodeConfig {
  spreadsheet_id: string;
  sheet_name: string;
  action: "append_row" | "update_row" | "get_row";
  column_mapping?: Record<string, string>;
  next_node_key: string;
}

export interface AbSplitNodeConfig {
  split_percentage: number;
  branch_a_label?: string;
  branch_a_next_node_key: string | null;
  branch_b_label?: string;
  branch_b_next_node_key: string | null;
}

export type FormFieldType =
  | 'text'
  | 'number'
  | 'email'
  | 'phone'
  | 'cpf_cnpj'
  | 'date'
  | 'select'
  | 'radio';

export interface FormFieldDefinition {
  id: string;
  label: string;
  type: FormFieldType;
  required?: boolean;
  placeholder?: string;
  options?: Array<{ label: string; value: string }>;
  map_to_contact_field?: 'name' | 'email' | 'phone' | 'company';
  save_to_var?: string;
}

export interface MetaFlowNodeConfig {
  flow_id?: string;
  flow_cta?: string;
  flow_token?: string;
  flow_action?: "navigate" | "data_exchange";
  screen_id?: string;
  body_text: string;
  header_text?: string;
  footer_text?: string;
  next_node_key: string | null;
  // Webview Micro-flow configuration (for WAHA or webview fallback)
  title?: string;
  description?: string;
  submit_label?: string;
  success_message?: string;
  fields?: FormFieldDefinition[];
  expiry_hours?: number;
}

/**
 * Total union — every concrete node_type supported in funnels.
 * Full Typebot feature taxonomy without suppressing any feature.
 */
export type FlowNodeConfig =
  // Messaging
  | { node_type: "start"; config: StartNodeConfig }
  | { node_type: "send_message"; config: SendMessageNodeConfig }
  | { node_type: "send_buttons"; config: SendButtonsNodeConfig }
  | { node_type: "send_list"; config: SendListNodeConfig }
  | { node_type: "send_media"; config: SendMediaNodeConfig }
  | { node_type: "send_voice"; config: SendVoiceNodeConfig }
  | { node_type: "embed"; config: EmbedNodeConfig }
  | { node_type: "meta_flow"; config: MetaFlowNodeConfig }
  // Inputs
  | { node_type: "collect_input"; config: CollectInputNodeConfig }
  | { node_type: "collect_number"; config: CollectNumberNodeConfig }
  | { node_type: "collect_email"; config: CollectEmailNodeConfig }
  | { node_type: "collect_phone"; config: CollectPhoneNodeConfig }
  | { node_type: "collect_date"; config: CollectDateNodeConfig }
  | { node_type: "rating"; config: RatingNodeConfig }
  | { node_type: "collect_file"; config: CollectFileNodeConfig }
  | { node_type: "payment"; config: PaymentNodeConfig }
  // Logic
  | { node_type: "condition"; config: ConditionNodeConfig }
  | { node_type: "set_variable"; config: SetVariableNodeConfig }
  | { node_type: "wait_delay"; config: WaitDelayNodeConfig }
  | { node_type: "redirect"; config: RedirectNodeConfig }
  | { node_type: "code_script"; config: CodeScriptNodeConfig }
  | { node_type: "ab_split"; config: AbSplitNodeConfig }
  | { node_type: "handoff"; config: HandoffNodeConfig }
  | { node_type: "end"; config: EndNodeConfig }
  // Integrations
  | { node_type: "webhook"; config: WebhookNodeConfig }
  | { node_type: "http_fetch"; config: WebhookNodeConfig }
  | { node_type: "ai_chat"; config: AiChatNodeConfig }
  | { node_type: "crm_lead"; config: CrmLeadNodeConfig }
  | { node_type: "send_email"; config: SendEmailNodeConfig }
  | { node_type: "google_sheets"; config: GoogleSheetsNodeConfig }
  | { node_type: "set_tag"; config: SetTagNodeConfig };

export type FlowNodeType = FlowNodeConfig["node_type"];

// ============================================================
// Triggers (matches `flows.trigger_type` + `trigger_config`)
// ============================================================

export interface KeywordTriggerConfig {
  /** One or more keywords. Match is case-insensitive by default. */
  keywords: string[];
  match_type?: "exact" | "contains";
  case_sensitive?: boolean;
}

// No knobs in v1 — the trigger has a single semantic. Kept as a type
// alias (not an empty interface) for forward compat without tripping
// the no-empty-object-type lint rule.
export type FirstInboundTriggerConfig = Record<string, never>;

export type FlowTriggerConfig =
  | { trigger_type: "keyword"; config: KeywordTriggerConfig }
  | { trigger_type: "first_inbound_message"; config: FirstInboundTriggerConfig }
  | { trigger_type: "manual"; config: Record<string, never> };

// ============================================================
// DB-row shapes (read by the engine via supabaseAdmin)
// ============================================================

export interface FlowRow {
  id: string;
  /** Account tenancy (NOT NULL post-017). The engine looks up active
   *  flows for inbound dispatch using this field. */
  account_id: string;
  /** Author. Used as a default sender-of-record on engine sends and
   *  preserved on flow_runs for log/audit display. */
  user_id: string;
  name: string;
  description: string | null;
  status: "draft" | "active" | "archived";
  trigger_type: "keyword" | "first_inbound_message" | "manual";
  trigger_config: KeywordTriggerConfig | FirstInboundTriggerConfig | Record<string, unknown>;
  entry_node_id: string | null;
  fallback_policy: FlowFallbackPolicy;
  execution_count: number;
  last_executed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface FlowNodeRow {
  id: string;
  flow_id: string;
  node_key: string;
  node_type: FlowNodeType;
  config: Record<string, unknown>;
  position_x: number;
  position_y: number;
  created_at: string;
}

export interface FlowRunRow {
  id: string;
  flow_id: string;
  /** Tenancy. Matches flows.account_id; NOT NULL post-017. */
  account_id: string;
  /** Audit. Matches the parent flow.user_id. */
  user_id: string;
  contact_id: string | null;
  conversation_id: string | null;
  status:
    | "active"
    | "completed"
    | "handed_off"
    | "timed_out"
    | "paused_by_agent"
    | "failed";
  current_node_key: string | null;
  waiting_form_session_id?: string | null;
  last_prompt_message_id: string | null;
  vars: Record<string, unknown>;
  reprompt_count: number;
  started_at: string;
  last_advanced_at: string;
  ended_at: string | null;
  end_reason: string | null;
}

// ============================================================
// Fallback policy (matches flows.fallback_policy JSONB)
// ============================================================

export interface FlowFallbackPolicy {
  /** What to do when the customer reply doesn't match any option. */
  on_unknown_reply: "reprompt" | "handoff" | "ignore";
  /** Max reprompts before applying `on_exhaust`. */
  max_reprompts: number;
  /** Stale-run sweep cutoff. */
  on_timeout_hours: number;
  /** What to do once max_reprompts has been hit. */
  on_exhaust: "handoff" | "end";
}

export const DEFAULT_FALLBACK_POLICY: FlowFallbackPolicy = {
  on_unknown_reply: "reprompt",
  max_reprompts: 2,
  on_timeout_hours: 24,
  on_exhaust: "handoff",
};

// ============================================================
// Engine input — what `dispatchInboundToFlows` accepts
// ============================================================

/**
 * Normalised view of an inbound message that the runner needs. The
 * webhook lifts this out of the raw Meta payload before invoking the
 * runner; keeps the runner free of any WhatsApp-API specifics.
 */
export type ParsedInbound =
  | {
      kind: "text";
      /** The user's typed message body. */
      text: string;
      /** Meta's `messages[0].id` — used for idempotency. */
      meta_message_id: string;
    }
  | {
      kind: "interactive_reply";
      /** The reply_id of the tapped button or list row. */
      reply_id: string;
      /** The visible title of the tapped option (for logging). */
      reply_title: string;
      meta_message_id: string;
    };

export interface DispatchInboundInput {
  /** Account tenancy key. Drives the lookup of active flows and the
   *  idempotency check for previously-seen inbound message_ids. */
  accountId: string;
  /** Sender-of-record for the bot's outbound prompts on engine
   *  sends. Set by the webhook to the WhatsApp config owner. */
  userId: string;
  contactId: string;
  conversationId: string;
  channelId?: string | null;
  message: ParsedInbound;
}

export interface DispatchInboundResult {
  /**
   * True iff the runner handled the message — it either advanced an
   * existing run or started a new one matching a flow trigger.
   * Webhook uses this to decide whether to also fire automations.
   */
  consumed: boolean;
  /** For diagnostics / logging — null when not consumed. */
  flow_run_id?: string;
  /** For diagnostics. */
  outcome?:
    | "advanced"
    | "started"
    | "completed"
    | "handed_off"
    | "fallback_fired"
    | "duplicate_inbound_ignored"
    | "no_match";
}

// ============================================================
// Helpers — exhaustiveness assertions
// ============================================================

/**
 * Throws a typed compile-time error if the switch over a discriminated
 * union forgets a case. Used in the engine's node-type switch.
 */
export function assertNever(x: never): never {
  throw new Error(`Unhandled node type: ${JSON.stringify(x)}`);
}
