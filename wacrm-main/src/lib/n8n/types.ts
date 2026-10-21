// ============================================================
// n8n shared types — pure, no I/O.
//
// Mirrors the shapes returned by n8n's public API v1
// (https://docs.n8n.io/connect/n8n-api). Everything here is
// deliberately permissive: n8n's JSON differs between versions
// (1.x vs 2.x) and between Community / Cloud editions, so we read
// what we need and ignore the rest rather than modelling the whole
// workflow graph.
// ============================================================

/** A node inside an n8n workflow definition. */
export interface N8nWorkflowNode {
  name?: string;
  type?: string;
  typeVersion?: number;
  parameters?: Record<string, unknown>;
  position?: [number, number];
}

/** A tag attached to an n8n workflow. */
export interface N8nWorkflowTag {
  id?: string;
  name?: string;
}

/** A workflow as returned by `GET /api/v1/workflows`. */
export interface N8nWorkflow {
  id: string;
  name: string;
  active: boolean;
  nodes?: N8nWorkflowNode[];
  tags?: N8nWorkflowTag[];
  createdAt?: string;
  updatedAt?: string;
  versionId?: string;
}

/** Envelope of `GET /api/v1/workflows`. */
export interface N8nWorkflowList {
  data: N8nWorkflow[];
  nextCursor: string | null;
}

/**
 * How a workflow can be started.
 *
 *   webhook  — has a Webhook node; Woodesk can POST to it.
 *   schedule — has a Schedule/Cron trigger; n8n runs it on its own.
 *   manual   — has a Manual Trigger; the customer runs it in the UI.
 *   other    — any other trigger (Execute Workflow, e-mail, IMAP…);
 *              not startable from the outside.
 */
export type N8nTriggerType = 'webhook' | 'schedule' | 'manual' | 'other';

/** The trigger detected on a workflow, plus what we need to call it. */
export interface N8nTrigger {
  type: N8nTriggerType;
  /** Webhook path (no leading slash). Null when there is none. */
  path: string | null;
  /** HTTP method the webhook node expects. */
  method: 'GET' | 'POST';
}

/** A workflow selection as stored in `n8n_workflows`. */
export interface N8nWorkflowSelection {
  id: string;
  workflowId: string;
  name: string;
  isActive: boolean;
  triggerType: N8nTriggerType;
  triggerPath: string | null;
  triggerMethod: 'GET' | 'POST';
  events: string[];
  isEnabled: boolean;
  lastTriggeredAt: string | null;
  triggerCount: number;
  failureCount: number;
  createdAt: string;
  /**
   * The name of the custom header the customer's webhook requires.
   * The value stays encrypted at rest and is never returned.
   */
  webhookHeaderName: string | null;
}

/** A dispatch attempt as stored in `n8n_executions`. */
export interface N8nExecution {
  id: string;
  workflowId: string;
  event: string | null;
  status: 'success' | 'failed';
  statusCode: number | null;
  error: string | null;
  durationMs: number | null;
  createdAt: string;
}
