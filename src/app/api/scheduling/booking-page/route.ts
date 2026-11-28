import { NextResponse } from 'next/server';
import { requireRole, toErrorResponse } from '@/lib/auth/account';
import { supabaseAdmin } from '@/lib/automations/admin-client';
import { randomBytes } from 'node:crypto';

export async function POST() {
  try {
    const ctx = await requireRole('admin');
    const token = randomBytes(18).toString('base64url');
    const { data, error } = await supabaseAdmin()
      .from('scheduling_booking_pages')
      .upsert(
        { account_id: ctx.accountId, token },
        { onConflict: 'account_id' }
      )
      .select('token,title')
      .single();
    if (error)
      return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json(
      {
        page: data,
        url: `${process.env.NEXT_PUBLIC_SITE_URL || ''}/agenda/${data.token}`,
      },
      { status: 201 }
    );
  } catch (error) {
    return toErrorResponse(error);
  }
}
