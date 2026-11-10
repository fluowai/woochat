// ============================================================
// AI Orchestrator & Tool Calling Contracts (Wootech CRM)
// ============================================================

export interface AiToolDefinition {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
  requiresConfirmation?: boolean;
  minRoleRequired: "agent" | "supervisor" | "admin";
}

export interface AiToolExecutionRequest {
  toolName: string;
  accountId: string;
  callerUserId: string;
  arguments: Record<string, unknown>;
  contactId?: string;
}

export interface AiToolExecutionResult {
  success: boolean;
  data?: unknown;
  error?: string;
  auditEventId?: string;
}

