import { NextResponse } from "next/server";

const DEV_ACCOUNTS: Record<
  string,
  { name: string; role: string; accountName: string }
> = {
  "admin@wootech.local": {
    name: "Administrador Temporário (Mega Admin)",
    role: "mega_admin",
    accountName: "Wootech SaaS Master",
  },
  "revenda@wootech.local": {
    name: "Parceiro Revenda White Label",
    role: "reseller_admin",
    accountName: "Nexus Comunicações",
  },
  "empresa@wootech.local": {
    name: "Admin da Empresa",
    role: "company_admin",
    accountName: "Empresa Demo Ltda",
  },
  "supervisor@wootech.local": {
    name: "Supervisor Operacional",
    role: "supervisor",
    accountName: "Empresa Demo Ltda",
  },
  "atendente@wootech.local": {
    name: "Atendente Operacional",
    role: "agent",
    accountName: "Empresa Demo Ltda",
  },
};

export async function POST(request: Request) {
  if (
    process.env.NEXT_PUBLIC_WOOTECH_DEV_AUTH !== "true" ||
    process.env.NODE_ENV === "production"
  ) {
    return NextResponse.json(
      { error: "Dev auth is disabled." },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");

    const expectedEmail = (
      process.env.WOOTECH_DEV_TEMP_EMAIL || "admin@wootech.local"
    ).toLowerCase();
    const expectedPassword =
      process.env.WOOTECH_DEV_TEMP_PASSWORD || "Wootech@2026";

    const isPrimaryTemp = email === expectedEmail && password === expectedPassword;
    const isRoleDemo = email in DEV_ACCOUNTS && password === expectedPassword;

    if (!isPrimaryTemp && !isRoleDemo) {
      return NextResponse.json(
        { error: "Credenciais inválidas." },
        { status: 401 }
      );
    }

    const meta = DEV_ACCOUNTS[email] || {
      name: "Administrador Temporário",
      role: "mega_admin",
      accountName: "Wootech Enterprise",
    };

    const res = NextResponse.json({
      ok: true,
      user: {
        email,
        name: meta.name,
        role: meta.role,
      },
    });

    const cookieOptions = {
      path: "/",
      sameSite: "lax" as const,
      maxAge: 60 * 60 * 24, // 24 horas
      httpOnly: false,
    };

    res.cookies.set("wootech_dev_session", "active", cookieOptions);
    res.cookies.set(
      "wootech_dev_profile",
      encodeURIComponent(
        JSON.stringify({
          email,
          name: meta.name,
          role: meta.role,
          accountName: meta.accountName,
        })
      ),
      cookieOptions
    );

    return res;
  } catch {
    return NextResponse.json({ error: "Requisição inválida." }, { status: 400 });
  }
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.delete("wootech_dev_session");
  res.cookies.delete("wootech_dev_profile");
  return res;
}

