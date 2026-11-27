import { NextResponse } from 'next/server';
import { requireRole, toErrorResponse } from '@/lib/auth/account';

export async function POST(_: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await requireRole('admin'); const { id } = await params;
    const { data: campaign, error: campaignError } = await ctx.supabase.from('voice_campaigns').select('id, status, provider_account_id, from_number').eq('id', id).eq('account_id', ctx.accountId).single();
    if (campaignError || !campaign) return NextResponse.json({ error: 'Campanha não encontrada.' }, { status: 404 });
    if (!campaign.provider_account_id || !campaign.from_number) return NextResponse.json({ error: 'Configure um provedor e um número de origem antes de iniciar.' }, { status: 400 });
    if (!['draft', 'ready', 'paused'].includes(campaign.status)) return NextResponse.json({ error: `Campanha não pode ser iniciada no estado ${campaign.status}.` }, { status: 409 });
    const { data, error } = await ctx.supabase.from('voice_campaigns').update({ status: 'running', started_at: new Date().toISOString(), paused_at: null }).eq('id', id).eq('account_id', ctx.accountId).select().single();
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ campaign: data, queued: true });
  } catch (error) { return toErrorResponse(error); }
}
