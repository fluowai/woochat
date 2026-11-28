import { NextResponse } from 'next/server';
import {
  getCurrentAccount,
  requireRole,
  toErrorResponse,
} from '@/lib/auth/account';

export async function GET() {
  try {
    const ctx = await getCurrentAccount();
    const [services, staff, availability] = await Promise.all([
      ctx.supabase
        .from('scheduling_services')
        .select('*')
        .eq('account_id', ctx.accountId)
        .order('name'),
      ctx.supabase
        .from('scheduling_staff')
        .select('*, scheduling_staff_services(service_id)')
        .eq('account_id', ctx.accountId)
        .order('name'),
      ctx.supabase
        .from('scheduling_availability')
        .select('*')
        .eq('account_id', ctx.accountId)
        .order('weekday')
        .order('start_time'),
    ]);
    const error = services.error || staff.error || availability.error;
    if (error)
      return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({
      services: services.data ?? [],
      staff: staff.data ?? [],
      availability: availability.data ?? [],
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireRole('admin');
    const body = await request.json().catch(() => ({}));
    const { services = [], staff = [], availability = [] } = body;
    if (
      !Array.isArray(services) ||
      !Array.isArray(staff) ||
      !Array.isArray(availability)
    ) {
      return NextResponse.json(
        { error: 'A configuração da agenda precisa ser uma lista válida.' },
        { status: 400 }
      );
    }
    await ctx.supabase
      .from('scheduling_availability')
      .delete()
      .eq('account_id', ctx.accountId);
    const existingStaff = await ctx.supabase
      .from('scheduling_staff')
      .select('id')
      .eq('account_id', ctx.accountId);
    if (existingStaff.data?.length)
      await ctx.supabase
        .from('scheduling_staff_services')
        .delete()
        .in(
          'staff_id',
          existingStaff.data.map((row) => row.id)
        );
    const serviceRows = services
      .filter((s: Record<string, unknown>) => String(s.name ?? '').trim())
      .map((s: Record<string, unknown>) => ({
        account_id: ctx.accountId,
        name: String(s.name).trim(),
        description: s.description ? String(s.description) : null,
        duration_minutes: Number(s.duration_minutes ?? 60),
        price: s.price === '' || s.price == null ? null : Number(s.price),
        buffer_minutes: Number(s.buffer_minutes ?? 0),
      }));
    const staffRows = staff
      .filter((s: Record<string, unknown>) => String(s.name ?? '').trim())
      .map((s: Record<string, unknown>) => ({
        account_id: ctx.accountId,
        name: String(s.name).trim(),
        role: s.role ? String(s.role) : null,
      }));
    const insertedServices = serviceRows.length
      ? await ctx.supabase
          .from('scheduling_services')
          .upsert(serviceRows, { onConflict: 'account_id,name' })
          .select('id,name')
      : { data: [], error: null };
    if (insertedServices.error)
      return NextResponse.json(
        { error: insertedServices.error.message },
        { status: 400 }
      );
    const insertedStaff = staffRows.length
      ? await ctx.supabase
          .from('scheduling_staff')
          .insert(staffRows)
          .select('id,name')
      : { data: [], error: null };
    if (insertedStaff.error)
      return NextResponse.json(
        { error: insertedStaff.error.message },
        { status: 400 }
      );
    if (insertedStaff.data?.length && insertedServices.data?.length) {
      const links = insertedStaff.data.flatMap((member) =>
        insertedServices.data!.map((service) => ({
          staff_id: member.id,
          service_id: service.id,
        }))
      );
      const linkResult = await ctx.supabase
        .from('scheduling_staff_services')
        .insert(links);
      if (linkResult.error)
        return NextResponse.json(
          { error: linkResult.error.message },
          { status: 400 }
        );
    }
    const availabilityRows = availability.map((a: Record<string, unknown>) => ({
      account_id: ctx.accountId,
      weekday: Number(a.weekday),
      start_time: String(a.start_time),
      end_time: String(a.end_time),
      staff_id: a.staff_id || null,
      timezone: String(a.timezone || 'America/Sao_Paulo'),
    }));
    if (availabilityRows.length) {
      const result = await ctx.supabase
        .from('scheduling_availability')
        .insert(availabilityRows);
      if (result.error)
        return NextResponse.json(
          { error: result.error.message },
          { status: 400 }
        );
    }
    return NextResponse.json(
      {
        success: true,
        services: insertedServices.data ?? [],
        staff: insertedStaff.data ?? [],
      },
      { status: 201 }
    );
  } catch (error) {
    return toErrorResponse(error);
  }
}
