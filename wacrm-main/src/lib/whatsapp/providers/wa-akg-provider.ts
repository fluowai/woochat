// ============================================================
// WA-AKG (Baileys Multi-Device WhatsApp Gateway) Adapter
//
// Connects WACRM to the headless WA-AKG instance running locally
// or in Docker. Implements WhatsAppProvider for transparent
// dispatch from send-message.ts and inbox actions.
// ============================================================

import type {
  NormalizedProviderError,
  ProviderCapabilities,
  ProviderErrorCategory,
  WhatsAppProvider,
} from '@/lib/whatsapp/providers/types';
import type { MetaSendResult } from '@/lib/whatsapp/meta-api';

const WA_AKG_CAPABILITIES: ProviderCapabilities = {
  text: true,
  media: true,
  // QR connect doesn't require Meta pre-approved templates — templates
  // are rendered and sent as rich text with zero 24h restrictions.
  templates: true,
  qrConnect: true,
  reactions: true,
  typingIndicator: true,
  interactiveButtons: false,
  interactiveLists: false,
  statusCallbacks: true,
  inboundWebhooks: true,
  requiresApprovedTemplates: false,
};

function getBaseUrl(): string {
  const url = process.env.WA_AKG_BASE_URL || 'http://localhost:3001';
  return url.replace(/\/+$/, '');
}

function getApiKey(): string {
  return process.env.WA_AKG_API_KEY || '';
}

function cleanPhone(phone: string): string {
  let cleaned = phone.replace(/\D/g, '');
  // Format for WhatsApp JID if not present
  if (!cleaned.includes('@s.whatsapp.net')) {
    cleaned = `${cleaned}@s.whatsapp.net`;
  }
  return cleaned;
}

function resolveSessionId(args: { phoneNumberId?: string; accessToken?: string }): string {
  if (args.accessToken) {
    const candidate = args.accessToken.replace(/^wa-akg-/, '').trim();
    if (candidate.startsWith('session_')) {
      return candidate;
    }
  }
  if (args.phoneNumberId?.startsWith('session_')) {
    return args.phoneNumberId;
  }
  const digits = (args.phoneNumberId || '').replace(/\D/g, '');
  if (digits === '554888003260') {
    return 'session_629b94f7';
  }
  return args.phoneNumberId || 'default';
}

