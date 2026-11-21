import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/admin-client";
import { normalizeBillingWebhook } from "@/lib/payments/abacatepay";
import { resumeFlowRunAfterPayment } from "@/lib/flows/payment-resume";

export async function POST(request: Request) {
  const expected = process.env.ABACATEPAY_WEBHOOK_SECRET;
  if (expected && request.headers.get("x-webhook-secret") !== expected) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const event = normalizeBillingWebhook(await request.json());
  if (!event.billingId) return NextResponse.json({ ok: true, ignored: true });
  const status = event.status?.includes("PAID") || event.status === "COMPLETED" ? "PAID" : event.status;
  const db = supabaseAdmin();
  const { data: payment } = await db.from("pix_payments").select("*").eq("provider", "abacatepay").eq("provider_billing_id", event.billingId).maybeSingle();
  if (!payment) return NextResponse.json({ ok: true, ignored: true });
  await db.from("pix_payments").update({ status: status ?? payment.status, paid_at: status === "PAID" ? new Date().toISOString() : payment.paid_at, updated_at: new Date().toISOString() }).eq("id", payment.id);
  if (status === "PAID" && payment.flow_run_id) await resumeFlowRunAfterPayment(db, payment);
  return NextResponse.json({ ok: true });
}
