'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import {
  ArrowLeft,
  Building,
  Building2,
  Clock,
  CreditCard,
  KeyRound,
  Layers,
  Mail,
  RefreshCw,
  Search,
  ShieldAlert,
  Smartphone,
  UserCheck,
  Users,
  Zap,
} from 'lucide-react';
import { useAuth } from '@/hooks/use-auth';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { CreateDirectUserDialog } from '@/components/platform/create-direct-user-dialog';
import { ManageTenantPlanDialog } from '@/components/platform/manage-tenant-plan-dialog';
import { ResellersPanel } from '@/components/platform/resellers-panel';
import {
  FALLBACK_PLANS,
  type PlatformPlanItem,
  type TenantItem,
} from '@/components/platform/types';

const STATUS_BADGE: Record<string, { label: string; className: string }> = {
  active: {
    label: 'Ativo',
    className: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20',
  },
  trial: {
    label: 'Trial',
    className: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20',
  },
  past_due: {
    label: 'Em atraso',
    className: 'bg-orange-500/10 text-orange-600 dark:text-orange-400 border-orange-500/20',
  },
  suspended: {
    label: 'Suspenso',
    className: 'bg-destructive/10 text-destructive border-destructive/20',
  },
  canceled: {
    label: 'Cancelado',
    className: 'bg-muted text-muted-foreground border-border',
  },
};

function formatDatePtBr(iso?: string | null): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleDateString('pt-BR');
}

interface TenantListProps {
  items: TenantItem[];
  loading: boolean;
  emptyMessage: string;
  enteringId: string | null;
  onEnterTenant: (id: string, name: string) => void;
  onManagePlan: (tenant: TenantItem) => void;
  onToggleMedicalModule: (tenant: TenantItem) => void;
  togglingMedicalId: string | null;
}

