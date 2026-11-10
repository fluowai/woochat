// ============================================================
// /verify-email — Landing page after clicking the Resend
// verification link. Verifies the token server-side and shows
// success/failure states.
// ============================================================

"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { CheckCircle, MailX, Loader2 } from "lucide-react";
import { WooChatLogo } from "@/components/brand/wootech-logo";

type Status = "loading" | "success" | "error";

export default function VerifyEmailPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-background px-4">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Carregando...
          </div>
        </div>
      }
    >
      <VerifyEmailPageInner />
    </Suspense>
  );
}

function VerifyEmailPageInner() {
  const t = useTranslations("VerifyEmailPage");
  const router = useRouter();
  const searchParams = useSearchParams();
  const [status, setStatus] = useState<Status>("loading");
  const [errorMessage, setErrorMessage] = useState<string>("");

  useEffect(() => {
    const token = searchParams.get("token");
    const email = searchParams.get("email");

    if (!token || !email) {
      setStatus("error");
      setErrorMessage(t("error.missingParams"));
      return;
    }

    const verify = async () => {
      try {
        const response = await fetch(
          `/api/auth/verify-email?token=${encodeURIComponent(token)}&email=${encodeURIComponent(email)}`,
        );

        if (response.ok) {
          setStatus("success");
          // Redirect to login after a short delay
          setTimeout(() => {
            router.push("/login");
          }, 3000);
        } else {
          const data = await response.json();
          setStatus("error");
          setErrorMessage(data.error || t("error.generic"));
        }
      } catch {
        setStatus("error");
        setErrorMessage(t("error.network"));
      }
    };

    verify();
  }, [searchParams, router, t]);

  if (status === "loading") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-4">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          {t("loading")}
        </div>
      </div>
    );
  }

  if (status === "success") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-4">
        <Card className="w-full max-w-md border-border bg-card">
          <CardHeader className="items-center text-center">
            <div className="mb-4 flex flex-col items-center justify-center">
              <div className="relative inline-flex items-center justify-center px-5 py-3 rounded-2xl bg-gradient-to-b from-[#FF7A00]/10 via-[#FF7A00]/5 to-transparent border border-[#FF7A00]/25 shadow-md shadow-[#FF7A00]/10 backdrop-blur-xs">
                <div className="absolute -inset-1 rounded-2xl bg-gradient-to-r from-[#FF7A00]/20 via-[#FFA85C]/15 to-amber-500/10 blur-sm -z-10" />
                <WooChatLogo variant="horizontal" size="lg" showTagline={true} />
              </div>
            </div>
            <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10">
              <CheckCircle className="h-6 w-6 text-primary" />
            </div>
            <CardTitle className="text-xl text-foreground">
              {t("success.title")}
            </CardTitle>
            <CardDescription className="text-muted-foreground">
              {t("success.desc")}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Link href="/login">
              <Button className="h-10 w-full bg-primary text-primary-foreground hover:bg-primary/90">
                {t("success.cta")}
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <Card className="w-full max-w-md border-border bg-card">
        <CardHeader className="items-center text-center">
          <div className="mb-4 flex flex-col items-center justify-center">
            <div className="relative inline-flex items-center justify-center px-5 py-3 rounded-2xl bg-gradient-to-b from-[#FF7A00]/10 via-[#FF7A00]/5 to-transparent border border-[#FF7A00]/25 shadow-md shadow-[#FF7A00]/10 backdrop-blur-xs">
              <div className="absolute -inset-1 rounded-2xl bg-gradient-to-r from-[#FF7A00]/20 via-[#FFA85C]/15 to-amber-500/10 blur-sm -z-10" />
              <WooChatLogo variant="horizontal" size="lg" showTagline={true} />
            </div>
          </div>
          <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-xl bg-amber-500/10">
            <MailX className="h-6 w-6 text-amber-400" />
          </div>
          <CardTitle className="text-xl text-foreground">
            {t("error.title")}
          </CardTitle>
          <CardDescription className="text-muted-foreground">
            {errorMessage || t("error.desc")}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <Link href="/signup">
            <Button className="h-10 w-full bg-primary text-primary-foreground hover:bg-primary/90">
              {t("error.cta")}
            </Button>
          </Link>
          <Link href="/login">
            <Button
              variant="outline"
              className="w-full border-border text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              {t("error.backToLogin")}
            </Button>
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}