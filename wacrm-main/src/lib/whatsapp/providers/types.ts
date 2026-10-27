// ============================================================
// WhatsApp provider abstraction.
//
// The CRM talks to one small interface regardless of which
// transport sits underneath. Today only `meta` (the official
// WhatsApp Business Cloud API) is implemented — it wraps the
// existing `meta-api.ts` so behaviour is byte-for-byte the same.
//
// `wuzapi` is a DECLARED, CAPABILITY-DESCRIBED STUB
// (`available: false`). It exists so the CRM never has to be
// duplicated when a non-Meta connector is added, and so callers
// can reason about feature parity (templates vs QR connect, etc.)
// before flipping a channel over. It is NOT functional and any
// send attempt throws `ProviderUnavailableError`.
//
// Capabilities are deliberately explicit: "approved templates",
// "QR connect" and "status webhooks" are NOT interchangeable
// between providers, so they are first-class flags rather than
// assumptions.
// ============================================================

import type {
  DownloadMediaArgs,
  GetMediaUrlArgs,
  MetaSendResult,
  SendInteractiveButtonsArgs,
  SendInteractiveListArgs,
  SendMediaMessageArgs,
  SendReactionMessageArgs,
  SendTemplateMessageArgs,
  SendTextMessageArgs,
  SendTypingIndicatorArgs,
} from '@/lib/whatsapp/meta-api';

export type ProviderId = 'meta' | 'whatsmeow' | 'wa-akg' | 'woohub' | 'wuzapi' | 'woocalls';

export const PROVIDER_IDS: readonly ProviderId[] = ['meta', 'whatsmeow', 'wa-akg', 'woohub', 'wuzapi', 'woocalls'];

/**
 * What a provider can actually do. Keep these honest — a `false`
 * here is what stops a UI from offering a feature the connector
 * cannot deliver (e.g. Meta-approved templates on a QR connector).
 */
export interface ProviderCapabilities {
  /** Send free-form text inside the customer-service window. */
  text: boolean;
  /** Send image / video / document / audio. */
  media: boolean;
  /** Send Meta-style pre-approved templates (required outside 24h). */
  templates: boolean;
  /** Connect by scanning a QR code (unofficial connectors). */
  qrConnect: boolean;
  /** Emoji reactions. */
  reactions: boolean;
  /** "typing…" / read-receipt signal. */
  typingIndicator: boolean;
  /** Interactive buttons. */
  interactiveButtons: boolean;
  /** Interactive list menus. */
  interactiveLists: boolean;
  /** Deliver per-message delivery/read status callbacks. */
  statusCallbacks: boolean;
  /** Receive inbound messages via webhook. */
  inboundWebhooks: boolean;
  /** Sending outside the 24h window strictly requires an approved template. */
  requiresApprovedTemplates: boolean;
}

export type ProviderErrorCategory =
  | 'auth'
  | 'rate_limit'
  | 'recipient'
  | 'payload'
  | 'template'
  | 'network'
  | 'server'
  | 'unknown';

export interface NormalizedProviderError {
  provider: ProviderId;
  category: ProviderErrorCategory;
  /** Whether retrying the same call could plausibly succeed. */
  retryable: boolean;
  status?: number;
  /** Provider's own numeric code (e.g. Meta `error.code`). */
  code?: number | string;
  message: string;
  raw?: unknown;
}

export interface WhatsAppProvider {
  readonly id: ProviderId;
  /** Human label (not translated; shown in admin tooling). */
  readonly label: string;
  /** `false` = declared for planning only; sends throw. */
  readonly available: boolean;
  readonly capabilities: ProviderCapabilities;
  sendText(args: SendTextMessageArgs): Promise<MetaSendResult>;
  sendMedia(args: SendMediaMessageArgs): Promise<MetaSendResult>;
  sendTemplate(args: SendTemplateMessageArgs): Promise<MetaSendResult>;
  sendInteractiveButtons(args: SendInteractiveButtonsArgs): Promise<MetaSendResult>;
  sendInteractiveList(args: SendInteractiveListArgs): Promise<MetaSendResult>;
  sendReaction(args: SendReactionMessageArgs): Promise<void>;
  sendTypingIndicator(args: SendTypingIndicatorArgs): Promise<void>;
  getMediaUrl(
    args: GetMediaUrlArgs,
  ): Promise<{ url: string; mimeType: string; fileSize: number | null }>;
  downloadMedia(
    args: DownloadMediaArgs,
  ): Promise<{ buffer: Buffer; contentType: string }>;
  /** Map a thrown transport error into a stable shape for callers. */
  normalizeError(err: unknown): NormalizedProviderError;
}

/** Thrown when a channel points at a connector that is not implemented. */
export class ProviderUnavailableError extends Error {
  readonly provider: ProviderId;
  constructor(provider: ProviderId) {
    super(
      `WhatsApp provider "${provider}" is declared but not available. ` +
        `Only the "meta" connector is implemented.`,
    );
    this.name = 'ProviderUnavailableError';
    this.provider = provider;
  }
}

export function isProviderId(value: unknown): value is ProviderId {
  return typeof value === 'string' && (PROVIDER_IDS as readonly string[]).includes(value);
}
