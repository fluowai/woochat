// ============================================================
// WhatsApp Profile Picture / Avatar Resolver
//
// Fetches the real WhatsApp CDN profile photo for any contact or group
// from WA-AKG (WooHub Baileys) and caches it in public.contacts.
// ============================================================

import type { SupabaseClient } from '@supabase/supabase-js';

function getCandidates(sessionId: string, jid: string): string[] {
  const meowBase = (process.env.WHATSMEOW_BASE_URL || '').replace(/\/+$/, '');
  const envBase = (process.env.WA_AKG_BASE_URL || '').replace(/\/+$/, '');
  const encodedJid = encodeURIComponent(jid);
  const candidates: string[] = [];

  if (meowBase) {
    candidates.push(`${meowBase}/api/chat/${sessionId}/${encodedJid}/profile-picture`);
  }
  if (envBase) {
    candidates.push(`${envBase}/api/chat/${sessionId}/${encodedJid}/profile-picture`);
  }
  // Internal Docker container on woo-network
  candidates.push(`http://woocrm-whatsmeow:3001/api/chat/${sessionId}/${encodedJid}/profile-picture`);
  candidates.push(`http://woocrm-wa-akg:3001/api/chat/${sessionId}/${encodedJid}/profile-picture`);
  // External host fallback
  candidates.push(`http://core.wootech.com.br:3001/api/chat/${sessionId}/${encodedJid}/profile-picture`);

  return candidates;
}

/**
 * Fetches the contact or group profile picture URL directly from WhatsApp via WA-AKG.
 */
export async function fetchWhatsAppProfilePic(
  jidOrPhone: string,
  sessionId = 'session_629b94f7'
): Promise<string | null> {
  if (!jidOrPhone) return null;

  let jid = jidOrPhone.trim();
  if (!jid.includes('@')) {
    const digits = jid.replace(/\D/g, '');
    if (!digits) return null;
    jid = `${digits}@s.whatsapp.net`;
  }

  const apiKey = process.env.WA_AKG_API_KEY || 'wootech-akg-secret-key-123';
  const urls = getCandidates(sessionId, jid);

  for (const url of urls) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-API-Key': apiKey,
        },
        signal: AbortSignal.timeout(4000),
      });

      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        if (data?.profilePicUrl && typeof data.profilePicUrl === 'string' && data.profilePicUrl.startsWith('http')) {
          return data.profilePicUrl;
        }
      }
    } catch {
      // Continue to next candidate
    }
  }

  return null;
}

/**
 * Ensures a contact has an avatar URL. If missing, fetches from WhatsApp and saves to DB.
 */
export async function ensureContactAvatar(
  db: SupabaseClient,
  contactId: string,
  phoneOrJid: string,
  currentAvatarUrl?: string | null,
  sessionId = 'session_629b94f7'
): Promise<string | null> {
  if (currentAvatarUrl) return currentAvatarUrl;

  const fetched = await fetchWhatsAppProfilePic(phoneOrJid, sessionId);
  if (fetched) {
    try {
      await db
        .from('contacts')
        .update({ avatar_url: fetched, updated_at: new Date().toISOString() })
        .eq('id', contactId);
    } catch (err) {
      console.warn('[avatar] Failed to persist avatar_url to DB:', err);
    }
    return fetched;
  }

  return null;
}
