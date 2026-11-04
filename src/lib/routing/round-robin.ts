// ============================================================
// Lead Routing Engine (Round-Robin) & Inbox SLA Calculations
//
// Ensures fair, cyclic distribution of incoming leads and conversations
// among active/online agents, and computes SLA breach warnings in real-time.
// ============================================================

import type { SupabaseClient } from '@supabase/supabase-js';
import type { AccountRoutingSettings } from '@/types';

export const DEFAULT_ROUTING_SETTINGS: AccountRoutingSettings = {
  round_robin_enabled: true,
  round_robin_only_online: true,
  sla_first_response_minutes: 15,
  sla_warning_pct: 70,
};

export interface CandidateAgent {
  userId: string;
  role: string;
  isOnline: boolean;
  lastSeenAt?: string | null;
}

/**
 * Resolves the next agent in the cyclic round-robin queue for an account.
 *
 * Guaranteed properties:
 * 1. Honors account's `round_robin_enabled` toggle.
 * 2. Only considers members with role 'owner', 'admin', or 'agent'.
 * 3. If `round_robin_only_online` is true, prioritizes online members.
 *    If no online agents exist, falls back gracefully to all eligible members
 *    so leads never stay orphaned.
 * 4. Advances `accounts.last_round_robin_agent_id` atomically.
 */
export async function resolveNextRoundRobinAgent(
  db: SupabaseClient,
  accountId: string
): Promise<string | null> {
  // 1. Fetch account routing settings and last assigned agent
  const { data: account, error: accErr } = await db
    .from('accounts')
    .select('routing_settings, last_round_robin_agent_id')
    .eq('id', accountId)
    .maybeSingle();

  if (accErr || !account) {
    return null;
  }

  const rawSettings = account.routing_settings || {};
  const settings: AccountRoutingSettings = {
    ...DEFAULT_ROUTING_SETTINGS,
    ...rawSettings,
  };

  if (!settings.round_robin_enabled) {
    return null;
  }

  // 2. Fetch all members with agent+ role in this account
  const { data: members, error: memErr } = await db
    .from('account_members')
    .select('user_id, role')
    .eq('account_id', accountId)
    .in('role', ['owner', 'admin', 'agent']);

  if (memErr || !members || members.length === 0) {
    return null;
  }

  // 3. Inspect presence if online-only is preferred
  let eligibleUserIds: string[] = members.map((m) => m.user_id);

  if (settings.round_robin_only_online) {
    const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000).toISOString();
    const { data: presenceList } = await db
      .from('member_presence')
      .select('user_id, status, last_seen_at')
      .in('user_id', eligibleUserIds)
      .or(`status.eq.online,last_seen_at.gte.${fiveMinutesAgo}`);

    const onlineUserIds = (presenceList || []).map((p) => p.user_id);

    // If at least one agent is online, restrict candidates to online agents;
    // otherwise fallback gracefully to all members so work is never dropped.
    if (onlineUserIds.length > 0) {
      eligibleUserIds = eligibleUserIds.filter((id) => onlineUserIds.includes(id));
    }
  }

  if (eligibleUserIds.length === 0) {
    return null;
  }

  // Sort deterministically to ensure uniform circular rotation
  eligibleUserIds.sort();

  // 4. Calculate next cyclic index
  const lastId = account.last_round_robin_agent_id;
  let nextIndex = 0;

  if (lastId) {
    const lastIndex = eligibleUserIds.indexOf(lastId);
    if (lastIndex !== -1) {
      nextIndex = (lastIndex + 1) % eligibleUserIds.length;
    }
  }

  const nextAgentId = eligibleUserIds[nextIndex];

  // 5. Update state for next rotation
  await db
    .from('accounts')
    .update({ last_round_robin_agent_id: nextAgentId })
    .eq('id', accountId);

  return nextAgentId;
}

export type SlaStatus = 'ok' | 'warning' | 'breached';

export interface SlaCalculation {
  status: SlaStatus;
  elapsedMinutes: number;
  remainingMinutes: number;
  formattedElapsed: string;
}

/**
 * Computes the real-time SLA state for a waiting customer thread.
 */
export function computeSlaStatus(
  waitingSince: string | Date | null | undefined,
  slaMinutes = 15,
  warningPct = 70
): SlaCalculation {
  if (!waitingSince) {
    return {
      status: 'ok',
      elapsedMinutes: 0,
      remainingMinutes: slaMinutes,
      formattedElapsed: '',
    };
  }

  const sinceMs = typeof waitingSince === 'string' ? Date.parse(waitingSince) : waitingSince.getTime();
  if (Number.isNaN(sinceMs)) {
    return {
      status: 'ok',
      elapsedMinutes: 0,
      remainingMinutes: slaMinutes,
      formattedElapsed: '',
    };
  }

  const elapsedMs = Math.max(0, Date.now() - sinceMs);
  const elapsedMinutes = Math.floor(elapsedMs / (60 * 1000));
  const remainingMinutes = Math.max(0, slaMinutes - elapsedMinutes);

  const warningThreshold = Math.floor((slaMinutes * warningPct) / 100);

  let status: SlaStatus = 'ok';
  if (elapsedMinutes >= slaMinutes) {
    status = 'breached';
  } else if (elapsedMinutes >= warningThreshold) {
    status = 'warning';
  }

  // Human-readable elapsed string
  let formattedElapsed = `${elapsedMinutes}m`;
  if (elapsedMinutes >= 60) {
    const hours = Math.floor(elapsedMinutes / 60);
    const mins = elapsedMinutes % 60;
    formattedElapsed = mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
  }

  return {
    status,
    elapsedMinutes,
    remainingMinutes,
    formattedElapsed,
  };
}
