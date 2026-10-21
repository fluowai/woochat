"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import {
  ShieldAlert,
  Building2,
  CreditCard,
  Radio,
  Clock,
  Layers,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { LicensesStacksPanel } from "@/components/platform/licenses-stacks-panel";
import { ResellersPanel } from "@/components/platform/resellers-panel";

interface PlatformMetric {
  totalAccounts: number;
  activeSubscriptions: number;
  totalChannels: number;
}

interface PlanItem {
  id: string;
  code: string;
  name: string;
  description?: string;
  maxUsers: number;
  maxChannels: number;
  maxContacts: number;
  maxAutomations: number;
}

export default function PlatformAdminPage() {
  const t = useTranslations("Platform.page");
  const { user } = useAuth();
  const supabase = createClient();

  const [loading, setLoading] = useState(true);
  const [isMegaAdmin, setIsMegaAdmin] = useState(false);
  const [metrics, setMetrics] = useState<PlatformMetric>({
    totalAccounts: 0,
    activeSubscriptions: 0,
    totalChannels: 0,
  });
  const [plans, setPlans] = useState<PlanItem[]>([]);

  useEffect(() => {
    async function loadPlatformData() {
      if (!user) return;
      setLoading(true);

      const { data: member } = await supabase
        .from("platform_members")
        .select("role")
        .eq("user_id", user.id)
        .maybeSingle();

      if (member && member.role === "mega_admin") {
        setIsMegaAdmin(true);

        const { count: accountsCount } = await supabase
          .from("accounts")
          .select("*", { count: "exact", head: true });

        const { count: subsCount } = await supabase
          .from("subscriptions")
          .select("*", { count: "exact", head: true })
          .eq("status", "active");

        const { count: channelsCount } = await supabase
          .from("whatsapp_channels")
          .select("*", { count: "exact", head: true });

        setMetrics({
          totalAccounts: accountsCount ?? 0,
          activeSubscriptions: subsCount ?? 0,
          totalChannels: channelsCount ?? 0,
        });

        const { data: plansData } = await supabase
          .from("plans")
          .select("*, plan_limits(*)");

        if (plansData) {
          type RawPlanResponse = {
            id: string;
            code: string;
            name: string;
            description?: string;
            plan_limits?: Array<{
              max_users?: number;
              max_channels?: number;
              max_contacts?: number;
              max_automations?: number;
            }>;
          };
          setPlans(
            (plansData as unknown as RawPlanResponse[]).map((p) => ({
              id: p.id,
              code: p.code,
              name: p.name,
              description: p.description,
              maxUsers: p.plan_limits?.[0]?.max_users ?? 5,
              maxChannels: p.plan_limits?.[0]?.max_channels ?? 1,
              maxContacts: p.plan_limits?.[0]?.max_contacts ?? 1000,
              maxAutomations: p.plan_limits?.[0]?.max_automations ?? 10,
            })),
          );
        }
      } else {
        setIsMegaAdmin(false);
      }

      setLoading(false);
    }

    loadPlatformData();
  }, [user, supabase]);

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
        <h1 className="text-2xl font-bold text-foreground">{t("restrictedTitle")}</h1>
        <p className="mt-2 text-muted-foreground">{t("restrictedDesc")}</p>
      </div>
    );
  }

  return (
    <div className="space-y-8 p-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">{t("title")}</h1>
        <p className="text-muted-foreground">{t("subtitle")}</p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Card className="border-border bg-card">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              {t("accountsTitle")}
            </CardTitle>
            <Building2 className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-foreground">{metrics.totalAccounts}</div>
            <p className="text-xs text-muted-foreground">{t("accountsDesc")}</p>
          </CardContent>
        </Card>

        <Card className="border-border bg-card">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              {t("subsTitle")}
            </CardTitle>
            <CreditCard className="h-4 w-4 text-emerald-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-foreground">
              {metrics.activeSubscriptions}
            </div>
            <p className="text-xs text-muted-foreground">{t("subsDesc")}</p>
          </CardContent>
        </Card>

        <Card className="border-border bg-card">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              {t("channelsTitle")}
            </CardTitle>
            <Radio className="h-4 w-4 text-blue-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-foreground">{metrics.totalChannels}</div>
            <p className="text-xs text-muted-foreground">{t("channelsDesc")}</p>
          </CardContent>
        </Card>
      </div>

      <Card className="border-border bg-card">
        <CardHeader>
          <div className="flex items-center gap-2">
            <Layers className="h-5 w-5 text-primary" />
            <CardTitle className="text-lg">{t("plansTitle")}</CardTitle>
          </div>
          <CardDescription>{t("plansDesc")}</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 md:grid-cols-3">
            {plans.map((p) => (
              <div
                key={p.id}
                className="rounded-lg border border-border bg-background/50 p-4 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <h3 className="font-semibold text-foreground">{p.name}</h3>
                  <span className="text-xs font-mono uppercase bg-muted px-2 py-0.5 rounded text-muted-foreground">
                    {p.code}
                  </span>
                </div>
                {p.description && (
                  <p className="text-xs text-muted-foreground">{p.description}</p>
                )}
                <div className="space-y-1.5 text-xs text-foreground/80 border-t border-border/50 pt-2">
                  <div className="flex justify-between">
                    <span>{t("limitUsers")}:</span>
                    <span className="font-semibold">{p.maxUsers}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>{t("limitChannels")}:</span>
                    <span className="font-semibold">{p.maxChannels}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>{t("limitContacts")}:</span>
                    <span className="font-semibold">{p.maxContacts}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>{t("limitAutomations")}:</span>
                    <span className="font-semibold">{p.maxAutomations}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <ResellersPanel canManage={isMegaAdmin} />

      <LicensesStacksPanel canIssue={isMegaAdmin} />
    </div>
  );
}
