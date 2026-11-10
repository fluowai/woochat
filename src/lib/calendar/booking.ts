import { createClient } from '@supabase/supabase-js';
import { getTenantIntegrationCredentials } from '@/lib/integrations/tenant-integrations';

function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('Supabase admin credentials missing.');
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}

export interface BookMeetingInput {
  accountId: string;
  title: string;
  scheduledStart: string; // ISO string
  scheduledEnd: string;   // ISO string
  contactId?: string;
  leadId?: string;
  dealId?: string;
  assignedUserId?: string;
  meetingUrl?: string;
  notes?: string;
  attendeeEmail?: string;
}

export interface BookMeetingResult {
  success: boolean;
  meeting?: any;
  conflict?: boolean;
  error?: string;
}

/**
 * Checks whether the proposed time slot overlaps any active scheduled meetings.
 */
export function hasTimeConflict(
  existingMeetings: { scheduled_start: string; scheduled_end: string }[],
  proposedStart: Date,
  proposedEnd: Date
): boolean {
  const startMs = proposedStart.getTime();
  const endMs = proposedEnd.getTime();
  return existingMeetings.some((m) => {
    const mStart = new Date(m.scheduled_start).getTime();
    const mEnd = new Date(m.scheduled_end).getTime();
    return mStart < endMs && mEnd > startMs;
  });
}

export async function bookMeeting(input: BookMeetingInput): Promise<BookMeetingResult> {
  const supabase = getSupabaseAdmin();
  const start = new Date(input.scheduledStart);
  const end = new Date(input.scheduledEnd);

  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
    return { success: false, error: 'Intervalo de horário inválido para agendamento.' };
  }

  // 1. Check conflicts for this account
  const { data: overlapping } = await supabase
    .from('meetings')
    .select('id, scheduled_start, scheduled_end')
    .eq('account_id', input.accountId)
    .eq('status', 'scheduled')
    .lt('scheduled_start', end.toISOString())
    .gt('scheduled_end', start.toISOString());

  if (overlapping && hasTimeConflict(overlapping, start, end)) {
    return {
      success: false,
      conflict: true,
      error: 'Já existe uma reunião agendada neste mesmo horário.',
    };
  }

  // 2. Check external calendar integration
  let provider: 'internal' | 'google_calendar' | 'cal_com' | 'calendly' = 'internal';
  let meetingUrl = input.meetingUrl || '';
  let externalEventId: string | null = null;

  const calIntegration = await getTenantIntegrationCredentials(input.accountId, 'calendar');
  const calCreds = calIntegration?.credentials ?? {};
  const calCfg = calIntegration?.config ?? {};
  const calProvider = String(calCfg.provider || calCreds.provider || '').toLowerCase();
  const calApiKey = String(calCreds.apiKey || '').trim();
  const calBookingUrl = String(calCreds.bookingUrl || calCfg.bookingUrl || '').trim();
  const calAccessToken = String(calCreds.accessToken || '').trim();

  if (calProvider === 'cal_com' || calApiKey || calBookingUrl) {
    provider = calBookingUrl.includes('calendly.com') ? 'calendly' : 'cal_com';
    if (!meetingUrl && calBookingUrl) {
      meetingUrl = calBookingUrl;
    }
  } else if (calAccessToken) {
    provider = 'google_calendar';
    try {
      const gcalRes = await fetch(
        'https://www.googleapis.com/calendar/v3/calendars/primary/events?conferenceDataVersion=1',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${calAccessToken}`,
          },
          body: JSON.stringify({
            summary: input.title,
            description: input.notes || 'Reunião comercial agendada via Wootech CRM',
            start: { dateTime: start.toISOString() },
            end: { dateTime: end.toISOString() },
            attendees: input.attendeeEmail ? [{ email: input.attendeeEmail }] : undefined,
          }),
        }
      );
      if (gcalRes.ok) {
        const eventData = await gcalRes.json();
        externalEventId = eventData.id;
        meetingUrl = eventData.hangoutLink || eventData.htmlLink || meetingUrl;
      }
    } catch (err) {
      console.warn('[Calendar] Google Calendar sync warning:', err);
    }
  }

  // 3. Persist meeting
  const { data: meeting, error } = await supabase
    .from('meetings')
    .insert({
      account_id: input.accountId,
      contact_id: input.contactId || null,
      lead_id: input.leadId || null,
      deal_id: input.dealId || null,
      assigned_user_id: input.assignedUserId || null,
      title: input.title,
      scheduled_start: start.toISOString(),
      scheduled_end: end.toISOString(),
      meeting_url: meetingUrl || null,
      provider,
      external_event_id: externalEventId,
      status: 'scheduled',
      notes: input.notes || null,
    })
    .select()
    .single();

  if (error) {
    return { success: false, error: error.message };
  }

  return { success: true, meeting };
}
