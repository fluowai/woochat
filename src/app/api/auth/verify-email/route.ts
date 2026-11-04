// ============================================================
// GET /api/auth/verify-email — Verify an email address using a
// token sent by Resend.
//
// Public route. The token is a one-time-use random string; its
// SHA-256 hash is stored in `email_verification_tokens`.
// ============================================================

import { NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { getT } from "@/lib/i18n/translate";

const t = getT("Api");

interface TokenRow {
  id: string;
  email: string;
  full_name: string | null;
  expires_at: string;
  used_at: string | null;
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const token = searchParams.get("token");
  const email = searchParams.get("email");

  if (!token || !email) {
    return NextResponse.json(
      { error: t("auth.verification.missingParams") },
      { status: 400 },
    );
  }

  const tokenHash = createHash("sha256").update(token).digest("hex");
  const supabase = getSupabaseAdmin();

  const { data: row, error: lookupError } = await supabase
    .from("email_verification_tokens")
    .select("id, email, full_name, expires_at, used_at")
    .eq("token_hash", tokenHash)
    .eq("email", email.toLowerCase())
    .maybeSingle();

  if (lookupError) {
    console.error("[GET /api/auth/verify-email] lookup error:", lookupError);
    return NextResponse.json(
      { error: t("internal") },
      { status: 500 },
    );
  }

  if (!row) {
    return NextResponse.json(
      { error: t("auth.verification.invalidToken") },
      { status: 400 },
    );
  }

  const tokenRow = row as unknown as TokenRow;

  if (tokenRow.used_at) {
    return NextResponse.json(
      { error: t("auth.verification.alreadyUsed") },
      { status: 400 },
    );
  }

  if (new Date(tokenRow.expires_at) < new Date()) {
    return NextResponse.json(
      { error: t("auth.verification.expired") },
      { status: 400 },
    );
  }

  // Mark token as used
  const { error: updateError } = await (supabase
    .from("email_verification_tokens") as any)
    .update({ used_at: new Date().toISOString() })
    .eq("id", tokenRow.id);

  if (updateError) {
    console.error("[GET /api/auth/verify-email] update error:", updateError);
    return NextResponse.json(
      { error: t("internal") },
      { status: 500 },
    );
  }

  // Look up the user by email in Supabase Auth
  const { data: usersData, error: authLookupError } =
    await supabase.auth.admin.listUsers();
  const authUser = usersData?.users?.find(
    (u) => u.email?.toLowerCase() === email.toLowerCase(),
  );

  if (authLookupError || !authUser) {
    console.error(
      "[GET /api/auth/verify-email] auth lookup error:",
      authLookupError,
    );
    // Token is consumed but user doesn't exist yet — that's OK,
    // the signup flow will handle it
    return NextResponse.json({ success: true, email });
  }

  // Update the user's email_confirm in Supabase Auth
  const { error: authError } = await supabase.auth.admin.updateUserById(
    authUser.id,
    { email_confirm: true },
  );

  if (authError) {
    console.error(
      "[GET /api/auth/verify-email] auth update error:",
      authError,
    );
    // Don't fail — the token is already consumed; user can re-signup
  }

  return NextResponse.json({ success: true, email });
}