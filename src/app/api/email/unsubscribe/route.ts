import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('Supabase admin credentials missing.');
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const accountId = searchParams.get('accountId');
  const email = searchParams.get('email');

  if (!accountId || !email) {
    return new NextResponse(
      '<html><body style="font-family:sans-serif;padding:40px;text-align:center;"><h2>Link de descadastramento inválido.</h2></body></html>',
      { status: 400, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
    );
  }

  try {
    const supabase = getSupabaseAdmin();
    const cleanEmail = email.trim().toLowerCase();

    // 1. Insert into suppression list (ignore duplicate)
    await supabase
      .from('email_suppression_list')
      .upsert(
        {
          account_id: accountId,
          email: cleanEmail,
          reason: 'opt_out',
          notes: 'Descadastro voluntário via link no rodapé (LGPD)',
        },
        { onConflict: 'account_id,lower(email)', ignoreDuplicates: true }
      );

    // 2. Also pause/unsubscribe any active cadence enrollments for this lead email
    const { data: leads } = await supabase
      .from('prospecting_leads')
      .select('id')
      .eq('account_id', accountId)
      .ilike('email', cleanEmail);

    if (leads && leads.length > 0) {
      const leadIds = leads.map((l) => l.id);
      await supabase
        .from('cadence_enrollments')
        .update({ status: 'unsubscribed', updated_at: new Date().toISOString() })
        .eq('account_id', accountId)
        .in('lead_id', leadIds)
        .eq('status', 'active');
    }

    return new NextResponse(
      `<!DOCTYPE html>
      <html lang="pt-BR">
      <head><meta charset="utf-8"><title>Descadastramento Confirmado</title></head>
      <body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; background: #f9fafb;">
        <div style="background: white; padding: 40px; border-radius: 16px; border: 1px solid #e5e7eb; max-width: 440px; text-align: center; box-shadow: 0 4px 12px rgba(0,0,0,0.05);">
          <div style="width: 48px; height: 48px; border-radius: 50%; background: #ecfdf5; color: #059669; display: flex; align-items: center; justify-content: center; margin: 0 auto 16px; font-size: 24px;">✓</div>
          <h2 style="margin: 0 0 8px; color: #111827; font-size: 20px;">Descadastramento Confirmado</h2>
          <p style="color: #4b5563; font-size: 14px; line-height: 1.5; margin: 0;">
            O endereço <strong>${cleanEmail}</strong> foi removido permanentemente das nossas comunicações comerciais em conformidade com a LGPD.
          </p>
        </div>
      </body>
      </html>`,
      { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
    );
  } catch (err) {
    console.error('[Unsubscribe] Failed:', err);
    return new NextResponse('Erro ao processar solicitação', { status: 500 });
  }
}
