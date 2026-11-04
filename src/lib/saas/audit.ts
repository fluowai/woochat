import type { SupabaseClient } from '@supabase/supabase-js'

export interface AuditLogInput {
  accountId?: string | null
  actorId?: string | null
  action: string
  targetType: string
  targetId?: string | null
  details?: Record<string, unknown>
}

export async function recordAuditLog(
  supabase: SupabaseClient,
  input: AuditLogInput,
): Promise<boolean> {
  try {
    const { error } = await supabase.from('audit_log').insert({
      account_id: input.accountId ?? null,
      actor_id: input.actorId ?? null,
      action: input.action,
      target_type: input.targetType,
      target_id: input.targetId ?? null,
      details: input.details ?? {},
    })
    return !error
  } catch {
    return false
  }
}
