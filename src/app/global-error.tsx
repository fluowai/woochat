"use client";

import { useEffect } from "react";
import { WooChatLogo } from "@/components/brand/wootech-logo";
import { Button } from "@/components/ui/button";
import { RotateCcw } from "lucide-react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") {
      console.error("[WooChat Global Root Error]:", error);
    }
  }, [error]);

  return (
    <html lang="pt-BR">
      <body className="min-h-screen bg-[#09090b] text-[#f4f4f5] flex items-center justify-center p-6 selection:bg-[#FF6A00]/30 font-sans antialiased">
        <div className="w-full max-w-md rounded-2xl border border-zinc-800 bg-zinc-900/90 p-8 shadow-2xl text-center space-y-6">
          {/* Logo */}
          <div className="flex justify-center">
            <WooChatLogo variant="horizontal" size="md" showTagline={true} />
          </div>

          <div className="space-y-2">
            <h1 className="text-xl font-bold tracking-tight text-white">
              Falha Crítica do Sistema
            </h1>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Ocorreu um erro no carregamento da raiz da aplicação. Clique abaixo para recarregar o WooChat com segurança.
            </p>
          </div>

          <div className="pt-2">
            <Button
              type="button"
              onClick={() => reset()}
              className="w-full h-11 bg-[#FF6A00] hover:bg-[#E55F00] text-white font-semibold rounded-lg flex items-center justify-center gap-2 shadow-sm transition-all"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Recarregar Aplicativo</span>
            </Button>
          </div>

          <div className="pt-4 border-t border-zinc-800/80 text-[11px] text-zinc-500 space-y-1">
            {error.digest && (
              <p className="break-all">ID de correlação: {error.digest}</p>
            )}
            <span>WooChat by Wootech — Plataforma Oficial</span>
          </div>
        </div>
      </body>
    </html>
  );
}
