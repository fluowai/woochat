import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { RESELLER_IMPERSONATION_COOKIE } from "@/lib/resellers/impersonation";

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: userErr,
    } = await supabase.auth.getUser();

    if (userErr || !user) {
      return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    }

    const body = (await request.json().catch(() => null)) as {
      action?: string;
      targetAccountId?: string;
      targetResellerId?: string;
      originalAccountId?: string;
      originalAccountRole?: string;
    } | null;

    const action = body?.action;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const adminDb = getSupabaseAdmin() as any;

    // 1. Verify caller permissions (must be mega_admin or reseller super_admin)
    const { data: platMember } = await adminDb
      .from("platform_members")
      .select("role")
      .eq("user_id", user.id)
      .maybeSingle();

    const isMegaAdmin = platMember?.role === "mega_admin";

    const { data: resMember } = await adminDb
      .from("reseller_members")
      .select("role, reseller_id")
      .eq("user_id", user.id)
      .maybeSingle();

    const isSuperAdmin = resMember?.role === "super_admin";

    if (!isMegaAdmin && !isSuperAdmin) {
      return NextResponse.json(
        { error: "Apenas administradores de plataforma ou revenda podem acessar contas de clientes." },
        { status: 403 }
      );
    }

    // Action: ENTER TENANT ACCOUNT
    if (action === "enter") {
      const targetAccountId = body?.targetAccountId;
      if (!targetAccountId) {
        return NextResponse.json(
          { error: "ID da conta de destino não fornecido." },
          { status: 400 }
        );
      }

      // If reseller super_admin, verify target account belongs to this reseller
      if (!isMegaAdmin && isSuperAdmin) {
        const { data: targetAccountCheck } = await adminDb
          .from("accounts")
          .select("id, reseller_id")
          .eq("id", targetAccountId)
          .maybeSingle();

        if (!targetAccountCheck || targetAccountCheck.reseller_id !== resMember.reseller_id) {
          return NextResponse.json(
            { error: "Você só pode acessar contas vinculadas à sua revenda." },
            { status: 403 }
          );
        }
      }

      // Fetch caller's current profile to save original account
      const { data: currentProfile, error: profErr } = await adminDb
        .from("profiles")
        .select("id, account_id, account_role")
        .eq("user_id", user.id)
        .maybeSingle();

      if (profErr || !currentProfile) {
        return NextResponse.json(
          { error: "Perfil do usuário não encontrado." },
          { status: 404 }
        );
      }

      // Fetch target account details
      const { data: targetAccount, error: accErr } = await adminDb
        .from("accounts")
        .select("id, name")
        .eq("id", targetAccountId)
        .maybeSingle();

      if (accErr || !targetAccount) {
        return NextResponse.json(
          { error: "Conta de cliente não encontrada." },
          { status: 404 }
        );
      }

      // Update caller's active account in profiles
      const { error: updateErr } = await adminDb
        .from("profiles")
        .update({
          account_id: targetAccountId,
          account_role: "owner",
        })
        .eq("user_id", user.id);

      if (updateErr) {
        console.error("[impersonate] update profile error:", updateErr);
        return NextResponse.json(
          { error: "Não foi possível alternar para a conta do cliente." },
          { status: 500 }
        );
      }

      // Log impersonation in audit_log
      try {
        await adminDb.from("audit_log").insert({
          account_id: targetAccountId,
          actor_id: user.id,
          actor_role: isMegaAdmin ? "mega_admin" : "super_admin",
          action: "account_impersonation_start",
          target_type: "account",
          target_id: targetAccountId,
          details: {
            actor_user_id: user.id,
            target_account_id: targetAccountId,
            target_account_name: targetAccount.name,
            original_account_id: currentProfile.account_id,
            role_applied: "owner",
          },
        });
      } catch (logErr) {
        console.warn("[impersonate] audit log warning:", logErr);
      }

      return NextResponse.json({
        success: true,
        originalAccountId: currentProfile.account_id,
        originalAccountRole: currentProfile.account_role,
        targetAccount: {
          id: targetAccount.id,
          name: targetAccount.name,
        },
      });
    }

    // Action: EXIT TENANT ACCOUNT (RETURN TO MANAGEMENT)
    if (action === "exit") {
      const originalAccountId = body?.originalAccountId;
      const rawRole = body?.originalAccountRole;
      const originalAccountRole =
        rawRole === "admin" || rawRole === "owner" ? rawRole : "owner";

      if (!originalAccountId) {
        return NextResponse.json(
          { error: "ID da conta original não fornecido." },
          { status: 400 }
        );
      }

      // If caller is reseller super_admin (not mega_admin), verify original account belongs to their reseller
      if (!isMegaAdmin && isSuperAdmin) {
        const { data: targetAccountCheck } = await adminDb
          .from("accounts")
          .select("id, reseller_id")
          .eq("id", originalAccountId)
          .maybeSingle();

        if (
          !targetAccountCheck ||
          targetAccountCheck.reseller_id !== resMember.reseller_id
        ) {
          return NextResponse.json(
            { error: "Você só pode retornar para contas vinculadas à sua revenda." },
            { status: 403 }
          );
        }
      }

      const { error: restoreErr } = await adminDb
        .from("profiles")
        .update({
          account_id: originalAccountId,
          account_role: originalAccountRole,
        })
        .eq("user_id", user.id);

      if (restoreErr) {
        console.error("[impersonate] restore profile error:", restoreErr);
        return NextResponse.json(
          { error: "Não foi possível restaurar a conta de gestão." },
          { status: 500 }
        );
      }

      try {
        await adminDb.from("audit_log").insert({
          account_id: originalAccountId,
          actor_id: user.id,
          actor_role: isMegaAdmin ? "mega_admin" : "super_admin",
          action: "account_impersonation_exit",
          target_type: "account",
          target_id: originalAccountId,
          details: {
            actor_user_id: user.id,
            restored_account_id: originalAccountId,
          },
        });
      } catch (logErr) {
        console.warn("[impersonate] audit log warning:", logErr);
      }

      return NextResponse.json({
        success: true,
        restoredAccountId: originalAccountId,
      });
    }

    // Action: ENTER RESELLER ORGANIZATION (MEGA ADMIN ONLY)
    if (action === "enter_reseller") {
      if (!isMegaAdmin) {
        return NextResponse.json(
          { error: "Apenas Mega Admins podem acessar portais de revendas." },
          { status: 403 }
        );
      }

      const targetResellerId = body?.targetResellerId;
      if (!targetResellerId) {
        return NextResponse.json(
          { error: "ID da revenda de destino não fornecido." },
          { status: 400 }
        );
      }

      const { data: targetReseller, error: resErr } = await adminDb
        .from("resellers")
        .select("id, name, slug, status")
        .eq("id", targetResellerId)
        .maybeSingle();

      if (resErr || !targetReseller) {
        return NextResponse.json(
          { error: "Revenda não encontrada." },
          { status: 404 }
        );
      }

      try {
        await adminDb.from("audit_log").insert({
          actor_id: user.id,
          actor_role: "mega_admin",
          action: "reseller_impersonation_start",
          target_id: targetReseller.id,
          target_type: "reseller",
          details: {
            target_reseller_id: targetReseller.id,
            target_reseller_name: targetReseller.name,
          },
        });
      } catch (logErr) {
        console.warn("[impersonate] reseller audit log warning:", logErr);
      }

      const res = NextResponse.json({
        success: true,
        targetReseller: {
          id: targetReseller.id,
          name: targetReseller.name,
        },
      });
      res.cookies.set(RESELLER_IMPERSONATION_COOKIE, targetReseller.id, {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        maxAge: 60 * 60 * 8,
        secure: process.env.NODE_ENV === "production",
      });
      return res;
    }

    // Action: EXIT RESELLER ORGANIZATION
    if (action === "exit_reseller") {
      try {
        await adminDb.from("audit_log").insert({
          actor_id: user.id,
          actor_role: isMegaAdmin ? "mega_admin" : "super_admin",
          action: "reseller_impersonation_exit",
        });
      } catch (logErr) {
        console.warn("[impersonate] reseller exit audit log warning:", logErr);
      }

      const res = NextResponse.json({ success: true });
      res.cookies.set(RESELLER_IMPERSONATION_COOKIE, "", {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        maxAge: 0,
        secure: process.env.NODE_ENV === "production",
      });
      return res;
    }

    return NextResponse.json(
      { error: "Ação inválida. Use 'enter', 'exit', 'enter_reseller' ou 'exit_reseller'." },
      { status: 400 }
    );
  } catch (err) {
    console.error("[impersonate] uncaught error:", err);
    return NextResponse.json(
      { error: "Erro interno ao processar acesso à conta." },
      { status: 500 }
    );
  }
}
