"use client";

import { useAuth } from "@/hooks/use-auth";
import { ShieldAlert, Clock, ArrowLeft } from "lucide-react";
import Link from "next/link";
import { LicensesStacksPanel } from "@/components/platform/licenses-stacks-panel";

export default function PlatformLicensesPage() {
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
      <div className="flex items-center justify-between">
        <div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground mb-1">
            <Link href="/platform" className="hover:text-foreground transition-colors flex items-center gap-1">
              <ArrowLeft className="h-3 w-3" />
              <span>Visão Geral</span>
            </Link>
            <span>/</span>
            <span className="text-foreground font-medium">Licenças & Clusters</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Licenças Criptográficas & Stacks de Infraestrutura
          </h1>
          <p className="text-sm text-muted-foreground">
            Emissão de assinaturas RSA-SHA256, ativação de instâncias on-premise e monitoramento do cluster Swarm.
          </p>
        </div>
      </div>

      <LicensesStacksPanel canIssue={isMegaAdmin} />
    </div>
  );
}
