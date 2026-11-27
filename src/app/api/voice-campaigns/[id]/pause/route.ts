import { NextResponse } from 'next/server';
import { requireRole, toErrorResponse } from '@/lib/auth/account';

export async function POST(_: Request, { params }: { params: Promise<{ id: string }> }) {
  try { const ctx = await requireRole('admin'); const { id } = await params; const { data, error } = await ctx.supabase.from('voice_campaigns').update({ status: 'paused', paused_at: new Date().toISOString() }).eq('id', id).eq('account_id', ctx.accountId).in('status', ['running', 'ready']).select().single(); if (error) return NextResponse.json({ error: error.message }, { status: 400 }); return NextResponse.json({ campaign: data }); } catch (error) { return toErrorResponse(error); }
}
