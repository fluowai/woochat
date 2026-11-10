import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import {
  TENANT_HEADER_ANON_KEY,
  TENANT_HEADER_SUPABASE_URL,
} from "@/lib/tenancy/tenant-propagation";

export const runtime = "nodejs";

type LoginPayload = { email?: unknown; password?: unknown };

export async function POST(request: NextRequest) {
  let payload: LoginPayload;
  try {
    payload = (await request.json()) as LoginPayload;
  } catch {
    return NextResponse.json({ error: "Dados de login inválidos." }, { status: 400 });
  }

  const email = typeof payload.email === "string" ? payload.email.trim().toLowerCase() : "";
  const password = typeof payload.password === "string" ? payload.password : "";
  if (!email || !password) {
    return NextResponse.json({ error: "E-mail e senha são obrigatórios." }, { status: 400 });
  }

  const supabaseUrl =
    request.headers.get(TENANT_HEADER_SUPABASE_URL) ||
    process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const supabaseAnonKey =
    request.headers.get(TENANT_HEADER_ANON_KEY) ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

  const response = NextResponse.json({ ok: true });
  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value, options }) => {
          response.cookies.set(name, value, options);
        });
      },
    },
  });

  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    const code = (error as { code?: string }).code ?? "";
    const msg = error.message ?? "";
    if (code === "email_not_confirmed" || /email not confirmed/i.test(msg)) {
      return NextResponse.json(
        { error: "E-mail ainda não confirmado. Verifique sua caixa de entrada ou solicite um novo link." },
        { status: 403 },
      );
    }
    if (error.status === 429 || code === "over_request_rate_limit") {
      return NextResponse.json(
        { error: "Muitas tentativas de login. Aguarde alguns instantes e tente novamente." },
        { status: 429 },
      );
    }
    if (code === "invalid_credentials" || /invalid login credentials/i.test(msg)) {
      return NextResponse.json({ error: "E-mail ou senha inválidos." }, { status: 401 });
    }
    console.error("[POST /api/auth/login] signInWithPassword error:", {
      status: error.status,
      code,
      message: msg,
    });
    return NextResponse.json(
      { error: "Não foi possível autenticar no servidor. Tente novamente." },
      { status: error.status && error.status >= 400 ? error.status : 401 },
    );
  }

  response.cookies.delete("woodesk-mock-auth");
  return response;
}
