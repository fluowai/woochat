// ============================================================
// POST /api/auth/forgot-password
//
// Sends a custom password-reset email via Resend. Public route,
// rate-limited by email to prevent enumeration attacks.
// ============================================================

import { NextResponse } from "next/server";
import { createHash, randomBytes } from "node:crypto";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import {
  sendPasswordReset,
  type PasswordResetParams,
} from "@/lib/email/service";
import { getT } from "@/lib/i18n/translate";
import {
  checkRateLimit,
  rateLimitResponse,
  RATE_LIMITS,
} from "@/lib/rate-limit";

const t = getT("Api");

/** How long the reset link stays valid. */
const RESET_EXPIRY_MS = 60 * 60 * 1000; // 1 hour

interface ProfileRow {
  user_id: string;
  email: string;
  full_name: string | null;
}

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => null)) as
      | { email?: unknown }
      | null;

    const email = body?.email;
    if (typeof email !== "string" || !email.includes("@")) {
      return NextResponse.json(
        { error: t("auth.emailInvalid") },
        { status: 400 },
      );
    }

    const normalizedEmail = email.toLowerCase();

    // Rate limit: 3 requests per 15 min per email
    const limit = checkRateLimit(
      `email:reset:${normalizedEmail}`,
      RATE_LIMITS.emailVerify,
    );
    if (!limit.success) return rateLimitResponse(limit);

    const supabase = getSupabaseAdmin();

    // Look up the user by email
    const { data: profile, error: lookupError } = await supabase
      .from("profiles")
      .select("user_id, email, full_name")
      .eq("email", normalizedEmail)
      .maybeSingle();

    // Always return success to prevent email enumeration
    if (lookupError || !profile) {
      return NextResponse.json({ success: true });
    }

    const profileRow = profile as unknown as ProfileRow;

    // Generate a reset token
    const token = randomBytes(32).toString("base64url");
    const tokenHash = createHash("sha256").update(token).digest("hex");
    const expiresAt = new Date(Date.now() + RESET_EXPIRY_MS);

    // Store the token hash
    const { error: insertError } = await supabase
      .from("password_reset_tokens")
      .insert({
        user_id: profileRow.user_id,
        email: normalizedEmail,
        token_hash: tokenHash,
        expires_at: expiresAt.toISOString(),
      } as never);

    if (insertError) {
      console.error("[POST /api/auth/forgot-password] insert error:", insertError);
      return NextResponse.json(
        { error: t("internal") },
        { status: 500 },
      );
    }

    // Build the reset URL
    const origin =
      request.headers.get("origin") ||
      process.env.NEXT_PUBLIC_SITE_URL ||
      "https://woocrm.wootech.com.br";
    const resetUrl = `${origin}/reset-password?token=${encodeURIComponent(token)}&email=${encodeURIComponent(normalizedEmail)}`;

    // Send the email
    const brandName = process.env.NEXT_PUBLIC_BRAND_NAME || "Wootech CRM";
    const result = await sendPasswordReset(normalizedEmail, {
      fullName: profileRow.full_name || normalizedEmail.split("@")[0],
      resetUrl,
      brandName,
    });

    if (!result.success) {
      console.error("[POST /api/auth/forgot-password] email send failed:", result.error);
      // Still return success to prevent enumeration
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("[POST /api/auth/forgot-password] unexpected error:", err);
    return NextResponse.json(
      { error: t("internal") },
      { status: 500 },
    );
  }
}