// ============================================================
// Meta (official WhatsApp Business Cloud API) adapter.
//
// Thin, behaviour-preserving wrapper around `meta-api.ts`. It owns
// no transport logic of its own — the point is to expose Meta
// behind the same `WhatsAppProvider` interface future connectors
// implement, so the send core never branches on provider.
// ============================================================

import * as metaApi from '@/lib/whatsapp/meta-api';
import type {
  NormalizedProviderError,
  ProviderCapabilities,
  ProviderErrorCategory,
  WhatsAppProvider,
} from '@/lib/whatsapp/providers/types';

const META_CAPABILITIES: ProviderCapabilities = {
  text: true,
  media: true,
  templates: true,
  // Meta onboards via Embedded Signup, not a QR scan.
  qrConnect: false,
  reactions: true,
  typingIndicator: true,
  interactiveButtons: true,
  interactiveLists: true,
  statusCallbacks: true,
  inboundWebhooks: true,
  // Outside the 24h customer-service window Meta only allows approved templates.
  requiresApprovedTemplates: true,
};

function classify(message: string, code: number | undefined): ProviderErrorCategory {
  const m = message.toLowerCase();
  // Meta auth failures: expired token, permission, or app mismatch.
  if (
    code === 190 ||
    m.includes('access token') ||
    m.includes('oauthexception') ||
    m.includes('permission')
  ) {
    return 'auth';
  }
  if (code === 131056 || m.includes('rate limit') || m.includes('too many')) {
    return 'rate_limit';
  }
  if (
    m.includes('not in allowed list') ||
    m.includes('recipient') ||
    m.includes('not a valid whatsapp')
  ) {
    return 'recipient';
  }
  if (m.includes('template')) return 'template';
  if (m.includes('fetch failed') || m.includes('network') || m.includes('timeout')) {
    return 'network';
  }
  if (code !== undefined && code >= 500) return 'server';
  if (code !== undefined && code >= 400) return 'payload';
  return 'unknown';
}

function readStatus(err: unknown): number | undefined {
  if (err && typeof err === 'object' && 'status' in err) {
    const s = (err as { status?: unknown }).status;
    if (typeof s === 'number') return s;
  }
  return undefined;
}

function readCode(err: unknown): number | undefined {
  if (err && typeof err === 'object' && 'code' in err) {
    const c = (err as { code?: unknown }).code;
    if (typeof c === 'number') return c;
  }
  return undefined;
}

export const metaProvider: WhatsAppProvider = {
  id: 'meta',
  label: 'Meta WhatsApp Cloud API',
  available: true,
  capabilities: META_CAPABILITIES,

  sendText: (args) => metaApi.sendTextMessage(args),
  sendMedia: (args) => metaApi.sendMediaMessage(args),
  sendTemplate: (args) => metaApi.sendTemplateMessage(args),
  sendInteractiveButtons: (args) => metaApi.sendInteractiveButtons(args),
  sendInteractiveList: (args) => metaApi.sendInteractiveList(args),
  sendReaction: async (args) => {
    await metaApi.sendReactionMessage(args);
  },
  sendTypingIndicator: async (args) => {
    await metaApi.sendTypingIndicator(args);
  },
  getMediaUrl: (args) => metaApi.getMediaUrl(args),
  downloadMedia: (args) => metaApi.downloadMedia(args),

  normalizeError(err: unknown): NormalizedProviderError {
    const message =
      err instanceof Error ? err.message : typeof err === 'string' ? err : 'Unknown Meta error';
    const code = readCode(err);
    const category = classify(message, code);
    const status = readStatus(err);
    return {
      provider: 'meta',
      category,
      retryable: category === 'rate_limit' || category === 'network' || category === 'server',
      status,
      code,
      message,
      raw: err,
    };
  },
};
