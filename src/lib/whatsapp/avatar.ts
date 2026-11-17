import type { SupabaseClient } from '@supabase/supabase-js';

/** Provider-specific avatar fetching will be added with the next WhatsApp integration. */
export async function fetchWhatsAppProfilePic(
  _jidOrPhone: string,
  _sessionId = 'default',
): Promise<string | null> {
  return null;
}

export async function ensureContactAvatar(
  db: SupabaseClient,
  contactId: string,
  phoneOrJid: string,
  currentAvatarUrl?: string | null,
  sessionId = 'default',
): Promise<string | null> {
  const fetched = currentAvatarUrl || (await fetchWhatsAppProfilePic(phoneOrJid, sessionId));
  if (!fetched) return null;
  await db.from('contacts').update({ avatar_url: fetched, updated_at: new Date().toISOString() }).eq('id', contactId);
  return fetched;
}
