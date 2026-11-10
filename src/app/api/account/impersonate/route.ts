import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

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
          user_id: user.id,
          action: "account_impersonation_start",
          metadata: {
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
      const originalAccountRole = body?.originalAccountRole || "owner";

      if (!originalAccountId) {
        return NextResponse.json(
          { error: "ID da conta original não fornecido." },
          { status: 400 }
        );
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
          user_id: user.id,
          action: "account_impersonation_exit",
          metadata: {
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

    return NextResponse.json(
      { error: "Ação inválida. Use 'enter' ou 'exit'." },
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
