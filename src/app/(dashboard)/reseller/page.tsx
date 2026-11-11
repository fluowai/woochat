"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { useAuth } from "@/hooks/use-auth";
import type { Reseller, ResellerManagedCompany, ResellerMember } from "@/lib/resellers/types";
import {
  Building,
  ShieldCheck,
  Clock,
  Briefcase,
  Palette,
  Layers,
  Wand2,
  ArrowRight,
  KeyRound,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { InfraPanel } from "@/components/reseller/infra-panel";
import { LicensePanel } from "@/components/reseller/license-panel";
import { StackPanel } from "@/components/reseller/stack-panel";
import { BrandingPanel } from "@/components/reseller/branding-panel";
import { CreateCompanyDialog } from "@/components/reseller/create-company-dialog";

export default function ResellerPortalPage() {
  const t = useTranslations("Reseller.page");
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
      toast.error(err instanceof Error ? err.message : "Não foi possível acessar a conta.");
      console.error("[ResellerPortalPage] enterTenant error:", err);
    } finally {
      setEnteringId(null);
    }
  };

  const loadData = useCallback(async () => {
    if (!user) return;
    setLoading(true);

    try {
      const res = await fetch("/api/reseller/portal", { cache: "no-store" });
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
        <Clock className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!partner) {
    return (
      <div className="mx-auto max-w-2xl py-16 px-4 text-center">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
          <Briefcase className="h-7 w-7" />
        </div>
        <h1 className="text-2xl font-bold text-foreground">{t("restrictedTitle")}</h1>
        <p className="mt-2 text-muted-foreground">{t("restrictedDesc")}</p>
      </div>
    );
  }

  const isSuperAdmin = partner.membership.role === "super_admin";
  const needsOnboarding = isSuperAdmin && partner.reseller.branding?.onboarding_completed === false;

  return (
    <div className="space-y-8 p-6">
      {/* Header */}
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              {partner.reseller.branding?.brand_name || partner.reseller.name}
            </h1>
            <Badge variant="outline" className="text-xs uppercase bg-primary/10 text-primary border-primary/20">
              {isSuperAdmin ? t("roleSuperAdmin") : t("roleSupport")}
            </Badge>
          </div>
          <p className="text-muted-foreground">{t("subtitle")}</p>
        </div>

        <div className="flex items-center gap-2">
          {isSuperAdmin && (
            <Link href="/reseller/onboarding">
              <Button variant="outline" size="sm" className="gap-1.5">
                <Wand2 className="size-3.5 text-primary" />
                <span>Onboarding Wizard</span>
              </Button>
            </Link>
          )}
          {isSuperAdmin && (
            <CreateCompanyDialog onCreated={loadData} />
          )}
        </div>
      </div>

      {/* Onboarding Invitation Banner */}
      {needsOnboarding && (
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 rounded-xl border border-primary/30 bg-primary/5 p-4 shadow-xs">
          <div className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Wand2 className="size-5" />
            </div>
            <div>
              <h3 className="font-semibold text-foreground">Configure sua Marca White-Label</h3>
              <p className="text-xs text-muted-foreground">
                Personalize o nome da plataforma, logo, paleta de cores e valide a conexão do seu Supabase e MinIO isolados.
              </p>
            </div>
          </div>
          <Link href="/reseller/onboarding">
            <Button size="sm" className="gap-1.5 shrink-0">
              <span>Iniciar Onboarding</span>
              <ArrowRight className="size-3.5" />
            </Button>
          </Link>
        </div>
      )}

      {/* Tabs Layout */}
      <Tabs defaultValue="overview" className="space-y-6">
        <TabsList className="bg-muted/60 p-1">
          <TabsTrigger value="overview" className="gap-1.5">
            <Building className="size-4" />
            <span>Visão Geral & Clientes</span>
          </TabsTrigger>
          <TabsTrigger value="branding" className="gap-1.5">
            <Palette className="size-4" />
            <span>Identidade Visual</span>
          </TabsTrigger>
          <TabsTrigger value="infra" className="gap-1.5">
            <ShieldCheck className="size-4" />
            <span>Infraestrutura</span>
          </TabsTrigger>
          <TabsTrigger value="stacks" className="gap-1.5">
            <Layers className="size-4" />
            <span>Stacks & Licenças</span>
          </TabsTrigger>
        </TabsList>

        {/* Tab 1: Overview */}
        <TabsContent value="overview" className="space-y-6">
          <div className="grid gap-4 md:grid-cols-2">
            <Card className="border-border bg-card">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  {t("companiesTitle")}
                </CardTitle>
                <Building className="h-4 w-4 text-primary" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-foreground">{companies.length}</div>
                <p className="text-xs text-muted-foreground">{t("companiesDesc")}</p>
              </CardContent>
            </Card>

            <Card className="border-border bg-card">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  {t("partnerLicenseTitle")}
                </CardTitle>
                <ShieldCheck className="h-4 w-4 text-emerald-500" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold capitalize text-emerald-500">
                  {partner.reseller.status}
                </div>
                <p className="text-xs text-muted-foreground">{t("partnerLicenseDesc")}</p>
              </CardContent>
            </Card>
          </div>

          <Card className="border-border bg-card">
            <CardHeader>
              <CardTitle className="text-lg">{t("clientsTitle")}</CardTitle>
              <CardDescription>{t("clientsDesc")}</CardDescription>
            </CardHeader>
            <CardContent>
              {companies.length === 0 ? (
                <div className="py-8 text-center text-sm text-muted-foreground">
                  {t("clientsEmpty")}
                </div>
              ) : (
                <div className="divide-y divide-border">
                  {companies.map((c) => (
                    <div key={c.id} className="flex items-center justify-between py-3.5">
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-foreground">{c.name}</span>
                          <Badge variant="secondary" className="text-xs capitalize">
                            {c.segment}
                          </Badge>
                        </div>
                        <p className="text-xs text-muted-foreground">
                          {t("createdAt", {
                            date: new Date(c.createdAt).toLocaleDateString(),
                          })}
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <Badge
                          className={
                            c.subscriptionStatus === "active"
                              ? "bg-emerald-500/10 text-emerald-500 border-emerald-500/20"
                              : "bg-muted text-muted-foreground"
                          }
                        >
                          {c.subscriptionStatus ?? t("subscriptionFallback")}
                        </Badge>
                        <Button
                          size="sm"
                          onClick={() => handleEnterTenant(c.id, c.name)}
                          disabled={enteringId === c.id}
                          className="h-8 gap-1.5 bg-amber-500 hover:bg-amber-600 text-white font-medium text-xs px-3 shadow-xs cursor-pointer"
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

        {/* Tab 4: Stacks & Licenses */}
        <TabsContent value="stacks" className="space-y-6">
          <StackPanel canEdit={isSuperAdmin} />
          <LicensePanel canView={isSuperAdmin} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
