import { NextResponse } from 'next/server';
import { getCurrentAccount, toErrorResponse } from '@/lib/auth/account';
import { bookMeeting } from '@/lib/calendar/booking';

export async function GET() {
  try {
    const ctx = await getCurrentAccount();

    const { data: meetings, error } = await ctx.supabase
      .from('meetings')
      .select('*, contacts(name, phone, email), prospecting_leads(name, trade_name)')
      .eq('account_id', ctx.accountId)
      .order('scheduled_start', { ascending: true })
      .limit(100);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ meetings: meetings || [] });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await getCurrentAccount();
    const body = await request.json().catch(() => ({}));

    const {
      title,
      scheduledStart,
      scheduledEnd,
      contactId,
      leadId,
      dealId,
      meetingUrl,
      notes,
      attendeeEmail,
    } = body;

    if (!title || !scheduledStart || !scheduledEnd) {
      return NextResponse.json(
        { error: 'Título, início e término da reunião são obrigatórios.' },
        { status: 400 }
      );
    }

    const result = await bookMeeting({
      accountId: ctx.accountId,
      title,
      scheduledStart,
      scheduledEnd,
      contactId,
      leadId,
      dealId,
      assignedUserId: ctx.userId,
      meetingUrl,
      notes,
      attendeeEmail,
    });

    if (!result.success) {
      return NextResponse.json(
        { error: result.error, conflict: result.conflict },
        { status: result.conflict ? 409 : 400 }
      );
    }

    return NextResponse.json({
      success: true,
      meeting: result.meeting,
      message: 'Reunião agendada com sucesso!',
    }, { status: 201 });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function PATCH(request: Request) {
  try {
    const ctx = await getCurrentAccount();
    const body = await request.json().catch(() => ({}));
    const { id, status, notes } = body;

    if (!id || !status) {
      return NextResponse.json({ error: 'ID e status são obrigatórios.' }, { status: 400 });
    }

    const { data, error } = await ctx.supabase
      .from('meetings')
      .update({ status, ...(notes !== undefined ? { notes } : {}) })
      .eq('id', id)
      .eq('account_id', ctx.accountId)
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ meeting: data, success: true });
  } catch (err) {
    return toErrorResponse(err);
  }
}
