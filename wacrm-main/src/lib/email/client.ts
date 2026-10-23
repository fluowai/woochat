// ============================================================
// Resend client — server-side email sending.
//
// The Resend API key lives in `RESEND_API_KEY` (server-only env var).
// This module is server-only; importing it from a client component
// would pull in `node:crypto` / `node:process` and break the bundle.
// ============================================================

import { Resend } from "resend";

/** Lazily-instantiated singleton — avoids constructing the client at import time. */
let _resend: Resend | null = null;

export function getResend(): Resend {
  if (_resend) return _resend;
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    throw new Error(
      "[email] RESEND_API_KEY is not set. Email sending is disabled until you configure it.",
    );
  }
  _resend = new Resend(apiKey);
  return _resend;
}

/** The verified sender address used for all outbound transactional email. */
export function getFromEmail(): string {
  return process.env.RESEND_FROM_EMAIL || "noreply@woocrm.wootech.com.br";
}

/** The display name paired with the sender address. */
export function getFromName(): string {
  return process.env.RESEND_FROM_NAME || "Wootech CRM";
}