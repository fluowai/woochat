"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { createClient } from "@/lib/supabase/client";
import { ShieldAlert, Clock, ArrowLeft, Layers, Users, Smartphone, BookUser, Zap, CheckCircle2 } from "lucide-react";
import Link from "next/link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { PlanManagementPanel } from "@/components/plans/plan-management-panel";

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

export default function PlatformPlansPage() {
  const { isMegaAdmin, loading: authLoading } = useAuth();
  const supabase = createClient();
  const [loading, setLoading] = useState(true);
  const [plans, setPlans] = useState<PlanItem[]>([]);

  useEffect(() => {
    async function loadPlans() {
      setLoading(true);
      const { data: plansData } = await supabase
        .from("plans")
        .select("*, plan_limits(*)")
        .is("reseller_id", null);

      if (plansData && plansData.length > 0) {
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
          }))
        );
      } else {
        // Fallback default plans
        setPlans([
          {
            id: "starter",
            code: "STARTER",
            name: "Woodesk Starter",
            description: "Plano de entrada para corretores autônomos e pequenas equipes.",
            maxUsers: 5,
            maxChannels: 1,
            maxContacts: 1000,
            maxAutomations: 10,
          },
          {
            id: "pro",
            code: "PRO",
            name: "Woodesk Pro",
            description: "Plano profissional com múltiplos canais, discador de voz e automações.",
            maxUsers: 15,
            maxChannels: 5,
            maxContacts: 10000,
            maxAutomations: 50,
          },
          {
            id: "enterprise",
            code: "ENTERPRISE",
            name: "Woodesk Enterprise",
            description: "Operação corporativa e imobiliárias de grande porte com limites personalizados.",
            maxUsers: 100,
            maxChannels: 20,
            maxContacts: 100000,
            maxAutomations: 500,
          },
        ]);
      }
      setLoading(false);
    }

    loadPlans();
  }, [supabase]);

  if (authLoading || loading) {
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
            <span className="text-foreground font-medium">Planos & Cotas</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Planos Oficiais & Cotas do Sistema
          </h1>
          <p className="text-sm text-muted-foreground">
            Definições de limites e recursos aplicados diretamente pelo servidor em cada tenant.
          </p>
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        {plans.map((p) => {
          const isFeatured = p.code === "PRO";
          return (
            <Card
              key={p.id}
              className={`border-border bg-card relative flex flex-col justify-between transition-all ${
                isFeatured ? "ring-2 ring-primary shadow-md" : ""
              }`}
            >
              {isFeatured && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                  <Badge className="bg-primary text-primary-foreground text-xs uppercase px-3 py-0.5 font-bold shadow-sm">
                    Mais Popular
                  </Badge>
                </div>
              )}
              <CardHeader className="pb-4">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-lg font-bold text-foreground">{p.name}</CardTitle>
                  <span className="text-xs font-mono font-bold uppercase bg-muted px-2 py-0.5 rounded text-muted-foreground">
                    {p.code}
                  </span>
                </div>
                {p.description && (
                  <CardDescription className="text-xs mt-1.5 leading-relaxed">
                    {p.description}
                  </CardDescription>
                )}
              </CardHeader>
              <CardContent className="space-y-4 pt-0">
                <div className="space-y-2.5 rounded-lg border border-border/60 bg-muted/30 p-3 text-xs">
                  <div className="flex items-center justify-between text-foreground">
                    <span className="flex items-center gap-1.5 text-muted-foreground">
                      <Users className="h-3.5 w-3.5 text-primary" />
                      Limite de Usuários:
                    </span>
                    <span className="font-bold">{p.maxUsers} assentos</span>
                  </div>
                  <div className="flex items-center justify-between text-foreground">
                    <span className="flex items-center gap-1.5 text-muted-foreground">
                      <Smartphone className="h-3.5 w-3.5 text-emerald-500" />
                      Canais WhatsApp:
                    </span>
                    <span className="font-bold">{p.maxChannels} número(s)</span>
                  </div>
                  <div className="flex items-center justify-between text-foreground">
                    <span className="flex items-center gap-1.5 text-muted-foreground">
                      <BookUser className="h-3.5 w-3.5 text-blue-500" />
                      Contatos na Base:
                    </span>
                    <span className="font-bold">{p.maxContacts.toLocaleString()}</span>
                  </div>
                  <div className="flex items-center justify-between text-foreground">
                    <span className="flex items-center gap-1.5 text-muted-foreground">
                      <Zap className="h-3.5 w-3.5 text-amber-500" />
                      Automações Ativas:
                    </span>
                    <span className="font-bold">{p.maxAutomations} fluxos</span>
                  </div>
                </div>

                <div className="space-y-1.5 pt-2 border-t border-border/50 text-xs text-muted-foreground">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                    <span>WhatsApp QR Code (Baileys)</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                    <span>Meta Cloud API Oficial</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                    <span>Voz & Softphone WebRTC (indisponível)</span>
                  </div>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
      <PlanManagementPanel />
    </div>
  );
}
