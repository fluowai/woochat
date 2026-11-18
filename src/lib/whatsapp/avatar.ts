import type { SupabaseClient } from '@supabase/supabase-js';
import { wahaSessions, chatId } from './providers/waha-provider';

/**
 * Fetches contact or group profile picture from WhatsApp via WAHA HTTP API.
 * Handles both personal contacts (@c.us / phone) and groups (@g.us).
 */
export async function fetchWhatsAppProfilePic(
  jidOrPhone: string,
  sessionId = 'default'
): Promise<string | null> {
  const trimmed = String(jidOrPhone || '').trim();
  if (!trimmed) return null;

  try {
    const targetChatId = chatId(trimmed);
    const res = await wahaSessions.getProfilePicture(sessionId, targetChatId);
    if (res?.profilePictureURL) {
      return res.profilePictureURL;
    }

    // For groups, try getChat or getGroups metadata
    if (trimmed.endsWith('@g.us')) {
      const chat = await wahaSessions.getChat(sessionId, trimmed);
      if (chat?.picture) return chat.picture;
    }
  } catch {
    // Best-effort avatar fetch
  }
  return null;
}

export async function ensureContactAvatar(
  db: SupabaseClient,
  contactId: string,
  phoneOrJid: string,
  currentAvatarUrl?: string | null,
  sessionId = 'default'
): Promise<string | null> {
  const fetched =
    currentAvatarUrl || (await fetchWhatsAppProfilePic(phoneOrJid, sessionId));
  if (!fetched) return null;

  await db
    .from('contacts')
    .update({ avatar_url: fetched, updated_at: new Date().toISOString() })
    .eq('id', contactId);
  return fetched;
}
