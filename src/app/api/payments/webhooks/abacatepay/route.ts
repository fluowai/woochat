import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/flows/admin-client";
import { normalizeBillingWebhook } from "@/lib/payments/abacatepay";
import { resumeFlowRunAfterPayment } from "@/lib/flows/payment-resume";

export async function POST(request: Request) {
  const expected = process.env.ABACATEPAY_WEBHOOK_SECRET;
  const supplied = request.headers.get("x-webhook-secret");
  // A payment webhook must never be left open in production. Local
  // development can omit the secret, but deployed environments must set it.
  if (process.env.NODE_ENV === "production" && !expected) {
    return NextResponse.json({ error: "webhook_not_configured" }, { status: 503 });
  }
  if (expected && supplied !== expected) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const event = normalizeBillingWebhook(await request.json());
  if (!event.billingId) return NextResponse.json({ ok: true, ignored: true });
  const status = event.status?.includes("PAID") || event.status === "COMPLETED" ? "PAID" : event.status;
  const db = supabaseAdmin();
  const { data: payment } = await db.from("pix_payments").select("*").eq("provider", "abacatepay").eq("provider_billing_id", event.billingId).maybeSingle();
  if (!payment) return NextResponse.json({ ok: true, ignored: true });
  // Provider retries are expected. Only the first transition to PAID may
  // resume the flow, otherwise a repeated webhook could send the confirmation
  // message and advance the same customer twice.
  const firstPaidTransition = status === "PAID" && payment.status !== "PAID";
  await db.from("pix_payments").update({ status: status ?? payment.status, paid_at: firstPaidTransition ? new Date().toISOString() : payment.paid_at, updated_at: new Date().toISOString() }).eq("id", payment.id).neq("status", "PAID");
  if (firstPaidTransition && payment.flow_run_id) await resumeFlowRunAfterPayment(db, payment);
  return NextResponse.json({ ok: true });
}
