import { NextResponse } from 'next/server';
import { getCurrentAccount, toErrorResponse } from '@/lib/auth/account';
import { enrollLeadInCadence } from '@/lib/cadences/engine';

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await getCurrentAccount();
    const { id: cadenceId } = await params;
    const body = await request.json().catch(() => ({}));
    const { leadIds, contactIds } = body as {
      leadIds?: string[];
      contactIds?: string[];
    };

    if ((!leadIds || leadIds.length === 0) && (!contactIds || contactIds.length === 0)) {
      return NextResponse.json({ error: 'Nenhum lead ou contato selecionado para matrícula.' }, { status: 400 });
    }

    let enrolledCount = 0;
    let alreadyEnrolledCount = 0;

    // Enroll leads
    if (leadIds && Array.isArray(leadIds)) {
      for (const leadId of leadIds) {
        try {
          const res = await enrollLeadInCadence(ctx.accountId, cadenceId, leadId);
          if (res.alreadyEnrolled) {
            alreadyEnrolledCount++;
          } else {
            enrolledCount++;
          }
        } catch (e) {
          console.warn(`[CadenceEnroll] Failed to enroll lead ${leadId}:`, e);
        }
      }
    }

    return NextResponse.json({
      success: true,
      enrolled: enrolledCount,
      alreadyEnrolled: alreadyEnrolledCount,
      message: `${enrolledCount} contato(s) matriculado(s) com sucesso na cadência.${
        alreadyEnrolledCount > 0 ? ` (${alreadyEnrolledCount} já estavam ativos)` : ''
      }`,
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}
