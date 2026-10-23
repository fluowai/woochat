"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import Link from "next/link";
import {
  ShieldAlert,
  Building2,
  CreditCard,
  Radio,
  Clock,
  Layers,
  KeyRound,
  Users,
  Activity,
  Server,
  Network,
  ArrowRight,
  CheckCircle2,
  ShieldCheck,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

interface PlatformMetric {
  totalAccounts: number;
  activeSubscriptions: number;
  totalChannels: number;
}

export default function PlatformAdminPage() {
  const { user, isMegaAdmin: authIsMegaAdmin, loading: authLoading } = useAuth();
  const supabase = createClient();

  const [loading, setLoading] = useState(true);
  const [isMegaAdmin, setIsMegaAdmin] = useState(false);
  const [metrics, setMetrics] = useState<PlatformMetric>({
    totalAccounts: 0,
    activeSubscriptions: 0,
    totalChannels: 0,
  });
  const [resellersCount, setResellersCount] = useState(0);

  useEffect(() => {
    async function loadPlatformData() {
      if (!user) return;
      setLoading(true);

      const { data: member } = await supabase
        .from("platform_members")
        .select("role")
        .eq("user_id", user.id)
        .maybeSingle();

      const userIsMega = (member && member.role === "mega_admin") || authIsMegaAdmin;

      if (userIsMega) {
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

        const { count: resCount } = await supabase
          .from("resellers")
          .select("*", { count: "exact", head: true });

        setMetrics({
          totalAccounts: accountsCount ?? 0,
          activeSubscriptions: subsCount ?? 0,
          totalChannels: channelsCount ?? 0,
        });

        setResellersCount(resCount ?? 0);
      } else {
        setIsMegaAdmin(false);
      }

      setLoading(false);
    }

    loadPlatformData();
  }, [user, supabase, authIsMegaAdmin]);

  if (loading || authLoading) {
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
    <div className="space-y-8">
      {/* Top Header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary">
              <ShieldCheck className="h-3.5 w-3.5" />
              Governança Global
            </span>
            <span className="text-xs text-muted-foreground">Cluster Swarm: woo-core-01</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground mt-1">
            Mega Admin — Plataforma Wootech
          </h1>
          <p className="text-sm text-muted-foreground">
            Visão unificada da infraestrutura SaaS, nós de processamento, revendas parceiras e tenancy.
          </p>
        </div>
      </div>

      {/* Sub-Navigation Quick Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto border-b border-border pb-3 text-sm">
        <Link
          href="/platform"
          className="rounded-lg bg-primary text-primary-foreground px-3.5 py-1.5 font-medium shadow-sm transition-all text-xs flex items-center gap-1.5"
        >
          <Activity className="h-3.5 w-3.5" />
          <span>Visão Geral</span>
        </Link>
        <Link
          href="/platform/resellers"
          className="rounded-lg bg-muted/60 hover:bg-muted text-muted-foreground hover:text-foreground px-3.5 py-1.5 font-medium transition-all text-xs flex items-center gap-1.5"
        >
          <Building2 className="h-3.5 w-3.5" />
          <span>Revendas Parceiras</span>
        </Link>
        <Link
          href="/platform/licenses"
          className="rounded-lg bg-muted/60 hover:bg-muted text-muted-foreground hover:text-foreground px-3.5 py-1.5 font-medium transition-all text-xs flex items-center gap-1.5"
        >
          <KeyRound className="h-3.5 w-3.5" />
          <span>Licenças & Clusters</span>
        </Link>
        <Link
          href="/platform/plans"
          className="rounded-lg bg-muted/60 hover:bg-muted text-muted-foreground hover:text-foreground px-3.5 py-1.5 font-medium transition-all text-xs flex items-center gap-1.5"
        >
          <Layers className="h-3.5 w-3.5" />
          <span>Planos & Cotas</span>
        </Link>
        <Link
          href="/platform/tenants"
          className="rounded-lg bg-muted/60 hover:bg-muted text-muted-foreground hover:text-foreground px-3.5 py-1.5 font-medium transition-all text-xs flex items-center gap-1.5"
        >
          <Users className="h-3.5 w-3.5" />
          <span>Empresas (Tenants)</span>
        </Link>
        <Link
          href="/platform/audit"
          className="rounded-lg bg-muted/60 hover:bg-muted text-muted-foreground hover:text-foreground px-3.5 py-1.5 font-medium transition-all text-xs flex items-center gap-1.5"
        >
          <Activity className="h-3.5 w-3.5" />
          <span>Auditoria</span>
        </Link>
      </div>

      {/* Global Metrics Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="border-border bg-card">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Total de Contas (Tenants)
            </CardTitle>
            <Users className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-foreground">{metrics.totalAccounts}</div>
            <p className="text-xs text-muted-foreground mt-1">Empresas registradas no cluster</p>
          </CardContent>
        </Card>

        <Card className="border-border bg-card">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Revendas White Label
            </CardTitle>
            <Building2 className="h-4 w-4 text-emerald-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-foreground">{resellersCount}</div>
            <p className="text-xs text-muted-foreground mt-1">Parceiros com portal ativo</p>
          </CardContent>
        </Card>

        <Card className="border-border bg-card">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Assinaturas Ativas
            </CardTitle>
            <CreditCard className="h-4 w-4 text-blue-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-foreground">{metrics.activeSubscriptions}</div>
            <p className="text-xs text-muted-foreground mt-1">Planos adimplentes</p>
          </CardContent>
        </Card>

        <Card className="border-border bg-card">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Canais WhatsApp Conectados
            </CardTitle>
            <Radio className="h-4 w-4 text-amber-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-foreground">{metrics.totalChannels}</div>
            <p className="text-xs text-muted-foreground mt-1">Instâncias WooHub & Meta Cloud</p>
          </CardContent>
        </Card>
      </div>

      {/* Cluster Swarm & Network Health Card */}
      <Card className="border-border bg-card">
        <CardHeader className="pb-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <Server className="h-5 w-5 text-primary" />
              <div>
                <CardTitle className="text-base font-semibold">Infraestrutura Docker Swarm & Rede Overlay</CardTitle>
                <CardDescription className="text-xs">
                  Topologia de microsserviços rodando no cluster de produção core.wootech.com.br
                </CardDescription>
              </div>
            </div>
            <Badge className="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30 gap-1.5 self-start sm:self-center">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
              Cluster Operacional
            </Badge>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 pt-2">
            <div className="rounded-lg border border-border/60 bg-muted/30 p-3 space-y-1">
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Network className="h-3.5 w-3.5 text-primary" />
                <span>Rede Overlay</span>
              </div>
              <p className="text-sm font-bold text-foreground">woo-network</p>
              <p className="text-[11px] font-mono text-muted-foreground truncate">ID: 90dc9qtro0euu4ype94xoawb7</p>
            </div>

            <div className="rounded-lg border border-border/60 bg-muted/30 p-3 space-y-1">
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Server className="h-3.5 w-3.5 text-blue-500" />
                <span>Nó Gerenciador</span>
              </div>
              <p className="text-sm font-bold text-foreground">woo-core-01</p>
              <p className="text-[11px] text-muted-foreground">Portainer Swarm Manager</p>
            </div>

            <div className="rounded-lg border border-border/60 bg-muted/30 p-3 space-y-1">
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Radio className="h-3.5 w-3.5 text-emerald-500" />
                <span>WhatsApp Engine</span>
              </div>
              <p className="text-sm font-bold text-foreground">WooHub API :3001</p>
              <p className="text-[11px] text-muted-foreground">Conexão WhatsApp QR Code</p>
            </div>

            <div className="rounded-lg border border-border/60 bg-muted/30 p-3 space-y-1">
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Activity className="h-3.5 w-3.5 text-amber-500" />
                <span>Motor VoIP / Voz</span>
              </div>
              <p className="text-sm font-bold text-foreground">WooCalls :8080</p>
              <p className="text-[11px] text-muted-foreground">WebRTC Calling Daemon</p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Modules Quick Navigation Hub */}
      <div className="grid gap-6 md:grid-cols-2">
        {/* Module 1: Revendas Parceiras */}
        <Card className="border-border bg-card flex flex-col justify-between">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Building2 className="h-5 w-5 text-primary" />
                <CardTitle className="text-lg">Revendas Parceiras (White Label)</CardTitle>
              </div>
              <Badge variant="outline" className="text-xs font-semibold">
                {resellersCount} Parceiro(s)
              </Badge>
            </div>
            <CardDescription className="text-xs mt-1">
              Cadastre novas organizações parceiras para revender a plataforma com domínio e marca próprios.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-lg border border-border/50 bg-muted/20 p-3 text-xs text-muted-foreground space-y-1.5">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                <span>Isolamento total de base por tenancy com `reseller_id`</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                <span>Provisionamento automático de contas clientes e administradores</span>
              </div>
            </div>
            <Link href="/platform/resellers" className="w-full block">
              <Button variant="default" className="w-full gap-2 text-xs">
                <span>Abrir Gestão de Revendas</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </CardContent>
        </Card>

        {/* Module 2: Licenças & Stacks */}
        <Card className="border-border bg-card flex flex-col justify-between">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <KeyRound className="h-5 w-5 text-primary" />
                <CardTitle className="text-lg">Licenças Criptográficas & Stacks</CardTitle>
              </div>
              <Badge variant="outline" className="text-xs font-semibold">
                Ed25519 & Swarm
              </Badge>
            </div>
            <CardDescription className="text-xs mt-1">
              Gere chaves de ativação offline, gerencie nós do cluster e provisione ambientes dedicados.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-lg border border-border/50 bg-muted/20 p-3 text-xs text-muted-foreground space-y-1.5">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                <span>Assinatura de licenças de 30/90/365 dias ou Vitalícia</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                <span>Heartbeat automático e revogação remota de nós</span>
              </div>
            </div>
            <Link href="/platform/licenses" className="w-full block">
              <Button variant="default" className="w-full gap-2 text-xs">
                <span>Abrir Licenças & Clusters</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </CardContent>
        </Card>

        {/* Module 3: Planos & Cotas */}
        <Card className="border-border bg-card flex flex-col justify-between">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Layers className="h-5 w-5 text-primary" />
                <CardTitle className="text-lg">Planos Oficiais & Cotas</CardTitle>
              </div>
              <Badge variant="outline" className="text-xs font-semibold">
                Starter / Pro / Enterprise
              </Badge>
            </div>
            <CardDescription className="text-xs mt-1">
              Configuração central de cotas de usuários, números de WhatsApp, contatos e limites de IA.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-lg border border-border/50 bg-muted/20 p-3 text-xs text-muted-foreground space-y-1.5">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                <span>Controle rigoroso no middleware de rotas e envio de mensagens</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                <span>Políticas de upgrade e expansão de capacidade por tenant</span>
              </div>
            </div>
            <Link href="/platform/plans" className="w-full block">
              <Button variant="default" className="w-full gap-2 text-xs">
                <span>Ver Planos & Cotas</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </CardContent>
        </Card>

        {/* Module 4: Tenants & Governança */}
        <Card className="border-border bg-card flex flex-col justify-between">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Users className="h-5 w-5 text-primary" />
                <CardTitle className="text-lg">Empresas Cadastradas (Tenants)</CardTitle>
              </div>
              <Badge variant="outline" className="text-xs font-semibold">
                {metrics.totalAccounts} Ativos
              </Badge>
            </div>
            <CardDescription className="text-xs mt-1">
              Consulta de todas as organizações corporativas ativas, segmentos de funil e administradores.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-lg border border-border/50 bg-muted/20 p-3 text-xs text-muted-foreground space-y-1.5">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                <span>Filtro por parceiro revendedor ou empresas diretas</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                <span>Auditoria imutável de eventos e ações de governança</span>
              </div>
            </div>
            <Link href="/platform/tenants" className="w-full block">
              <Button variant="default" className="w-full gap-2 text-xs">
                <span>Ver Lista de Tenants</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
