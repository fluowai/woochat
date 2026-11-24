'use client';

import { useEffect, useState, useCallback } from 'react';
import { toast } from 'sonner';
import {
  Building2,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  RefreshCw,
  KeyRound,
  Clock,
  Trash2,
  Pencil,
} from 'lucide-react';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/use-auth';
import { CreateResellerDialog } from './create-reseller-dialog';
import { EditResellerDialog } from './edit-reseller-dialog';
import {
  FALLBACK_PLANS,
  type PlatformPlanItem,
  type ResellerItem,
} from './types';

export function ResellersPanel({ canManage = false }: { canManage?: boolean }) {
  const { enterReseller } = useAuth();
  const [resellers, setResellers] = useState<ResellerItem[]>([]);
  const [plans, setPlans] = useState<PlatformPlanItem[]>(FALLBACK_PLANS);
  const [loading, setLoading] = useState(true);
  const [enteringId, setEnteringId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [editingReseller, setEditingReseller] = useState<ResellerItem | null>(
    null
  );

  const handleEnterReseller = async (reseller: ResellerItem) => {
    try {
      setEnteringId(reseller.id);
      await enterReseller(reseller.id, reseller.name);
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : 'Não foi possível acessar o portal da revenda.'
      );
    } finally {
      setEnteringId(null);
    }
  };

  const loadResellers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/platform/resellers');
      if (!res.ok) {
        throw new Error('Falha ao carregar revendas.');
      }
      const data = await res.json();
      setResellers(data.resellers ?? []);
    } catch (err) {
      console.error('[ResellersPanel] error:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadResellers();
  }, [loadResellers]);

  useEffect(() => {
    if (!canManage) return;
    fetch('/api/platform/plans')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (Array.isArray(data?.plans) && data.plans.length > 0) {
          setPlans(data.plans);
        }
      })
      .catch(() => undefined);
  }, [canManage]);

  const toggleStatus = async (reseller: ResellerItem) => {
    const nextStatus = reseller.status === 'active' ? 'suspended' : 'active';
    try {
      const res = await fetch('/api/platform/resellers', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          resellerId: reseller.id,
          status: nextStatus,
        }),
      });

      if (!res.ok) {
        throw new Error('Falha ao atualizar status da revenda.');
      }

      toast.success(
        `Revenda "${reseller.name}" agora está ${nextStatus === 'active' ? 'Ativa' : 'Suspensa'}.`
      );
      loadResellers();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao atualizar.');
    }
  };

  const deleteReseller = async (reseller: ResellerItem) => {
    const confirmed = window.confirm(
      `Excluir a revenda "${reseller.name}"? Os membros, licenças e configurações vinculadas serão removidos. As empresas clientes serão preservadas e desvinculadas.`
    );
    if (!confirmed) return;

    setDeletingId(reseller.id);
    try {
      const res = await fetch('/api/platform/resellers', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ resellerId: reseller.id }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Falha ao excluir a revenda.');
      toast.success(`Revenda "${reseller.name}" excluída com sucesso.`);
      await loadResellers();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Erro ao excluir revenda.'
      );
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <Card className="border-border bg-card">
      <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Building2 className="text-primary h-5 w-5" />
            <CardTitle className="text-lg">
              Revendas Parceiras (White Label)
            </CardTitle>
          </div>
          <CardDescription>
            Organizações de parceiros comerciais autorizados a distribuir
            instâncias e gerenciar empresas clientes.
          </CardDescription>
        </div>

        {canManage && (
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={loadResellers}
              disabled={loading}
              className="gap-1.5"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
              />
              Atualizar
            </Button>
            <CreateResellerDialog onCreated={loadResellers} />
          </div>
        )}
      </CardHeader>

      <CardContent>
        {loading && resellers.length === 0 ? (
          <div className="text-muted-foreground py-8 text-center text-sm">
            Carregando organizações parceiras...
          </div>
        ) : resellers.length === 0 ? (
          <div className="text-muted-foreground py-8 text-center text-sm">
            Nenhuma revenda cadastrada na plataforma ainda.
          </div>
        ) : (
          <div className="divide-border divide-y">
            {resellers.map((r) => {
              const isActive = r.status === 'active';
              const isTrial = r.status === 'trial';
              const isSuspended = r.status === 'suspended';

              return (
                <div
                  key={r.id}
                  className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2.5">
                      <span className="text-foreground text-base font-semibold">
                        {r.name}
                      </span>
                      <span className="bg-muted text-muted-foreground rounded px-2 py-0.5 font-mono text-xs">
                        {r.slug}
                      </span>
                      {isActive && (
                        <Badge className="border-emerald-500/20 bg-emerald-500/10 text-xs text-emerald-500">
                          <CheckCircle2 className="mr-1 h-3 w-3" />
                          Ativo
                        </Badge>
                      )}
                      {isTrial && (
                        <Badge className="border-amber-500/20 bg-amber-500/10 text-xs text-amber-500">
                          <AlertTriangle className="mr-1 h-3 w-3" />
                          Trial
                        </Badge>
                      )}
                      {isSuspended && (
                        <Badge className="bg-destructive/10 text-destructive border-destructive/20 text-xs">
                          <XCircle className="mr-1 h-3 w-3" />
                          Suspenso
                        </Badge>
                      )}
                    </div>
                    <p className="text-muted-foreground text-xs">
                      Contato:{' '}
                      <span className="text-foreground">{r.contactEmail}</span>
                      {r.document ? ` • Doc: ${r.document}` : ''} • Criado em{' '}
                      {new Date(r.createdAt).toLocaleDateString()}
                    </p>
                    {(r.plan || r.subscriptionEndsAt) && (
                      <p className="text-muted-foreground text-xs">
                        Plano:{' '}
                        <span className="text-foreground font-medium">
                          {r.plan?.name ?? 'Não definido'}
                        </span>
                        {r.subscriptionEndsAt
                          ? ` • Vencimento em ${new Date(r.subscriptionEndsAt).toLocaleDateString('pt-BR')}`
                          : ''}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="text-muted-foreground flex items-center gap-2 text-xs">
                      <span className="border-border bg-background rounded-md border px-2 py-1">
                        🏢 <strong>{r.companiesCount}</strong> empresas
                      </span>
                      <span className="border-border bg-background rounded-md border px-2 py-1">
                        👥 <strong>{r.membersCount}</strong> membros
                      </span>
                    </div>

                    {canManage && (
                      <div className="flex items-center gap-2">
                        <Button
                          size="sm"
                          onClick={() => handleEnterReseller(r)}
                          disabled={enteringId === r.id}
                          className="h-8 cursor-pointer gap-1.5 bg-amber-500 px-3 text-xs font-medium text-white shadow-xs hover:bg-amber-600"
                          title={`Acessar portal da revenda ${r.name} (Suporte)`}
                        >
                          {enteringId === r.id ? (
                            <Clock className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <KeyRound className="h-3.5 w-3.5" />
                          )}
                          <span>Acessar</span>
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setEditingReseller(r)}
                          disabled={deletingId === r.id || enteringId === r.id}
                          className="h-8 cursor-pointer gap-1.5 text-xs"
                          title={`Editar dados e plano de ${r.name}`}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          <span>Editar</span>
                        </Button>
                        <Button
                          variant={isActive ? 'destructive' : 'outline'}
                          size="sm"
                          onClick={() => toggleStatus(r)}
                          className="text-xs"
                        >
                          {isActive ? 'Suspender' : 'Ativar'}
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => deleteReseller(r)}
                          disabled={deletingId === r.id || enteringId === r.id}
                          className="border-destructive/30 text-destructive hover:bg-destructive/10 hover:text-destructive h-8 gap-1.5"
                          title={`Excluir revenda ${r.name}`}
                        >
                          {deletingId === r.id ? (
                            <Clock className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="h-3.5 w-3.5" />
                          )}
                          <span className="sr-only sm:not-sr-only">
                            Excluir
                          </span>
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>

      <EditResellerDialog
        reseller={editingReseller}
        open={Boolean(editingReseller)}
        onOpenChange={(open) => {
          if (!open) setEditingReseller(null);
        }}
        plans={plans}
        onUpdated={loadResellers}
      />
    </Card>
  );
}
