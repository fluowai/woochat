'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/use-auth';
import type {
  Reseller,
  ResellerManagedCompany,
  ResellerMember,
} from '@/lib/resellers/types';
import {
  Building,
  ShieldCheck,
  Clock,
  Briefcase,
  Palette,
  Wand2,
  ArrowRight,
  KeyRound,
  Globe,
  Settings2,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { InfraPanel } from '@/components/reseller/infra-panel';
import { BrandingPanel } from '@/components/reseller/branding-panel';
import { CreateCompanyDialog } from '@/components/reseller/create-company-dialog';

export default function ResellerPortalPage() {
  const t = useTranslations('Reseller.page');
  const { user, enterTenant } = useAuth();

  const [loading, setLoading] = useState(true);
  const [partner, setPartner] = useState<{
    reseller: Reseller;
    membership: ResellerMember;
  } | null>(null);
  const [companies, setCompanies] = useState<ResellerManagedCompany[]>([]);
  const [enteringId, setEnteringId] = useState<string | null>(null);

  const handleEnterTenant = async (id: string, name: string) => {
    try {
      setEnteringId(id);
      await enterTenant(id, name);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Não foi possível acessar a conta.'
      );
      console.error('[ResellerPortalPage] enterTenant error:', err);
    } finally {
      setEnteringId(null);
    }
  };

  const loadData = useCallback(async () => {
    if (!user) return;
    setLoading(true);

    try {
      const res = await fetch('/api/reseller/portal', { cache: 'no-store' });
      if (!res.ok) {
        setPartner(null);
        setCompanies([]);
      } else {
        const data = (await res.json()) as {
          reseller: Reseller;
          membership: ResellerMember;
          companies: ResellerManagedCompany[];
        };
        setPartner({ reseller: data.reseller, membership: data.membership });
        setCompanies(data.companies ?? []);
      }
    } catch {
      setPartner(null);
      setCompanies([]);
    }

    setLoading(false);
  }, [user]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  if (loading) {
    return (
      <div className="flex h-96 items-center justify-center">
        <Clock className="text-muted-foreground h-6 w-6 animate-spin" />
      </div>
    );
  }

  if (!partner) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <div className="bg-muted text-muted-foreground mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl">
          <Briefcase className="h-7 w-7" />
        </div>
        <h1 className="text-foreground text-2xl font-bold">
          {t('restrictedTitle')}
        </h1>
        <p className="text-muted-foreground mt-2">{t('restrictedDesc')}</p>
      </div>
    );
  }

  const isSuperAdmin = partner.membership.role === 'super_admin';
  const needsOnboarding =
    isSuperAdmin && partner.reseller.branding?.onboarding_completed === false;

  const navItems = [
    { value: 'overview', label: 'Visão geral', description: 'Clientes e status', icon: Building },
    { value: 'branding', label: 'Identidade visual', description: 'Logo, cores e marca', icon: Palette },
    { value: 'infra', label: 'Infraestrutura', description: 'Supabase e armazenamento', icon: ShieldCheck },
  ];

  return (
    <div className="space-y-8 p-6">
      {/* Header */}
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-foreground text-2xl font-bold tracking-tight">
              {partner.reseller.branding?.brand_name || partner.reseller.name}
            </h1>
            <Badge
              variant="outline"
              className="bg-primary/10 text-primary border-primary/20 text-xs uppercase"
            >
              {isSuperAdmin ? t('roleSuperAdmin') : t('roleSupport')}
            </Badge>
          </div>
          <p className="text-muted-foreground">{t('subtitle')}</p>
        </div>

        <div className="flex items-center gap-2">
          {isSuperAdmin && (
            <Link href="/reseller/onboarding">
              <Button variant="outline" size="sm" className="gap-1.5">
                <Wand2 className="text-primary size-3.5" />
                <span>Onboarding Wizard</span>
              </Button>
            </Link>
          )}
          {isSuperAdmin && <CreateCompanyDialog onCreated={loadData} />}
        </div>
      </div>

      {/* Onboarding Invitation Banner */}
      {needsOnboarding && (
        <div className="border-primary/30 bg-primary/5 flex flex-col items-start justify-between gap-4 rounded-xl border p-4 shadow-xs sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <div className="bg-primary/10 text-primary flex size-10 items-center justify-center rounded-lg">
              <Wand2 className="size-5" />
            </div>
            <div>
              <h3 className="text-foreground font-semibold">
                Configure sua Marca White-Label
              </h3>
              <p className="text-muted-foreground text-xs">
                Personalize o nome da plataforma, logo, paleta de cores e valide
                a conexão do seu Supabase e MinIO isolados.
              </p>
            </div>
          </div>
          <Link href="/reseller/onboarding">
            <Button size="sm" className="shrink-0 gap-1.5">
              <span>Iniciar Onboarding</span>
              <ArrowRight className="size-3.5" />
            </Button>
          </Link>
        </div>
      )}

      {/* Reseller workspace navigation */}
      <Tabs defaultValue="overview" className="space-y-6">
        <div className="grid gap-6 lg:grid-cols-[240px_minmax(0,1fr)] lg:items-start">
          <aside className="rounded-xl border border-border bg-card p-2 lg:sticky lg:top-6">
            <div className="px-3 pb-3 pt-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Gestão da revenda</p>
              <p className="mt-1 text-xs text-muted-foreground">Administre sua operação white-label.</p>
            </div>
            <TabsList className="flex h-auto w-full flex-col items-stretch gap-1 bg-transparent p-0">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <TabsTrigger key={item.value} value={item.value} className="h-auto justify-start gap-3 rounded-lg px-3 py-2.5 text-left data-active:bg-primary/10 data-active:text-primary">
                    <Icon className="size-4 shrink-0" />
                    <span className="min-w-0"><span className="block text-sm font-medium">{item.label}</span><span className="block truncate text-xs font-normal text-muted-foreground">{item.description}</span></span>
                  </TabsTrigger>
                );
              })}
            </TabsList>
            <Link href="/reseller/onboarding" className="mt-1 flex items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors hover:bg-muted">
              <Globe className="size-4 shrink-0 text-muted-foreground" />
              <span className="min-w-0"><span className="block text-sm font-medium text-foreground">Domínio e implantação</span><span className="block truncate text-xs text-muted-foreground">DNS, SSL e checklist</span></span>
            </Link>
            <div className="mt-3 border-t border-border pt-3">
              <Link href="/settings" className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">
                <Settings2 className="size-4" /> Configurações
              </Link>
            </div>
          </aside>

          <div className="min-w-0">

        {/* Tab 1: Overview */}
        <TabsContent value="overview" className="space-y-6">
          <div className="grid gap-4 md:grid-cols-2">
            <Card className="border-border bg-card">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-muted-foreground text-sm font-medium">
                  {t('companiesTitle')}
                </CardTitle>
                <Building className="text-primary h-4 w-4" />
              </CardHeader>
              <CardContent>
                <div className="text-foreground text-2xl font-bold">
                  {companies.length}
                </div>
                <p className="text-muted-foreground text-xs">
                  {t('companiesDesc')}
                </p>
              </CardContent>
            </Card>

            <Card className="border-border bg-card">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-muted-foreground text-sm font-medium">
                  {t('partnerLicenseTitle')}
                </CardTitle>
                <ShieldCheck className="h-4 w-4 text-emerald-500" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-emerald-500 capitalize">
                  {partner.reseller.status}
                </div>
                <p className="text-muted-foreground text-xs">
                  {t('partnerLicenseDesc')}
                </p>
              </CardContent>
            </Card>
          </div>

          <Card className="border-border bg-card">
            <CardHeader>
              <CardTitle className="text-lg">{t('clientsTitle')}</CardTitle>
              <CardDescription>{t('clientsDesc')}</CardDescription>
            </CardHeader>
            <CardContent>
              {companies.length === 0 ? (
                <div className="text-muted-foreground py-8 text-center text-sm">
                  {t('clientsEmpty')}
                </div>
              ) : (
                <div className="divide-border divide-y">
                  {companies.map((c) => (
                    <div
                      key={c.id}
                      className="flex items-center justify-between py-3.5"
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="text-foreground font-semibold">
                            {c.name}
                          </span>
                          <Badge
                            variant="secondary"
                            className="text-xs capitalize"
                          >
                            {c.segment}
                          </Badge>
                        </div>
                        <p className="text-muted-foreground text-xs">
                          {t('createdAt', {
                            date: new Date(c.createdAt).toLocaleDateString(),
                          })}
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <Badge
                          className={
                            c.subscriptionStatus === 'active'
                              ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-500'
                              : 'bg-muted text-muted-foreground'
                          }
                        >
                          {c.subscriptionStatus ?? t('subscriptionFallback')}
                        </Badge>
                        <Button
                          size="sm"
                          onClick={() => handleEnterTenant(c.id, c.name)}
                          disabled={enteringId === c.id}
                          className="h-8 cursor-pointer gap-1.5 bg-amber-500 px-3 text-xs font-medium text-white shadow-xs hover:bg-amber-600"
                          title={`Entrar na conta de ${c.name} (Chave de Parceiro)`}
                        >
                          {enteringId === c.id ? (
                            <Clock className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <KeyRound className="h-3.5 w-3.5" />
                          )}
                          <span>Acessar</span>
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 2: Branding */}
        <TabsContent value="branding">
          <BrandingPanel canEdit={isSuperAdmin} />
        </TabsContent>

        {/* Tab 3: Infrastructure (Supabase & MinIO) */}
        <TabsContent value="infra">
          <InfraPanel canEdit={isSuperAdmin} />
        </TabsContent>
          </div>
        </div>
      </Tabs>
    </div>
  );
}
