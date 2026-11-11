"use client";

import { useAuth } from "@/hooks/use-auth";
import { ShieldAlert, Clock, ArrowLeft, UserPlus } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { ResellersPanel } from "@/components/platform/resellers-panel";

export default function PlatformResellersPage() {
  const { isMegaAdmin, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex h-96 items-center justify-center">
        <Clock className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!isMegaAdmin) {
    return (
      <div className="mx-auto max-w-2xl py-16 px-4 text-center">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-destructive/10 text-destructive">
          <ShieldAlert className="h-7 w-7" />
        </div>
        <h1 className="text-2xl font-bold text-foreground">Acesso Restrito ao Mega Admin</h1>
        <p className="mt-2 text-muted-foreground">
          Esta área é restrita a administradores globais da infraestrutura SaaS Wootech.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground mb-1">
            <Link href="/platform" className="hover:text-foreground transition-colors flex items-center gap-1">
              <ArrowLeft className="h-3 w-3" />
              <span>Visão Geral</span>
            </Link>
            <span>/</span>
            <span className="text-foreground font-medium">Revendas White Label</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Revendas Parceiras (White Label)
          </h1>
          <p className="text-sm text-muted-foreground">
            Organizações de parceiros autorizados a comercializar e distribuir instâncias sob sua própria marca.
          </p>
        </div>
        <Link href="/platform/tenants?tab=direct">
          <Button variant="outline" size="sm" className="gap-1.5">
            <UserPlus className="h-4 w-4 text-primary" />
            <span>Usuários Normais & Planos Diretos</span>
          </Button>
        </Link>
      </div>

      <ResellersPanel canManage={isMegaAdmin} />
    </div>
  );
}
