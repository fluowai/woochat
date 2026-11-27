'use client';

import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import { ArrowLeft, Boxes, Loader2, Lock, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/use-auth';
import type { ModuleCode } from '@/lib/saas/modules';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';

interface ModuleGateProps {
  moduleCode: ModuleCode;
  title?: string;
  description?: string;
  children: ReactNode;
}

export function ModuleGate({
  moduleCode,
  title,
  description,
  children,
}: ModuleGateProps) {
  const {
    hasActiveModule,
    getModuleState,
    modulesLoading,
    canEditSettings,
    refreshModules,
    isMegaAdmin,
    isSuperAdmin,
    activeContext,
  } = useAuth();

  const [activating, setActivating] = useState(false);

  // Never block platform/reseller management views or while initial snapshot loads
  if (
    modulesLoading ||
    isMegaAdmin ||
    isSuperAdmin ||
    activeContext === 'platform' ||
    activeContext === 'reseller'
  ) {
    return <>{children}</>;
  }

  if (hasActiveModule(moduleCode)) {
    return <>{children}</>;
  }

  const state = getModuleState(moduleCode);
  const displayName = title ?? state?.name ?? 'Módulo opcional';
  const displayDesc =
    description ??
    state?.description ??
    'Este módulo está oculto porque não faz parte dos recursos iniciais do seu nicho.';

  const entitledByPlan = state ? state.entitledByPlan : true;

  async function handleEnableModule() {
    setActivating(true);
    try {
      const res = await fetch('/api/account/modules', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ moduleCode, enabled: true }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Não foi possível ativar o módulo.');
      }
      await refreshModules();
      toast.success(`Módulo "${displayName}" ativado!`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Erro ao ativar módulo.',
      );
    } finally {
      setActivating(false);
    }
  }

  return (
    <div className="mx-auto max-w-xl py-12 px-4">
      <Card className="border-border">
        <CardHeader className="text-center">
          <div className="mx-auto mb-3 flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            {entitledByPlan ? (
              <Boxes className="size-6" />
            ) : (
              <Lock className="size-6" />
            )}
          </div>
          <CardTitle className="text-xl">{displayName}</CardTitle>
          <CardDescription>{displayDesc}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 text-center">
          {!entitledByPlan ? (
            <p className="text-sm text-muted-foreground">
              Este recurso não está incluído no seu plano atual. Entre em contato com o suporte ou atualize seu plano para liberar o acesso.
            </p>
          ) : canEditSettings ? (
            <p className="text-sm text-muted-foreground">
              Esse módulo foi mantido oculto para deixar seu menu mais limpo, mas está disponível na sua conta e pode ser ativado com 1 clique.
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">
              Este módulo está desativado para a sua empresa. Peça ao administrador da conta para ativá-lo em Configurações → Nicho e módulos.
            </p>
          )}

          <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
            <Link href="/inbox">
              <Button variant="outline" className="gap-2">
                <ArrowLeft className="size-4" />
                Voltar para Caixa de entrada
              </Button>
            </Link>

            {entitledByPlan && canEditSettings ? (
              <Button
                type="button"
                disabled={activating}
                onClick={() => void handleEnableModule()}
                className="gap-2"
              >
                {activating ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    Ativando...
                  </>
                ) : (
                  <>
                    <Sparkles className="size-4" />
                    Ativar este módulo agora
                  </>
                )}
              </Button>
            ) : null}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
