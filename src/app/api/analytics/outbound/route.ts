import { NextResponse } from 'next/server';
import { getCurrentAccount, toErrorResponse } from '@/lib/auth/account';

export async function GET() {
  try {
    const ctx = await getCurrentAccount();

    const [
      { data: leads },
      { data: enrollments },
      { data: emails },
      { data: meetings },
      { data: sdrQuals },
    ] = await Promise.all([
      ctx.supabase
        .from('prospecting_leads')
        .select('id, status, score_tier, source')
        .eq('account_id', ctx.accountId),
      ctx.supabase
        .from('cadence_enrollments')
        .select('id, status')
        .eq('account_id', ctx.accountId),
      ctx.supabase
        .from('email_messages')
        .select('id, status, direction')
        .eq('account_id', ctx.accountId),
      ctx.supabase
        .from('meetings')
        .select('id, status')
        .eq('account_id', ctx.accountId),
      ctx.supabase
        .from('sdr_qualifications')
        .select('id, bant_score, stage')
        .eq('account_id', ctx.accountId),
    ]);

    const allLeads = leads || [];
    const tierA = allLeads.filter((l) => l.score_tier === 'A').length;
    const tierB = allLeads.filter((l) => l.score_tier === 'B').length;
    const tierC = allLeads.filter((l) => l.score_tier === 'C').length;
    const convertedToCrm = allLeads.filter((l) => l.status === 'converted_to_crm').length;

    const allEnrollments = enrollments || [];
    const activeEnrollments = allEnrollments.filter((e) => e.status === 'active').length;
    const repliedEnrollments = allEnrollments.filter((e) => e.status === 'replied').length;
    const replyRate =
      allEnrollments.length > 0 ? Math.round((repliedEnrollments / allEnrollments.length) * 100) : 0;

    const outboundEmails = (emails || []).filter((e) => e.direction === 'outbound');
    const sentEmails = outboundEmails.filter((e) => e.status === 'sent' || e.status === 'delivered').length;

    const allMeetings = meetings || [];
    const scheduledMeetings = allMeetings.filter((m) => m.status === 'scheduled').length;
    const completedMeetings = allMeetings.filter((m) => m.status === 'completed').length;

    const allSdr = sdrQuals || [];
    const handedOffSdr = allSdr.filter((s) => s.bant_score >= 70 || s.stage === 'handed_off' || s.stage === 'scheduling').length;

    return NextResponse.json({
      prospecting: {
        total: allLeads.length,
        tierA,
        tierB,
        tierC,
        convertedToCrm,
      },
      cadences: {
        totalEnrollments: allEnrollments.length,
        active: activeEnrollments,
        replied: repliedEnrollments,
        replyRate,
      },
      emails: {
        totalOutbound: outboundEmails.length,
        sent: sentEmails,
      },
      meetings: {
        total: allMeetings.length,
        scheduled: scheduledMeetings,
        completed: completedMeetings,
      },
      sdr: {
        totalEvaluated: allSdr.length,
        qualifiedBant: handedOffSdr,
      },
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}
