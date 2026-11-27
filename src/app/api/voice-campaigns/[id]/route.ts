import { NextResponse } from 'next/server';
import { getCurrentAccount, requireRole, toErrorResponse } from '@/lib/auth/account';

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  try { const ctx = await getCurrentAccount(); const { id } = await params; const { data, error } = await ctx.supabase.from('voice_campaigns').select('*, voice_campaign_contacts(*), voice_calls(*)').eq('id', id).eq('account_id', ctx.accountId).single(); if (error) return NextResponse.json({ error: error.message }, { status: 404 }); return NextResponse.json({ campaign: data }); } catch (error) { return toErrorResponse(error); }
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try { const ctx = await requireRole('admin'); const { id } = await params; const body = await request.json().catch(() => ({})); const allowed = ['name','description','status','provider_account_id','agent_id','from_number','dial_mode','concurrency_limit','daily_call_limit','max_attempts','business_hours','recording_policy','consent_policy','agent_config']; const update = Object.fromEntries(Object.entries(body).filter(([key]) => allowed.includes(key))); const { data, error } = await ctx.supabase.from('voice_campaigns').update(update).eq('id', id).eq('account_id', ctx.accountId).select().single(); if (error) return NextResponse.json({ error: error.message }, { status: 400 }); return NextResponse.json({ campaign: data }); } catch (error) { return toErrorResponse(error); }
}
