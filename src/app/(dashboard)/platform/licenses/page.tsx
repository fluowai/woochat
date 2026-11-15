'use client';

import { useAuth } from '@/hooks/use-auth';
import { ShieldAlert, Clock, ArrowLeft } from 'lucide-react';
import Link from 'next/link';

export default function PlatformLicensesPage() {
  const { isMegaAdmin, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex h-96 items-center justify-center">
        <Clock className="text-muted-foreground h-6 w-6 animate-spin" />
      </div>
    );
  }

  if (!isMegaAdmin) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <div className="bg-destructive/10 text-destructive mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl">
          <ShieldAlert className="h-7 w-7" />
        </div>
        <h1 className="text-foreground text-2xl font-bold">
          Acesso Restrito ao Mega Admin
        </h1>
        <p className="text-muted-foreground mt-2">
          Esta área é restrita a administradores globais da infraestrutura SaaS
          Wootech.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <div className="text-muted-foreground mb-1 flex items-center gap-2 text-xs">
            <Link
              href="/platform"
              className="hover:text-foreground flex items-center gap-1 transition-colors"
            >
              <ArrowLeft className="h-3 w-3" />
              <span>Visão Geral</span>
            </Link>
            <span>/</span>
            <span className="text-foreground font-medium">
              Licenças & Clusters
            </span>
          </div>
          <h1 className="text-foreground text-2xl font-bold tracking-tight">
            Revendas Hospedadas White-Label
          </h1>
          <p className="text-muted-foreground text-sm">
            Gerencie revendas hospedadas pela aplicação mestre, com domínio,
            Supabase, MinIO, marca e plano isolados.
          </p>
        </div>
      </div>

      <div className="border-border bg-card rounded-xl border p-6">
        <h2 className="text-foreground text-lg font-semibold">
          Provisionamento hospedado
        </h2>
        <p className="text-muted-foreground mt-2 text-sm">
          A entrega por stack foi descontinuada. Crie ou abra uma revenda no
          portal para configurar o domínio e a infraestrutura isolada.
        </p>
        <Link
          href="/platform/resellers"
          className="text-primary mt-4 inline-flex text-sm font-medium hover:underline"
        >
          Abrir revendas
        </Link>
      </div>
    </div>
  );
}
