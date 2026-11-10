// ============================================================
// Session Coordinator (Wootech CRM)
// Enforces single active connection per WhatsApp identity/phone number.
// Prevents competition between official Meta WABA and unofficial Whatsmeow.
// ============================================================

import type { ChannelProvider } from "./types";

interface ActiveSessionRecord {
  phoneNumber: string;
  accountId: string;
  provider: ChannelProvider;
  claimedAt: Date;
  heartbeatAt: Date;
}

// In-memory registry with Redis/DB fallback support
const activeSessions = new Map<string, ActiveSessionRecord>();

export class SessionCoordinator {
  /**
   * Attempts to claim exclusivity for a phone number.
   * Fails if another provider currently holds an active lock.
   */
  static claimSession(
    phoneNumber: string,
    accountId: string,
    provider: ChannelProvider
  ): { allowed: boolean; activeProvider?: ChannelProvider; reason?: string } {
    const cleanPhone = phoneNumber.replace(/\D/g, "");
    const existing = activeSessions.get(cleanPhone);

    if (existing) {
      // Check if session is alive (heartbeat within 2 minutes)
      const isAlive = Date.now() - existing.heartbeatAt.getTime() < 120_000;
      if (isAlive && existing.provider !== provider) {
        return {
          allowed: false,
          activeProvider: existing.provider,
          reason: `O número ${phoneNumber} já possui uma conexão ativa via ${existing.provider.toUpperCase()}. Desconecte a sessão anterior antes de migrar de provedor.`,
        };
      }
    }

    // Register lock
    activeSessions.set(cleanPhone, {
      phoneNumber: cleanPhone,
      accountId,
      provider,
      claimedAt: new Date(),
      heartbeatAt: new Date(),
    });

    return { allowed: true };
  }

  /**
   * Releases an active session lock upon disconnect or logout.
   */
  static releaseSession(phoneNumber: string, provider: ChannelProvider): void {
    const cleanPhone = phoneNumber.replace(/\D/g, "");
    const existing = activeSessions.get(cleanPhone);
    if (existing && existing.provider === provider) {
      activeSessions.delete(cleanPhone);
    }
  }

  /**
   * Refreshes heartbeat to keep session lock active.
   */
  static heartbeat(phoneNumber: string, provider: ChannelProvider): void {
    const cleanPhone = phoneNumber.replace(/\D/g, "");
    const existing = activeSessions.get(cleanPhone);
    if (existing && existing.provider === provider) {
      existing.heartbeatAt = new Date();
    }
  }
}
