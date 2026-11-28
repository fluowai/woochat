import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/automations/admin-client';
import { bookMeeting } from '@/lib/calendar/booking';

type Params = { params: Promise<{ token: string }> };
async function resolve(token: string) {
  const db = supabaseAdmin();
  const { data: page } = await db
    .from('scheduling_booking_pages')
    .select('account_id,title,is_active')
    .eq('token', token)
    .eq('is_active', true)
    .maybeSingle();
  return page;
}

export async function GET(request: Request, { params }: Params) {
  const page = await resolve((await params).token);
  if (!page)
    return NextResponse.json(
      { error: 'Agenda não encontrada.' },
      { status: 404 }
    );
  const url = new URL(request.url);
  const date = url.searchParams.get('date');
  const db = supabaseAdmin();
  const [services, staff, availability, meetings] = await Promise.all([
    db
      .from('scheduling_services')
      .select('id,name,description,duration_minutes,price,buffer_minutes')
      .eq('account_id', page.account_id)
      .eq('is_active', true)
      .order('name'),
    db
      .from('scheduling_staff')
      .select('id,name,role')
      .eq('account_id', page.account_id)
      .eq('is_active', true)
      .order('name'),
    db
      .from('scheduling_availability')
      .select('weekday,start_time,end_time,staff_id,timezone')
      .eq('account_id', page.account_id)
      .eq('is_active', true),
    date
      ? db
          .from('meetings')
          .select('scheduled_start,scheduled_end,staff_id')
          .eq('account_id', page.account_id)
          .eq('status', 'scheduled')
          .gte('scheduled_start', `${date}T00:00:00.000Z`)
          .lt('scheduled_start', `${date}T23:59:59.999Z`)
      : Promise.resolve({ data: [], error: null }),
  ]);
  return NextResponse.json({
    title: page.title,
    services: services.data ?? [],
    staff: staff.data ?? [],
    availability: availability.data ?? [],
    meetings: meetings.data ?? [],
  });
}

export async function POST(request: Request, { params }: Params) {
  const page = await resolve((await params).token);
  if (!page)
    return NextResponse.json(
      { error: 'Agenda não encontrada.' },
      { status: 404 }
    );
  const body = await request.json().catch(() => ({}));
  const name = String(body.name || '').trim();
  const phone = String(body.phone || '').trim();
  const serviceId = String(body.serviceId || '');
  const staffId = body.staffId ? String(body.staffId) : null;
  const start = String(body.scheduledStart || '');
  if (!name || !phone || !serviceId || !start)
    return NextResponse.json(
      { error: 'Nome, telefone, serviço e horário são obrigatórios.' },
      { status: 400 }
    );
  const db = supabaseAdmin();
  const { data: service } = await db
    .from('scheduling_services')
    .select('id,name,duration_minutes,price')
    .eq('id', serviceId)
    .eq('account_id', page.account_id)
    .eq('is_active', true)
    .single();
  if (!service)
    return NextResponse.json(
      { error: 'Serviço indisponível.' },
      { status: 400 }
    );
  const { data: owner } = await db
    .from('profiles')
    .select('user_id')
    .eq('account_id', page.account_id)
    .limit(1)
    .maybeSingle();
  let contact: { id: string } | null = null;
  if (owner?.user_id) {
    const existing = await db
      .from('contacts')
      .select('id')
      .eq('account_id', page.account_id)
      .eq('phone', phone)
      .limit(1)
      .maybeSingle();
    if (existing.data) contact = existing.data;
    else {
      const created = await db
        .from('contacts')
        .insert({
          account_id: page.account_id,
          user_id: owner.user_id,
          phone,
          name,
          email: body.email ? String(body.email) : null,
        })
        .select('id')
        .single();
      contact = created.data;
    }
  }
  const end = new Date(
    new Date(start).getTime() + Number(service.duration_minutes) * 60000
  ).toISOString();
  const result = await bookMeeting({
    accountId: page.account_id,
    title: service.name,
    scheduledStart: start,
    scheduledEnd: end,
    contactId: contact?.id,
    notes: body.notes ? String(body.notes) : undefined,
  });
  if (!result.success)
    return NextResponse.json(
      { error: result.error, conflict: result.conflict },
      { status: result.conflict ? 409 : 400 }
    );
  if (staffId)
    await db
      .from('meetings')
      .update({ staff_id: staffId, service_id: service.id })
      .eq('id', result.meeting.id)
      .eq('account_id', page.account_id);
  return NextResponse.json(
    { success: true, meetingId: result.meeting.id },
    { status: 201 }
  );
}
