// ============================================================
// POST /api/auth/reset-password — Verify a reset token and update
// the user's password.
//
// Public route. The token is a one-time-use random string; its
// SHA-256 hash is stored in `password_reset_tokens`.
// ============================================================

import { NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { getT } from "@/lib/i18n/translate";

const t = getT("Api");

interface TokenRow {
  id: string;
  user_id: string;
  email: string;
  expires_at: string;
  used_at: string | null;
}

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => null)) as
      | {
          token?: unknown;
          email?: unknown;
          newPassword?: unknown;
          confirmPassword?: unknown;
        }
      | null;

    const token = body?.token;
    const email = body?.email;
    const newPassword = body?.newPassword;
    const confirmPassword = body?.confirmPassword;

    if (!token || !email || !newPassword) {
      return NextResponse.json(
        { error: t("auth.reset.missingFields") },
        { status: 400 },
      );
    }

    if (typeof newPassword !== "string" || newPassword.length < 6) {
      return NextResponse.json(
        { error: t("auth.reset.passwordTooShort") },
        { status: 400 },
      );
    }

    if (newPassword !== confirmPassword) {
      return NextResponse.json(
        { error: t("auth.reset.passwordsMismatch") },
        { status: 400 },
      );
    }

    const tokenHash = createHash("sha256").update(String(token)).digest("hex");
    const supabase = getSupabaseAdmin();

    const { data: row, error: lookupError } = await (supabase
      .from("password_reset_tokens") as any)
      .select("id, user_id, email, expires_at, used_at")
      .eq("token_hash", tokenHash)
      .eq("email", String(email).toLowerCase())
      .maybeSingle();

    if (lookupError) {
      console.error("[POST /api/auth/reset-password] lookup error:", lookupError);
      return NextResponse.json(
        { error: t("internal") },
        { status: 500 },
      );
    }

    if (!row) {
      return NextResponse.json(
        { error: t("auth.reset.invalidToken") },
        { status: 400 },
      );
    }

    const tokenRow = row as unknown as TokenRow;

    if (tokenRow.used_at) {
      return NextResponse.json(
        { error: t("auth.reset.alreadyUsed") },
        { status: 400 },
      );
    }

    if (new Date(tokenRow.expires_at) < new Date()) {
      return NextResponse.json(
        { error: t("auth.reset.expired") },
        { status: 400 },
      );
    }

    // Mark token as used
    const { error: updateError } = await (supabase
      .from("password_reset_tokens") as any)
      .update({ used_at: new Date().toISOString() })
      .eq("id", tokenRow.id);

    if (updateError) {
      console.error("[POST /api/auth/reset-password] update error:", updateError);
      return NextResponse.json(
        { error: t("internal") },
        { status: 500 },
      );
    }

    // Update the user's password in Supabase Auth
    const { error: authError } = await supabase.auth.admin.updateUserById(
      tokenRow.user_id,
      { password: newPassword },
    );

    if (authError) {
      console.error("[POST /api/auth/reset-password] auth update error:", authError);
      return NextResponse.json(
        { error: t("auth.reset.updateFailed") },
        { status: 500 },
      );
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("[POST /api/auth/reset-password] unexpected error:", err);
    return NextResponse.json(
      { error: t("internal") },
      { status: 500 },
    );
  }
}