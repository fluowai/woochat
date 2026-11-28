// ============================================================
// SignupPage — 2-step registration with niche selection so new
// accounts start with a tailored menu and CRM preset.
// Invited team members (?invite=) keep the single-step flow.
// ============================================================

"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ArrowLeft, ArrowRight, CheckCircle, Sparkles } from "lucide-react";
import { WooChatLogo } from "@/components/brand/wootech-logo";
import { NichePicker } from "@/components/onboarding/niche-picker";
import type { SegmentId } from "@/lib/segments";
import { cn } from "@/lib/utils";

// `useSearchParams` opts the component out of static prerendering
// unless wrapped in Suspense — same pattern as /login.
export default function SignupPage() {
  return (
    <Suspense fallback={null}>
      <SignupPageInner />
    </Suspense>
  );
}

function SignupPageInner() {
  const searchParams = useSearchParams();
  // When the user lands here from `/join/<token>` we carry the
  // invite token in the query so it survives the signup → email
  // verification → redirect round-trip.
  const inviteToken = searchParams.get("invite");
  const selectedPlanCode = searchParams.get("plan");
  const t = useTranslations("SignupPage");

  const [step, setStep] = useState<1 | 2>(1);
  const [fullName, setFullName] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [selectedSegment, setSelectedSegment] = useState<SegmentId>("generico");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const supabase = createClient();

  const validateAccountStep = () => {
    setError(null);
    if (password !== confirmPassword) {
      setError(t("passwordsMismatch"));
      return false;
    }
    if (password.length < 6) {
      setError(t("passwordTooShort"));
      return false;
    }
    return true;
  };

  const handleContinueToNiche = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateAccountStep()) return;
    setStep(2);
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateAccountStep()) return;

    setLoading(true);

    try {
      const metadata: Record<string, string> = {
        full_name: fullName.trim(),
      };
      if (selectedPlanCode) metadata.plan_code = selectedPlanCode.trim().toLowerCase();
      if (!inviteToken) {
        if (companyName.trim()) {
          metadata.company_name = companyName.trim();
        }
        metadata.segment = selectedSegment;
      }

      // Step 1: Create the user account with Supabase Auth
      const { error: signupError } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: metadata,
          // Don't redirect — we handle email verification ourselves
          emailRedirectTo: undefined,
        },
      });

      if (signupError) {
        setError(signupError.message);
        setLoading(false);
        return;
      }

      // Step 2: Send custom verification email via Resend
      try {
        const verifyResponse = await fetch("/api/auth/send-verification", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, fullName }),
        });

        if (!verifyResponse.ok) {
          const data = await verifyResponse.json().catch(() => ({}));
          console.warn("[SignupPage] Verification email failed:", data);
          // Don't block the flow — the user can request a new email
        }
      } catch (emailErr) {
        console.warn("[SignupPage] Verification email error:", emailErr);
        // Don't block the flow
      }

      setSuccess(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("genericError"));
    } finally {
      setLoading(false);
    }
  };

  if (success) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-4">
        <Card className="w-full max-w-md border-border bg-card">
          <CardHeader className="items-center text-center">
            <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10">
              <CheckCircle className="h-6 w-6 text-primary" />
            </div>
            <CardTitle className="text-xl text-foreground">
              {t("checkEmailTitle")}
            </CardTitle>
            <CardDescription className="text-muted-foreground">
              {t.rich("checkEmailDesc", {
                email,
                strong: (chunks) => (
                  <span className="text-foreground">{chunks}</span>
                ),
              })}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Link
              href={
                inviteToken
                  ? `/login?invite=${encodeURIComponent(inviteToken)}`
                  : "/login"
              }
            >
              <Button
                variant="outline"
                className="w-full border-border text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                {t("backToSignIn")}
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  const isNicheStep = !inviteToken && step === 2;

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-8">
      <Card
        className={cn(
          "w-full border-border bg-card transition-all",
          isNicheStep ? "max-w-2xl" : "max-w-md",
        )}
      >
        <CardHeader className="items-center text-center">
          <div className="mb-4 flex flex-col items-center justify-center">
            <div className="relative inline-flex items-center justify-center px-5 py-3 rounded-2xl bg-gradient-to-b from-[#FF7A00]/10 via-[#FF7A00]/5 to-transparent border border-[#FF7A00]/25 shadow-md shadow-[#FF7A00]/10 backdrop-blur-xs">
              <div className="absolute -inset-1 rounded-2xl bg-gradient-to-r from-[#FF7A00]/20 via-[#FFA85C]/15 to-amber-500/10 blur-sm -z-10" />
              <WooChatLogo variant="horizontal" size="lg" showTagline={true} />
            </div>
          </div>

          {!inviteToken && (
            <div className="mb-2 flex items-center gap-2 text-xs font-medium text-muted-foreground">
              <span
                className={cn(
                  "rounded-full px-2.5 py-0.5",
                  step === 1
                    ? "bg-primary/15 text-primary"
                    : "bg-muted text-muted-foreground",
                )}
              >
                {t("stepAccount")}
              </span>
              <span>/</span>
              <span
                className={cn(
                  "rounded-full px-2.5 py-0.5",
                  step === 2
                    ? "bg-primary/15 text-primary"
                    : "bg-muted text-muted-foreground",
                )}
              >
                {t("stepNiche")}
              </span>
            </div>
          )}

          <CardTitle className="text-xl text-foreground">
            {inviteToken
              ? t("titleJoin")
              : isNicheStep
                ? t("nicheTitle")
                : t("title")}
          </CardTitle>
          <CardDescription className="text-muted-foreground">
            {inviteToken
              ? t("descJoin")
              : isNicheStep
                ? t("nicheDesc")
                : t("desc")}
          </CardDescription>
        </CardHeader>

        <CardContent>
          {isNicheStep ? (
            <form onSubmit={handleSignup} className="flex flex-col gap-4">
              {error && (
                <div className="rounded-lg border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-400">
                  {error}
                </div>
              )}

              <NichePicker
                value={selectedSegment}
                onChange={setSelectedSegment}
                disabled={loading}
              />

              <div className="mt-2 flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
                <Button
                  type="button"
                  variant="outline"
                  disabled={loading}
                  onClick={() => {
                    setError(null);
                    setStep(1);
                  }}
                  className="gap-2"
                >
                  <ArrowLeft className="h-4 w-4" />
                  {t("backStep")}
                </Button>
                <Button
                  type="submit"
                  disabled={loading}
                  className="gap-2 bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
                >
                  <Sparkles className="h-4 w-4" />
                  {loading ? t("creating") : t("submit")}
                </Button>
              </div>
            </form>
          ) : (
            <form
              onSubmit={inviteToken ? handleSignup : handleContinueToNiche}
              className="flex flex-col gap-4"
            >
              {error && (
                <div className="rounded-lg border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-400">
                  {error}
                </div>
              )}

              <div className="flex flex-col gap-2">
                <Label htmlFor="fullName" className="text-muted-foreground">
                  {t("fullNameLabel")}
                </Label>
                <Input
                  id="fullName"
                  type="text"
                  placeholder={t("fullNamePlaceholder")}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                  className="border-border bg-muted text-foreground placeholder:text-muted-foreground focus-visible:border-primary focus-visible:ring-primary/20"
                />
              </div>

              {!inviteToken && (
                <div className="flex flex-col gap-2">
                  <Label htmlFor="companyName" className="text-muted-foreground">
                    {t("companyNameLabel")}
                  </Label>
                  <Input
                    id="companyName"
                    type="text"
                    placeholder={t("companyNamePlaceholder")}
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    className="border-border bg-muted text-foreground placeholder:text-muted-foreground focus-visible:border-primary focus-visible:ring-primary/20"
                  />
                </div>
              )}

              <div className="flex flex-col gap-2">
                <Label htmlFor="email" className="text-muted-foreground">
                  {t("emailLabel")}
                </Label>
                <Input
                  id="email"
                  type="email"
                  placeholder={t("emailPlaceholder")}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  className="border-border bg-muted text-foreground placeholder:text-muted-foreground focus-visible:border-primary focus-visible:ring-primary/20"
                />
              </div>

              <div className="flex flex-col gap-2">
                <Label htmlFor="password" className="text-muted-foreground">
                  {t("passwordLabel")}
                </Label>
                <Input
                  id="password"
                  type="password"
                  placeholder={t("passwordPlaceholder")}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  className="border-border bg-muted text-foreground placeholder:text-muted-foreground focus-visible:border-primary focus-visible:ring-primary/20"
                />
              </div>

              <div className="flex flex-col gap-2">
                <Label
                  htmlFor="confirmPassword"
                  className="text-muted-foreground"
                >
                  {t("confirmPasswordLabel")}
                </Label>
                <Input
                  id="confirmPassword"
                  type="password"
                  placeholder={t("confirmPasswordPlaceholder")}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                  className="border-border bg-muted text-foreground placeholder:text-muted-foreground focus-visible:border-primary focus-visible:ring-primary/20"
                />
              </div>

              <Button
                type="submit"
                disabled={loading}
                className="mt-2 h-10 w-full gap-2 bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
              >
                {inviteToken ? (
                  loading ? (
                    t("creating")
                  ) : (
                    t("submit")
                  )
                ) : (
                  <>
                    {t("continueToNiche")}
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </Button>
            </form>
          )}

          <p className="mt-6 text-center text-sm text-muted-foreground">
            {t("haveAccount")}{" "}
            <Link
              href={
                inviteToken
                  ? `/login?invite=${encodeURIComponent(inviteToken)}`
                  : "/login"
              }
              className="text-primary hover:text-primary/80"
            >
              {t("signIn")}
            </Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
