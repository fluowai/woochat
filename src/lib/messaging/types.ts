// ============================================================
// Messaging Adapter Contracts & Normalized Events (Wootech CRM)
// ============================================================

export type ChannelProvider = "meta_cloud_api" | "whatsmeow" | "email" | "sip";

export interface NormalizedInboundMessage {
  id: string;
  externalId: string;
  provider: ChannelProvider;
  accountId: string;
  fromPhone: string;
  toPhone: string;
  contactName?: string;
  type: "text" | "image" | "audio" | "video" | "document" | "interactive";
  text?: string;
  mediaUrl?: string;
  mimeType?: string;
  timestamp: Date;
  rawPayload: Record<string, unknown>;
}

export interface SendMessageOptions {
  accountId: string;
  to: string;
  text?: string;
  mediaUrl?: string;
  templateName?: string;
  templateParams?: Record<string, string>;
  interactivePayload?: Record<string, unknown>;
  idempotencyKey?: string;
}

export interface ProviderCapabilities {
  canSendTemplates: boolean;
  canSendInteractive: boolean;
  canSendMedia: boolean;
  canVoiceCall: boolean;
  requiresOfficialWABA: boolean;
}

export interface MessagingAdapter {
  provider: ChannelProvider;
  getCapabilities(): ProviderCapabilities;
  sendMessage(options: SendMessageOptions): Promise<{ success: boolean; externalId?: string; error?: string }>;
  verifyWebhookSignature(headers: Headers, rawBody: string): Promise<boolean>;
  normalizeEvent(rawEvent: Record<string, unknown>): NormalizedInboundMessage | null;
}

