// ============================================================
// Provider registry — the single place the CRM resolves a
// transport from a channel's `provider` value.
//
// `meta` is the only AVAILABLE connector. `evolution` and `wuzapi`
// are declared stubs (capability-described, `available: false`) so
// the UI and callers can plan for them without any being advertised
// as working. Adding a real connector = implement the interface,
// set `available: true`, add it to `REGISTRY`.
// ============================================================

import { metaProvider } from '@/lib/whatsapp/providers/meta-provider';
import { waAkgProvider } from '@/lib/whatsapp/providers/wa-akg-provider';
import {
  type ProviderCapabilities,
  type ProviderId,
  type WhatsAppProvider,
  ProviderUnavailableError,
} from '@/lib/whatsapp/providers/types';

function declaredStub(
  id: ProviderId,
  label: string,
  capabilities: ProviderCapabilities,
): WhatsAppProvider {
  const unavailable = async (): Promise<never> => {
    throw new ProviderUnavailableError(id);
  };
  return {
    id,
    label,
    available: false,
    capabilities,
    sendText: unavailable,
    sendMedia: unavailable,
    sendTemplate: unavailable,
    sendInteractiveButtons: unavailable,
    sendInteractiveList: unavailable,
    sendReaction: unavailable,
    sendTypingIndicator: unavailable,
    getMediaUrl: unavailable,
    downloadMedia: unavailable,
    normalizeError(err) {
      const message = err instanceof Error ? err.message : String(err);
      return {
        provider: id,
        category: 'unknown',
        retryable: false,
        message,
        raw: err,
      };
    },
  };
}

// Evolution API (Baileys/Whatsmeow-based, unofficial) — QR connect,
// no Meta-approved templates. NOT implemented.
const evolutionProvider = declaredStub('evolution', 'Evolution API (não implementado)', {
  text: true,
  media: true,
  templates: false,
  qrConnect: true,
  reactions: true,
  typingIndicator: true,
  interactiveButtons: true,
  interactiveLists: true,
  statusCallbacks: true,
  inboundWebhooks: true,
  requiresApprovedTemplates: false,
});

// WuzAPI (Whatsmeow) — QR connect, no Meta-approved templates. NOT implemented.
const wuzapiProvider = declaredStub('wuzapi', 'WuzAPI / Whatsmeow (não implementado)', {
  text: true,
  media: true,
  templates: false,
  qrConnect: true,
  reactions: true,
  typingIndicator: true,
  interactiveButtons: true,
  interactiveLists: true,
  statusCallbacks: true,
  inboundWebhooks: true,
  requiresApprovedTemplates: false,
});

const REGISTRY: Record<ProviderId, WhatsAppProvider> = {
  meta: metaProvider,
  'wa-akg': waAkgProvider,
  woohub: waAkgProvider,
  evolution: evolutionProvider,
  wuzapi: wuzapiProvider,
};

/** Resolve a provider by id. Unknown/absent ids fall back to Meta. */
export function resolveProvider(id: ProviderId | null | undefined): WhatsAppProvider {
  if (id && id in REGISTRY) return REGISTRY[id];
  return metaProvider;
}

export function getProviderCapabilities(id: ProviderId | null | undefined): ProviderCapabilities {
  return resolveProvider(id).capabilities;
}

export interface ProviderDescriptor {
  id: ProviderId;
  label: string;
  available: boolean;
  capabilities: ProviderCapabilities;
}

/** Metadata for admin/marketing surfaces — never claims a stub works. */
export function listProviders(): ProviderDescriptor[] {
  return Object.values(REGISTRY).map((p) => ({
    id: p.id,
    label: p.label,
    available: p.available,
    capabilities: p.capabilities,
  }));
}
