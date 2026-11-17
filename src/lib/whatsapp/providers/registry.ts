// ============================================================
// Provider registry — the single place the CRM resolves a
// transport from a channel's `provider` value.
//
// `meta` is the only active connector until the WAHA integration is planned
// and implemented as a new provider.
// ============================================================

import { metaProvider } from '@/lib/whatsapp/providers/meta-provider';
import { wahaProvider } from '@/lib/whatsapp/providers/waha-provider';
import {
  type ProviderCapabilities,
  type ProviderId,
  type WhatsAppProvider,
} from '@/lib/whatsapp/providers/types';

const REGISTRY: Record<ProviderId, WhatsAppProvider> = { meta: metaProvider, waha: wahaProvider };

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
  return (Object.keys(REGISTRY) as ProviderId[]).map((key) => {
    const p = REGISTRY[key];
    return {
      id: key,
      label: p.label,
      available: p.available,
      capabilities: p.capabilities,
    };
  });
}
