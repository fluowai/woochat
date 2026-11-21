import { randomUUID } from "node:crypto";

const API_URL = "https://api.abacatepay.com/v1";

export type PixBilling = {
  provider: "abacatepay";
  providerBillingId: string;
  status: string;
  amountCents: number;
  currency: string;
  checkoutUrl: string | null;
  qrCodeText: string | null;
  qrCodeUrl: string | null;
  raw: unknown;
};

function asRecord(value: unknown): Record<string, any> {
  return value && typeof value === "object" ? (value as Record<string, any>) : {};
}

export async function createPixBilling(input: {
  amountCents: number;
  description: string;
  customer?: { name?: string; email?: string; cellphone?: string; taxId?: string };
  metadata: Record<string, string>;
}): Promise<PixBilling> {
  const key = process.env.ABACATEPAY_API_KEY;
  if (!key) throw new Error("ABACATEPAY_API_KEY não configurada");
  if (!Number.isInteger(input.amountCents) || input.amountCents <= 0) {
    throw new Error("Valor PIX inválido");
  }

  const response = await fetch(`${API_URL}/billing/create`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      frequency: "ONE_TIME",
      methods: ["PIX"],
      products: [{ externalId: input.metadata.flow_run_id ?? randomUUID(), name: input.description, quantity: 1, price: input.amountCents }],
      customer: input.customer,
      metadata: input.metadata,
    }),
    signal: AbortSignal.timeout(15_000),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`AbacatePay ${response.status}: ${JSON.stringify(body).slice(0, 500)}`);

  const root = asRecord(body);
  const data = asRecord(root.data ?? root);
  const pix = asRecord(data.pix ?? data.payment ?? {});
  const id = String(data.id ?? data.billingId ?? data.billing_id ?? "");
  if (!id) throw new Error("AbacatePay não retornou o identificador da cobrança");
  return {
    provider: "abacatepay",
    providerBillingId: id,
    status: String(data.status ?? "PENDING").toUpperCase(),
    amountCents: input.amountCents,
    currency: "BRL",
    checkoutUrl: data.url ?? data.checkoutUrl ?? data.paymentUrl ?? null,
    qrCodeText: pix.qrCodeText ?? pix.qr_code_text ?? data.qrCodeText ?? null,
    qrCodeUrl: pix.qrCodeUrl ?? pix.qr_code_url ?? data.qrCodeUrl ?? null,
    raw: body,
  };
}

export function normalizeBillingWebhook(payload: unknown): { eventId: string | null; billingId: string | null; status: string | null; metadata: Record<string, string> } {
  const root = asRecord(payload);
  const data = asRecord(root.data ?? root);
  const billing = asRecord(data.billing ?? data);
  const metadata = asRecord(billing.metadata ?? data.metadata ?? root.metadata);
  return {
    eventId: root.id ?? root.eventId ?? root.event_id ?? null,
    billingId: billing.id ?? billing.billingId ?? billing.billing_id ?? data.billingId ?? null,
    status: String(root.event ?? root.type ?? billing.status ?? data.status ?? "").toUpperCase() || null,
    metadata: Object.fromEntries(Object.entries(metadata).map(([k, v]) => [k, String(v)])),
  };
}
