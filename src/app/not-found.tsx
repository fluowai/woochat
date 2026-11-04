"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { WooChatLogo } from "@/components/brand/wootech-logo";
import { Button } from "@/components/ui/button";
import {
  Home,
  ArrowLeft,
  MessageSquare,
  Users,
  Settings,
  HelpCircle,
} from "lucide-react";
import { ModeToggle } from "@/components/layout/mode-toggle";

export default function NotFound() {
  const router = useRouter();

  return (
    <div className="relative min-h-screen w-full bg-background flex flex-col items-center justify-between p-6 sm:p-10 overflow-hidden selection:bg-primary/20">
      {/* Decorative Warm Ambient Glows */}
      <div className="pointer-events-none absolute -top-40 -left-40 w-96 h-96 rounded-full bg-[#FF7A00]/15 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-40 -right-40 w-96 h-96 rounded-full bg-[#FF6A00]/15 blur-3xl" />

      {/* Header with Logo and Theme Mode Toggle */}
      <header className="w-full max-w-5xl flex items-center justify-between z-10">
        <Link href="/" className="hover:opacity-90 transition-opacity">
          <WooChatLogo variant="horizontal" size="md" showTagline={true} />
        </Link>
        <ModeToggle />
      </header>

      {/* Main 404 Content */}
      <main className="w-full max-w-xl mx-auto flex flex-col items-center text-center my-auto py-8 z-10">
        {/* Visual 404 Badge with Brand Bubble */}
        <div className="relative flex items-center justify-center mb-6">
          <div className="text-7xl sm:text-9xl font-black text-muted/50 tracking-tighter select-none font-mono">
            404
          </div>
          <div className="absolute flex items-center justify-center w-20 h-20 sm:w-24 sm:h-24 rounded-3xl bg-[#FF6A00]/10 border border-[#FF6A00]/25 shadow-xl shadow-orange-500/10 backdrop-blur-xs">
            <WooChatLogo variant="mark" size="lg" />
          </div>
        </div>

        {/* Headings */}
        <h1 className="text-2xl sm:text-3xl font-extrabold text-foreground tracking-tight">
          Página não encontrada
        </h1>
        <p className="mt-3 text-sm sm:text-base text-muted-foreground leading-relaxed max-w-md">
          O link que você tentou acessar não existe, foi transferido para outro endereço ou está temporariamente fora de alcance.
        </p>

        {/* Action Buttons */}
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3 w-full max-w-md">
          <Link
            href="/dashboard"
            className="h-11 px-6 bg-[#FF6A00] hover:bg-[#E55F00] text-white font-semibold rounded-lg shadow-sm hover:shadow-md transition-all inline-flex items-center justify-center gap-2 text-sm"
          >
            <Home className="h-4 w-4" />
            <span>Ir para o Painel</span>
          </Link>

          <Button
            type="button"
            variant="outline"
            onClick={() => router.back()}
            className="h-11 px-5 border-border bg-card hover:bg-muted text-foreground font-medium rounded-lg gap-2"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Voltar à página anterior</span>
          </Button>
        </div>

        {/* Quick Navigation Cards */}
        <div className="mt-12 w-full pt-8 border-t border-border/60">
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-4">
            Destinos Rápidos
          </p>
          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            <Link
              href="/inbox"
              className="flex flex-col items-center p-3 rounded-xl border border-border/60 bg-card hover:bg-muted/60 hover:border-[#FF6A00]/30 transition-all text-center group"
            >
              <MessageSquare className="h-5 w-5 text-muted-foreground group-hover:text-[#FF6A00] transition-colors mb-1" />
              <span className="text-xs font-semibold text-foreground">Inbox</span>
              <span className="text-[10px] text-muted-foreground">Conversas ativas</span>
            </Link>

            <Link
              href="/contacts"
              className="flex flex-col items-center p-3 rounded-xl border border-border/60 bg-card hover:bg-muted/60 hover:border-[#FF6A00]/30 transition-all text-center group"
            >
              <Users className="h-5 w-5 text-muted-foreground group-hover:text-[#FF6A00] transition-colors mb-1" />
              <span className="text-xs font-semibold text-foreground">Contatos</span>
              <span className="text-[10px] text-muted-foreground">Base de clientes</span>
            </Link>

            <Link
              href="/settings"
              className="flex flex-col items-center p-3 rounded-xl border border-border/60 bg-card hover:bg-muted/60 hover:border-[#FF6A00]/30 transition-all text-center group"
            >
              <Settings className="h-5 w-5 text-muted-foreground group-hover:text-[#FF6A00] transition-colors mb-1" />
              <span className="text-xs font-semibold text-foreground">Ajustes</span>
              <span className="text-[10px] text-muted-foreground">Canais & equipe</span>
            </Link>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="w-full max-w-5xl flex items-center justify-center text-xs text-muted-foreground pt-4 z-10">
        <span>WooChat by Wootech — Plataforma Inteligente de Comunicação & Vendas</span>
      </footer>
    </div>
  );
}