function TenantList({
  items,
  loading,
  emptyMessage,
  enteringId,
  onEnterTenant,
  onManagePlan,
  onToggleMedicalModule,
  togglingMedicalId,
}: TenantListProps) {
  if (loading) {
    return (
      <div className="text-muted-foreground py-12 text-center">
        <Clock className="mx-auto mb-2 h-6 w-6 animate-spin" />
        <p className="text-xs">Carregando usuários e contas...</p>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="text-muted-foreground py-12 text-center">
        <p className="text-sm">{emptyMessage}</p>
      </div>
    );
  }

  return (
    <div className="divide-y divide-border/60">
      {items.map((t) => {
        const subStatus = t.subscription?.status ?? 'none';
        const statusInfo = STATUS_BADGE[subStatus];

        return (
          <div
            key={t.id}
            className="flex flex-col justify-between gap-3 py-3.5 sm:flex-row sm:items-center"
          >
            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h4 className="text-foreground font-semibold text-sm">
                  {t.ownerName}
                </h4>
                {t.name && t.name !== t.ownerName && (
                  <span className="text-muted-foreground text-xs">
                    • {t.name}
                  </span>
                )}
                <Badge variant="outline" className="font-mono text-[10px] uppercase">
                  {t.segment}
                </Badge>

                {t.subscription ? (
                  <>
                    <Badge className="bg-primary/10 text-primary border-primary/20 text-[10px]">
                      <Layers className="mr-1 h-2.5 w-2.5" />
                      {t.subscription.planName}
                    </Badge>
                    {statusInfo && (
                      <Badge className={`${statusInfo.className} text-[10px]`}>
                        {statusInfo.label}
                      </Badge>
                    )}
                  </>
                ) : (
                  <Badge variant="secondary" className="text-[10px]">
                    Sem plano
                  </Badge>
                )}
              </div>

              <div className="text-muted-foreground flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                {t.ownerEmail && (
                  <span className="flex items-center gap-1">
                    <Mail className="h-3 w-3" />
                    <span className="text-foreground/90">{t.ownerEmail}</span>
                  </span>
                )}
                <span className="flex items-center gap-1">
                  <Building2 className="h-3 w-3" />
                  Origem:{' '}
                  <strong className="text-foreground font-medium">
                    {t.isDirect ? 'Direto (Sem Revenda)' : t.resellerName}
                  </strong>
                </span>
                <span>Criado em: {formatDatePtBr(t.createdAt)}</span>
                {t.subscription?.currentPeriodEnd && (
                  <span>
                    Validade: {formatDatePtBr(t.subscription.currentPeriodEnd)}
                  </span>
                )}
              </div>

              {t.users.length > 1 && (
                <div className="text-muted-foreground flex flex-wrap items-center gap-1.5 pt-0.5 text-[11px]">
                  <span className="font-medium">Equipe:</span>
                  {t.users.slice(0, 4).map((u) => (
                    <span
                      key={u.userId}
                      className="bg-muted/60 rounded px-1.5 py-0.5"
                    >
                      {u.fullName}
                      {u.email ? ` (${u.email})` : ''}
                    </span>
                  ))}
                  {t.users.length > 4 && (
                    <span>+{t.users.length - 4} mais</span>
                  )}
                </div>
              )}
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2.5">
              <div className="text-muted-foreground hidden items-center gap-3 text-xs lg:flex">
                <span className="flex items-center gap-1">
                  <Smartphone className="text-primary h-3.5 w-3.5" />
                  {t.channelsCount} canal
                </span>
                <span className="flex items-center gap-1">
                  <Users className="h-3.5 w-3.5 text-blue-500" />
                  {t.usersCount} usuário{t.usersCount === 1 ? '' : 's'}
                </span>
              </div>

              <Link href="/platform/freellm">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 gap-1.5 text-xs cursor-pointer border-amber-500/30 text-amber-600 dark:text-amber-400 hover:bg-amber-500/10"
                  title={`Gerenciar créditos FreeLLM de ${t.ownerName}`}
                >
                  <Zap className="h-3.5 w-3.5 text-amber-500" />
                  <span>FreeLLM</span>
                </Button>
              </Link>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onManagePlan(t)}
                className="h-8 gap-1.5 text-xs cursor-pointer"
                title={`Vender ou alterar plano de ${t.ownerName}`}
              >
                <CreditCard className="h-3.5 w-3.5" />
                <span>Plano</span>
              </Button>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onToggleMedicalModule(t)}
                disabled={togglingMedicalId === t.id}
                className="h-8 gap-1.5 text-xs cursor-pointer border-rose-500/30 text-rose-600 dark:text-rose-400"
                title={`${t.medicalClinicCommercialEnabled ? 'Desativar' : 'Ativar'} Clínica Comercial IA para ${t.name}`}
              >
                {togglingMedicalId === t.id ? <Clock className="h-3.5 w-3.5 animate-spin" /> : <Building className="h-3.5 w-3.5" />}
                <span>{t.medicalClinicCommercialEnabled ? 'Clínica IA ativa' : 'Ativar Clínica IA'}</span>
              </Button>

              <Button
                type="button"
                size="sm"
                onClick={() => onEnterTenant(t.id, t.name)}
                disabled={enteringId === t.id}
                className="h-8 gap-1.5 bg-amber-500 hover:bg-amber-600 text-white font-medium text-xs px-3 shadow-xs cursor-pointer"
                title={`Logar na conta de ${t.ownerName} (${t.name}) para prestar suporte`}
                aria-label={`Logar na conta de ${t.ownerName} para suporte`}
              >
                {enteringId === t.id ? (
                  <Clock className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <KeyRound className="h-3.5 w-3.5" />
                )}
                <span>Suporte</span>
              </Button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default function PlatformTenantsPage() {
  const { isMegaAdmin, loading: authLoading, enterTenant } = useAuth();
  const [loading, setLoading] = useState(true);
  const [tenants, setTenants] = useState<TenantItem[]>([]);
  const [plans, setPlans] = useState<PlatformPlanItem[]>(FALLBACK_PLANS);
  const [search, setSearch] = useState('');
  const [activeTab, setActiveTab] = useState<'direct' | 'resellers' | 'all'>('direct');
  const [enteringId, setEnteringId] = useState<string | null>(null);
  const [planDialogTenant, setPlanDialogTenant] = useState<TenantItem | null>(null);
  const [togglingMedicalId, setTogglingMedicalId] = useState<string | null>(null);

  const handleToggleMedicalModule = async (tenant: TenantItem) => {
    setTogglingMedicalId(tenant.id);
    try {
      const res = await fetch(`/api/platform/tenants/${tenant.id}/modules`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: !tenant.medicalClinicCommercialEnabled }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Não foi possível alterar o módulo.');
      setTenants((current) => current.map((item) => item.id === tenant.id ? { ...item, medicalClinicCommercialEnabled: Boolean(data.enabled) } : item));
      toast.success(Boolean(data.enabled) ? 'Clínica Comercial IA ativada.' : 'Clínica Comercial IA desativada.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível alterar o módulo.');
    } finally { setTogglingMedicalId(null); }
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const tabParam = new URLSearchParams(window.location.search).get('tab');
    if (tabParam === 'direct' || tabParam === 'resellers' || tabParam === 'all') {
      setActiveTab(tabParam);
    }
  }, []);

  const handleEnterTenant = async (id: string, name: string) => {
    try {
      setEnteringId(id);
      await enterTenant(id, name);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível acessar a conta.');
      console.error('[PlatformTenantsPage] enterTenant error:', err);
    } finally {
      setEnteringId(null);
    }
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [tenantsRes, plansRes] = await Promise.all([
        fetch('/api/platform/tenants', { cache: 'no-store' }),
        fetch('/api/platform/plans', { cache: 'no-store' }),
      ]);

      if (!tenantsRes.ok) {
        const errData = await tenantsRes.json().catch(() => ({}));
        throw new Error(errData.error || 'Falha ao carregar usuários e contas.');
      }

      const tenantsData = (await tenantsRes.json()) as { tenants?: TenantItem[] };
      setTenants(tenantsData.tenants ?? []);

      if (plansRes.ok) {
        const plansData = (await plansRes.json()) as { plans?: PlatformPlanItem[] };
        if (plansData.plans && plansData.plans.length > 0) {
          setPlans(plansData.plans);
        }
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao listar contas.');
      console.error('[PlatformTenantsPage] error:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!authLoading && isMegaAdmin) {
      loadData();
    } else if (!authLoading) {
      setLoading(false);
    }
  }, [authLoading, isMegaAdmin, loadData]);

  const matchesSearch = useCallback(
    (t: TenantItem) => {
      const q = search.trim().toLowerCase();
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        t.ownerName.toLowerCase().includes(q) ||
        (t.ownerEmail?.toLowerCase().includes(q) ?? false) ||
        t.resellerName.toLowerCase().includes(q) ||
        t.segment.toLowerCase().includes(q) ||
        (t.subscription?.planName.toLowerCase().includes(q) ?? false) ||
        t.users.some(
          (u) =>
            u.fullName.toLowerCase().includes(q) ||
            (u.email?.toLowerCase().includes(q) ?? false)
        )
      );
    },
    [search]
  );

  const directTenants = useMemo(
    () => tenants.filter((t) => t.isDirect && matchesSearch(t)),
    [tenants, matchesSearch]
  );

  const resellerTenants = useMemo(
    () => tenants.filter((t) => !t.isDirect && matchesSearch(t)),
    [tenants, matchesSearch]
  );

  const allTenants = useMemo(
    () => tenants.filter(matchesSearch),
    [tenants, matchesSearch]
  );

  const directCount = useMemo(() => tenants.filter((t) => t.isDirect).length, [tenants]);
  const resellerCount = useMemo(() => tenants.filter((t) => !t.isDirect).length, [tenants]);

  if (authLoading) {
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
        <h1 className="text-foreground text-2xl font-bold">Acesso Restrito ao Mega Admin</h1>
        <p className="text-muted-foreground mt-2">
          Esta área é restrita a administradores globais da infraestrutura SaaS Wootech.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="text-muted-foreground mb-1 flex items-center gap-2 text-xs">
            <Link href="/platform" className="hover:text-foreground flex items-center gap-1 transition-colors">
              <ArrowLeft className="h-3 w-3" />
              <span>Visão Geral</span>
            </Link>
            <span>/</span>
            <span className="text-foreground font-medium">Usuários & Contas</span>
          </div>
          <h1 className="text-foreground text-2xl font-bold tracking-tight">
            Usuários, Planos Diretos & Contas
          </h1>
          <p className="text-muted-foreground text-sm">
            Crie usuários normais sem revenda para vender planos diretamente, gerencie revendas e acesse qualquer conta via chave de suporte.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button variant="outline" size="sm" onClick={loadData} disabled={loading} className="gap-2">
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            <span>Atualizar</span>
          </Button>
          <CreateDirectUserDialog
            plans={plans}
            onCreated={() => {
              setActiveTab('direct');
              loadData();
            }}
          />
        </div>
      </div>

      {/* Tabs: Normal Users (Direct) vs Resellers vs All */}
      <Tabs
        value={activeTab}
        onValueChange={(val) => {
          if (val === 'direct' || val === 'resellers' || val === 'all') {
            setActiveTab(val);
          }
        }}
        className="space-y-4"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <TabsList className="bg-muted/60 p-1">
            <TabsTrigger value="direct" className="gap-1.5 px-3 text-xs">
              <UserCheck className="h-3.5 w-3.5" />
              <span>Usuários Normais (Sem Revenda)</span>
              <Badge variant="secondary" className="ml-1 h-4 px-1.5 text-[10px]">
                {directCount}
              </Badge>
            </TabsTrigger>
            <TabsTrigger value="resellers" className="gap-1.5 px-3 text-xs">
              <Building2 className="h-3.5 w-3.5" />
              <span>Revendas & Clientes</span>
              <Badge variant="secondary" className="ml-1 h-4 px-1.5 text-[10px]">
                {resellerCount}
              </Badge>
            </TabsTrigger>
            <TabsTrigger value="all" className="gap-1.5 px-3 text-xs">
              <Building className="h-3.5 w-3.5" />
              <span>Todas as Contas</span>
              <Badge variant="secondary" className="ml-1 h-4 px-1.5 text-[10px]">
                {tenants.length}
              </Badge>
            </TabsTrigger>
          </TabsList>

          <div className="relative w-full sm:w-72">
            <Search className="text-muted-foreground absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2" />
            <Input
              placeholder="Buscar por nome, e-mail, plano..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-9 pl-9 text-xs"
            />
          </div>
        </div>

        {/* Tab 1: Direct / Normal Users (No Reseller) */}
        <TabsContent value="direct">
          <Card className="border-border bg-card">
            <CardHeader className="flex flex-col gap-3 pb-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <UserCheck className="text-primary h-5 w-5" />
                  <CardTitle className="text-base font-semibold">
                    Usuários Normais — Venda Direta ({directTenants.length})
                  </CardTitle>
                </div>
                <CardDescription className="text-xs">
                  Clientes diretos sem vínculo com revenda. Use o botão com chave para entrar na conta e prestar suporte.
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              <TenantList
                items={directTenants}
                loading={loading}
                emptyMessage="Nenhum usuário direto cadastrado ainda. Clique em 'Novo Usuário (Sem Revenda)' para criar e vender um plano."
                enteringId={enteringId}
                onEnterTenant={handleEnterTenant}
                onManagePlan={setPlanDialogTenant}
                onToggleMedicalModule={handleToggleMedicalModule}
                togglingMedicalId={togglingMedicalId}
              />
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 2: Resellers & Reseller Client Accounts */}
        <TabsContent value="resellers" className="space-y-6">
          <ResellersPanel canManage={isMegaAdmin} />

          <Card className="border-border bg-card">
            <CardHeader className="pb-3">
              <div className="flex items-center gap-2">
                <Building2 className="text-primary h-5 w-5" />
                <CardTitle className="text-base font-semibold">
                  Contas de Clientes via Revenda ({resellerTenants.length})
                </CardTitle>
              </div>
              <CardDescription className="text-xs">
                Empresas gerenciadas por parceiros revendedores. O Mega Admin também pode acessar qualquer conta via chave para suporte.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <TenantList
                items={resellerTenants}
                loading={loading}
                emptyMessage="Nenhuma conta vinculada a revenda encontrada."
                enteringId={enteringId}
                onEnterTenant={handleEnterTenant}
                onManagePlan={setPlanDialogTenant}
                onToggleMedicalModule={handleToggleMedicalModule}
                togglingMedicalId={togglingMedicalId}
              />
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 3: All Accounts */}
        <TabsContent value="all">
          <Card className="border-border bg-card">
            <CardHeader className="pb-3">
              <div className="flex items-center gap-2">
                <Building className="text-primary h-5 w-5" />
                <CardTitle className="text-base font-semibold">
                  Todas as Organizações & Usuários ({allTenants.length})
                </CardTitle>
              </div>
              <CardDescription className="text-xs">
                Visão global consolidada (clientes diretos + contas de revendas) com acesso rápido para suporte.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <TenantList
                items={allTenants}
                loading={loading}
                emptyMessage="Nenhuma conta encontrada para a busca."
                enteringId={enteringId}
                onEnterTenant={handleEnterTenant}
                onManagePlan={setPlanDialogTenant}
                onToggleMedicalModule={handleToggleMedicalModule}
                togglingMedicalId={togglingMedicalId}
              />
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <ManageTenantPlanDialog
        tenant={planDialogTenant}
        open={Boolean(planDialogTenant)}
        onOpenChange={(open) => {
          if (!open) setPlanDialogTenant(null);
        }}
        plans={plans}
        onUpdated={loadData}
      />
    </div>
  );
}
