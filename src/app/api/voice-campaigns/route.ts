import { NextResponse } from 'next/server';
import { getCurrentAccount, requireRole, toErrorResponse } from '@/lib/auth/account';

export async function GET() {
  try {
    const ctx = await getCurrentAccount();
    const { data, error } = await ctx.supabase.from('voice_campaigns').select('*, voice_provider_accounts(id, display_name, provider, status)').eq('account_id', ctx.accountId).order('created_at', { ascending: false });
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ campaigns: data || [] });
  } catch (error) { return toErrorResponse(error); }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireRole('admin');
    const body = await request.json().catch(() => ({}));
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (!name) return NextResponse.json({ error: 'Nome da campanha é obrigatório.' }, { status: 400 });
    const { data, error } = await ctx.supabase.from('voice_campaigns').insert({ account_id: ctx.accountId, name, description: body.description || null, provider_account_id: body.providerAccountId || null, agent_id: body.agentId || null, from_number: body.fromNumber || null, campaign_type: body.campaignType || 'sdr', dial_mode: body.dialMode || 'progressive', concurrency_limit: Math.max(1, Number(body.concurrencyLimit || 1)), daily_call_limit: Math.max(1, Number(body.dailyCallLimit || 100)), max_attempts: Math.max(1, Number(body.maxAttempts || 3)), agent_config: body.agentConfig || {} }).select().single();
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ campaign: data }, { status: 201 });
  } catch (error) { return toErrorResponse(error); }
}
