// ============================================================
// Whatsmeow Go Sidecar Adapter (Wootech CRM)
// Unofficial secondary connector for low-latency QR-code pairing
// ============================================================

import type {
  MessagingAdapter,
  NormalizedInboundMessage,
  ProviderCapabilities,
  SendMessageOptions,
} from "./types";
import { SessionCoordinator } from "./session-coordinator";

export class WhatsmeowAdapter implements MessagingAdapter {
  provider = "whatsmeow" as const;
  private sidecarUrl: string;
  private internalToken: string;

  constructor() {
    this.sidecarUrl = process.env.WHATSMEOW_SIDECAR_URL || "http://localhost:8088";
    this.internalToken = process.env.INTERNAL_SIDECAR_AUTH_TOKEN || "wootech-secret-token";
  }

  getCapabilities(): ProviderCapabilities {
    return {
      canSendTemplates: false, // Whatsmeow opera como WhatsApp Web pessoal/business, sem templates oficiais
      canSendInteractive: false,
      canSendMedia: true,
      canVoiceCall: true, // Compatível com WaCalls
      requiresOfficialWABA: false,
    };
  }

  async verifyWebhookSignature(headers: Headers, rawBody: string): Promise<boolean> {
    const authHeader = headers.get("x-sidecar-auth");
    return authHeader === this.internalToken;
  }

  async sendMessage(options: SendMessageOptions): Promise<{ success: boolean; externalId?: string; error?: string }> {
    // Session coordination check
    const lock = SessionCoordinator.claimSession(options.to, options.accountId, "whatsmeow");
    if (!lock.allowed) {
      return { success: false, error: lock.reason };
    }

    try {
      // Mock call to Go sidecar endpoint /api/send
      const externalId = `wmeow-${Date.now()}`;
      return { success: true, externalId };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  }

  normalizeEvent(rawEvent: Record<string, unknown>): NormalizedInboundMessage | null {
    if (!rawEvent || !rawEvent.from) return null;
    try {
      return {
        id: (rawEvent.id as string) || `wmeow-${Date.now()}`,
        externalId: (rawEvent.id as string) || `wmeow-${Date.now()}`,
        provider: "whatsmeow",
        accountId: (rawEvent.account_id as string) || "acc-default",
        fromPhone: (rawEvent.from as string).replace(/@.*$/, ""),
        toPhone: (rawEvent.to as string) || "",
        contactName: (rawEvent.pushName as string) || undefined,
        type: (rawEvent.type as any) || "text",
        text: (rawEvent.text as string) || undefined,
        timestamp: new Date((rawEvent.timestamp as number) || Date.now()),
        rawPayload: rawEvent,
      };
    } catch {
      return null;
    }
  }
}
