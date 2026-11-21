/**
 * Woodesk Automation Engine - Types & Contracts
 * Integração WACRM <-> Woodesk Engine (ChatbotX Unlocked Core)
 */

export interface WoodeskEngineConfig {
  id: string;
  account_id: string;
  engine_url: string;
  api_token: string | null;
  workspace_id: string | null;
  webhook_secret: string | null;
  is_enabled: boolean;
  sso_secret: string | null;
  created_at: string;
  updated_at: string;
}

export interface WoodeskFlowBinding {
  id: string;
  account_id: string;
  event_type: 'whatsapp.inbound' | 'contact.created' | 'tag.added' | 'places.search_nearest' | 'manual' | string;
  event_match_value: string | null;
  flow_id: string;
  flow_name: string | null;
  inbound_webhook_token: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface WoodeskEngineLog {
  id: string;
  account_id: string;
  direction: 'outbound_to_engine' | 'inbound_from_engine';
  event_type: string;
  status: 'success' | 'error' | 'pending';
  payload: Record<string, unknown> | null;
  response: Record<string, unknown> | null;
  error_message: string | null;
  created_at: string;
}

export interface EngineFlow {
  id: string;
  name: string;
  active: boolean;
  enableInInbox?: boolean;
  folderId?: string | null;
  createdAt?: string;
  updatedAt?: string;
  versions?: {
    id: string;
    version: number;
    published: boolean;
  }[];
}

export interface EngineFlowListResponse {
  items: EngineFlow[];
  total: number;
  hasMore: boolean;
}

export interface EngineHealthStatus {
  status: 'healthy' | 'degraded' | 'down';
  builder: boolean;
  worker?: boolean;
  redis?: boolean;
  database?: boolean;
  edition: string;
  unlockedFeatures: {
    enterprise: boolean;
    unlimitedWorkspaces: boolean;
    unlimitedSeats: boolean;
    customBranding: boolean;
    placesNearMe: boolean;
    aiAgents: boolean;
    sso: boolean;
  };
  latencyMs?: number;
  version?: string;
}

export interface EngineTriggerPayload {
  contactId?: string;
  contactName?: string;
  contactPhone?: string;
  messageText?: string;
  variables?: Record<string, unknown>;
  metadata?: Record<string, unknown>;
}

export interface EngineExecutionResult {
  accepted: boolean;
  executionId?: string;
  flowId?: string;
  message?: string;
  code?: string;
}

export interface EnginePlacesSyncPayload {
  locations: Array<{
    id: string;
    name: string;
    address?: string | null;
    phone?: string | null;
    latitude: number;
    longitude: number;
    googleMapsUrl?: string | null;
    categoryName?: string | null;
  }>;
}

export interface EngineInboundWebhookEvent {
  event: 'flow.completed' | 'message.send' | 'human.handover' | 'contact.tag' | 'places.located';
  flowId?: string;
  executionId?: string;
  contactPhone?: string;
  messageContent?: string;
  tags?: string[];
  metadata?: Record<string, unknown> & {
    account_id?: string;
    conversation_id?: string;
    channel_id?: string | null;
  };
}