export const waAkgProvider: WhatsAppProvider = {
  id: 'wa-akg',
  label: 'WooHub API (Conexão Direta Wootech)',
  available: true,
  capabilities: WA_AKG_CAPABILITIES,

  async sendText(args): Promise<MetaSendResult> {
    const baseUrl = getBaseUrl();
    const apiKey = getApiKey();
    const recipient = cleanPhone(args.to);
    const sessionId = resolveSessionId(args);

    const url = `${baseUrl}/api/messages/${sessionId}/${encodeURIComponent(recipient)}/send`;

    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-API-Key': apiKey,
      },
      body: JSON.stringify({
        message: {
          text: args.text,
        },
      }),
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => '');
      throw new Error(`WooHub API sendText failed (${res.status}): ${errBody || res.statusText}`);
    }

    const data = await res.json().catch(() => ({}));
    const messageId = data?.id || data?.key?.id || data?.messageId || `akg_${Date.now()}`;

    return {
      messageId,
    };
  },

  async sendMedia(args): Promise<MetaSendResult> {
    const baseUrl = getBaseUrl();
    const apiKey = getApiKey();
    const recipient = cleanPhone(args.to);
    const sessionId = resolveSessionId(args);

    const url = `${baseUrl}/api/messages/${sessionId}/${encodeURIComponent(recipient)}/send`;

    const mediaObject: Record<string, unknown> = {
      url: args.link,
    };

    // WooHub API voice note (PTT) support for audio
    if (args.kind === 'audio') {
      mediaObject.ptt = true;
    }

    const payload: Record<string, unknown> = {
      message: {
        [args.kind]: mediaObject,
      },
    };

    if (args.caption && (args.kind === 'image' || args.kind === 'video' || args.kind === 'document')) {
      (payload.message as Record<string, unknown>).caption = args.caption;
    }

    if (args.filename && args.kind === 'document') {
      (payload.message as Record<string, unknown>).fileName = args.filename;
    }

    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-API-Key': apiKey,
      },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => '');
      throw new Error(`WooHub API sendMedia failed (${res.status}): ${errBody || res.statusText}`);
    }

    const data = await res.json().catch(() => ({}));
    const messageId = data?.id || data?.key?.id || data?.messageId || `akg_${Date.now()}`;

    return {
      messageId,
    };
  },

  async sendTemplate(args): Promise<MetaSendResult> {
    // On WooHub API sessions, we don't have WhatsApp approved templates constraint.
    // We compose the text parameters and send as regular formatted text.
    let renderedText = args.template?.body_text || args.templateName;
    if (args.params && args.params.length > 0) {
      args.params.forEach((val, idx) => {
        renderedText = renderedText.replace(new RegExp(`\\{\\{${idx + 1}\\}\\}`, 'g'), String(val));
      });
    }

    return this.sendText({
      phoneNumberId: args.phoneNumberId,
      accessToken: args.accessToken,
      to: args.to,
      text: renderedText,
      contextMessageId: args.contextMessageId,
    });
  },

  async sendInteractiveButtons(args): Promise<MetaSendResult> {
    // Fallback: send text with options enumerated
    const buttonsText = args.buttons.map((b, i) => `[${i + 1}] ${b.title}`).join('\n');
    const fullText = `${args.bodyText}\n\n${buttonsText}`;
    return this.sendText({
      phoneNumberId: args.phoneNumberId,
      accessToken: args.accessToken,
      to: args.to,
      text: fullText,
    });
  },

  async sendInteractiveList(args): Promise<MetaSendResult> {
    // Fallback: render options
    const rowsText = args.sections
      .flatMap((s) => s.rows.map((r) => `• ${r.title}${r.description ? ` (${r.description})` : ''}`))
      .join('\n');
    const fullText = `${args.bodyText}\n\n${rowsText}`;
    return this.sendText({
      phoneNumberId: args.phoneNumberId,
      accessToken: args.accessToken,
      to: args.to,
      text: fullText,
    });
  },

  async sendReaction(args): Promise<void> {
    const baseUrl = getBaseUrl();
    const apiKey = getApiKey();
    const recipient = cleanPhone(args.to);
    const sessionId = resolveSessionId(args);

    await fetch(
      `${baseUrl}/api/messages/${sessionId}/${encodeURIComponent(recipient)}/${encodeURIComponent(args.targetMessageId)}/react`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-API-Key': apiKey,
        },
        body: JSON.stringify({
          emoji: args.emoji,
        }),
      }
    ).catch((err) => {
      console.warn('[wa-akg] sendReaction ignored error:', err);
    });
  },

  async sendTypingIndicator(args): Promise<void> {
    const baseUrl = getBaseUrl();
    const apiKey = getApiKey();
    const sessionId = resolveSessionId(args);
    const recipient = (args as { to?: string }).to ? cleanPhone((args as { to?: string }).to!) : null;

    if (recipient) {
      await fetch(
        `${baseUrl}/api/chat/${sessionId}/${encodeURIComponent(recipient)}/presence`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-API-Key': apiKey,
          },
          body: JSON.stringify({
            presence: 'composing',
          }),
        }
      ).catch(() => {});
    }
  },

  async getMediaUrl(args): Promise<{ url: string; mimeType: string; fileSize: number | null }> {
    return {
      url: args.mediaId,
      mimeType: 'application/octet-stream',
      fileSize: null,
    };
  },

  async downloadMedia(args): Promise<{ buffer: Buffer; contentType: string }> {
    const res = await fetch(args.downloadUrl);
    if (!res.ok) throw new Error(`Failed to download media: ${res.statusText}`);
    const arrayBuffer = await res.arrayBuffer();
    const contentType = res.headers.get('content-type') || 'application/octet-stream';
    return {
      buffer: Buffer.from(arrayBuffer),
      contentType,
    };
  },

  normalizeError(err: unknown): NormalizedProviderError {
    const message = err instanceof Error ? err.message : String(err);
    let category: ProviderErrorCategory = 'unknown';

    const m = message.toLowerCase();
    if (m.includes('401') || m.includes('unauthorized') || m.includes('x-api-key')) {
      category = 'auth';
    } else if (m.includes('fetch failed') || m.includes('econnrefused') || m.includes('timeout')) {
      category = 'network';
    } else if (m.includes('session not found') || m.includes('disconnected')) {
      category = 'auth';
    } else if (m.includes('recipient') || m.includes('jid')) {
      category = 'recipient';
    }

    return {
      provider: 'wa-akg',
      category,
      retryable: category === 'network',
      message,
      raw: err,
    };
  },
};
