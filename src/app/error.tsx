"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { WooChatLogo } from "@/components/brand/wootech-logo";
import { Button } from "@/components/ui/button";
import {
  AlertTriangle,
  RotateCcw,
  Home,
  ChevronDown,
  ChevronUp,
  Terminal,
  LifeBuoy,
} from "lucide-react";
import { ModeToggle } from "@/components/layout/mode-toggle";

export default function ErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const [showDetails, setShowDetails] = useState(false);
  const isDevelopment = process.env.NODE_ENV !== "production";

  useEffect(() => {
    // Log the error for observability
    if (isDevelopment) {
      console.error("[WooChat Application Error]:", error);
    }
  }, [error, isDevelopment]);

  return (
    <div className="relative min-h-screen w-full bg-background flex flex-col items-center justify-between p-6 sm:p-10 overflow-hidden selection:bg-primary/20">
      {/* Decorative Subtle Ambient Glows */}
      <div className="pointer-events-none absolute -top-40 -left-40 w-96 h-96 rounded-full bg-amber-500/10 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-40 -right-40 w-96 h-96 rounded-full bg-[#FF6A00]/15 blur-3xl" />

      {/* Header with Logo and Theme Mode Toggle */}
      <header className="w-full max-w-5xl flex items-center justify-between z-10">
        <Link href="/" className="hover:opacity-90 transition-opacity">
          <WooChatLogo variant="horizontal" size="md" showTagline={true} />
        </Link>
        <ModeToggle />
      </header>

      {/* Main Error Content */}
      <main className="w-full max-w-lg mx-auto flex flex-col items-center text-center my-auto py-8 z-10">
        {/* Warning Icon Badge with Ambient Shadow */}
        <div className="relative flex items-center justify-center mb-6">
          <div className="flex h-20 w-20 items-center justify-center rounded-3xl bg-amber-500/10 border border-amber-500/25 shadow-xl shadow-amber-500/10 text-amber-500">
            <AlertTriangle className="h-10 w-10 animate-pulse" />
          </div>
        </div>

        {/* Headings */}
        <h1 className="text-2xl sm:text-3xl font-extrabold text-foreground tracking-tight">
          Algo não correu como esperado
        </h1>
        <p className="mt-3 text-sm sm:text-base text-muted-foreground leading-relaxed max-w-md">
          Ocorreu uma instabilidade na execução deste processo. O WooChat isolou o erro para proteger seus dados e continuar a operação normalmente.
        </p>

        {/* Primary Actions */}
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3 w-full max-w-md">
          <Button
            type="button"
            onClick={() => reset()}
            className="h-11 px-6 bg-[#FF6A00] hover:bg-[#E55F00] text-white font-semibold rounded-lg shadow-sm hover:shadow-md transition-all gap-2"
          >
            <RotateCcw className="h-4 w-4" />
            <span>Tentar novamente</span>
          </Button>

          <Link
            href="/dashboard"
            className="h-11 px-5 border border-border bg-card hover:bg-muted text-foreground font-medium rounded-lg inline-flex items-center justify-center gap-2 text-sm"
          >
            <Home className="h-4 w-4" />
            <span>Ir para o Painel</span>
          </Link>
        </div>

        {/* Technical Diagnostics Accordion */}
        <div className="mt-8 w-full">
          <button
            type="button"
            onClick={() => setShowDetails(!showDetails)}
            className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors font-medium"
          >
            <Terminal className="h-3.5 w-3.5" />
            <span>Informações técnicas do incidente</span>
            {showDetails ? (
              <ChevronUp className="h-3 w-3" />
            ) : (
              <ChevronDown className="h-3 w-3" />
            )}
          </button>

          {showDetails && (
            <div className="mt-3 rounded-xl border border-border/80 bg-muted/50 p-4 text-left font-mono text-xs text-foreground/90 space-y-2 animate-in fade-in-50 duration-200">
              <div className="flex justify-between items-center gap-2 text-muted-foreground text-[11px] pb-1 border-b border-border/60">
                <span>Informações técnicas</span>
                {error.digest && (
                  <span className="text-[10px] bg-muted px-1.5 py-0.5 rounded break-all">
                    ID de correlação: {error.digest}
                  </span>
                )}
              </div>
              {isDevelopment ? (
                <>
                  <p className="text-destructive break-words font-medium">
                    {error.message || "Erro desconhecido na aplicação."}
                  </p>
                  {error.stack && (
                    <pre className="max-h-36 overflow-auto text-[10px] text-muted-foreground leading-tight pt-2 border-t border-border/40">
                      {error.stack}
                    </pre>
                  )}
                </>
              ) : (
                <p className="text-muted-foreground">
                  Detalhes do erro omitidos em produção. Informe o ID de correlação ao suporte.
                </p>
              )}
            </div>
          )}
        </div>
      </main>

      {/* Footer */}
      <footer className="w-full max-w-5xl flex items-center justify-between text-xs text-muted-foreground pt-4 z-10 border-t border-border/40">
        <span>WooChat by Wootech</span>
        <div className="flex items-center gap-1">
          <LifeBuoy className="h-3.5 w-3.5 text-[#FF6A00]" />
          <span>Suporte Técnico Ativo</span>
        </div>
      </footer>
    </div>
  );
}
