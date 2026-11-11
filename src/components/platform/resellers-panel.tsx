'use client';

import { useEffect, useState, useCallback } from 'react';
import { toast } from 'sonner';
import { Building2, CheckCircle2, AlertTriangle, XCircle, RefreshCw, KeyRound, Clock } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/use-auth';
import { CreateResellerDialog } from './create-reseller-dialog';

interface ResellerItem {
  id: string;
  name: string;
  slug: string;
  document?: string | null;
  contactEmail: string;
  status: 'active' | 'suspended' | 'trial';
  createdAt: string;
  membersCount: number;
  companiesCount: number;
}

export function ResellersPanel({ canManage = false }: { canManage?: boolean }) {
  const { enterReseller } = useAuth();
  const [resellers, setResellers] = useState<ResellerItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [enteringId, setEnteringId] = useState<string | null>(null);

  const handleEnterReseller = async (reseller: ResellerItem) => {
    try {
      setEnteringId(reseller.id);
      await enterReseller(reseller.id, reseller.name);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível acessar o portal da revenda.');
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

  return (
    <Card className="border-border bg-card">
      <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Building2 className="h-5 w-5 text-primary" />
            <CardTitle className="text-lg">Revendas Parceiras (White Label)</CardTitle>
          </div>
          <CardDescription>
            Organizações de parceiros comerciais autorizados a distribuir instâncias e gerenciar empresas clientes.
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
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Atualizar
            </Button>
            <CreateResellerDialog onCreated={loadResellers} />
          </div>
        )}
      </CardHeader>

      <CardContent>
        {loading && resellers.length === 0 ? (
          <div className="py-8 text-center text-sm text-muted-foreground">
            Carregando organizações parceiras...
          </div>
        ) : resellers.length === 0 ? (
          <div className="py-8 text-center text-sm text-muted-foreground">
            Nenhuma revenda cadastrada na plataforma ainda.
          </div>
        ) : (
          <div className="divide-y divide-border">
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
                      <span className="font-semibold text-foreground text-base">{r.name}</span>
                      <span className="text-xs font-mono bg-muted px-2 py-0.5 rounded text-muted-foreground">
                        {r.slug}
                      </span>
                      {isActive && (
                        <Badge className="bg-emerald-500/10 text-emerald-500 border-emerald-500/20 text-xs">
                          <CheckCircle2 className="mr-1 h-3 w-3" />
                          Ativo
                        </Badge>
                      )}
                      {isTrial && (
                        <Badge className="bg-amber-500/10 text-amber-500 border-amber-500/20 text-xs">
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
                    <p className="text-xs text-muted-foreground">
                      Contato: <span className="text-foreground">{r.contactEmail}</span>
                      {r.document ? ` • Doc: ${r.document}` : ''} • Criado em{' '}
                      {new Date(r.createdAt).toLocaleDateString()}
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <span className="rounded-md border border-border bg-background px-2 py-1">
                        🏢 <strong>{r.companiesCount}</strong> empresas
                      </span>
                      <span className="rounded-md border border-border bg-background px-2 py-1">
                        👥 <strong>{r.membersCount}</strong> membros
                      </span>
                    </div>

                    {canManage && (
                      <div className="flex items-center gap-2">
                        <Button
                          size="sm"
                          onClick={() => handleEnterReseller(r)}
                          disabled={enteringId === r.id}
                          className="h-8 gap-1.5 bg-amber-500 hover:bg-amber-600 text-white font-medium text-xs px-3 shadow-xs cursor-pointer"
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
                          variant={isActive ? 'destructive' : 'outline'}
                          size="sm"
                          onClick={() => toggleStatus(r)}
                          className="text-xs"
                        >
                          {isActive ? 'Suspender' : 'Ativar'}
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
    </Card>
  );
}
