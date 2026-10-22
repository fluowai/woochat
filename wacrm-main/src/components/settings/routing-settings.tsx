"use client";

import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import {
  Users,
  Clock,
  CheckCircle2,
  AlertTriangle,
  AlertOctagon,
  Save,
  RotateCcw,
  Sparkles,
  ShieldCheck,
} from "lucide-react";

import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { SettingsPanelHead } from "./settings-panel-head";
import {
  DEFAULT_ROUTING_SETTINGS,
} from "@/lib/routing/round-robin";
import type { AccountRoutingSettings } from "@/types";

export function RoutingSettings() {
  const { canEditSettings, profileLoading } = useAuth();
  const [settings, setSettings] = useState<AccountRoutingSettings>(DEFAULT_ROUTING_SETTINGS);
  const [initialSettings, setInitialSettings] = useState<AccountRoutingSettings>(DEFAULT_ROUTING_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    let cancelled = false;
    async function loadSettings() {
      try {
        const res = await fetch("/api/account/routing");
        if (!res.ok) throw new Error("Failed to load settings");
        const json = await res.json();
        if (!cancelled && json.routing_settings) {
          setSettings(json.routing_settings);
          setInitialSettings(json.routing_settings);
        }
      } catch (err) {
        console.error("Error loading routing settings:", err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    loadSettings();
    return () => {
      cancelled = true;
    };
  }, []);

  const isDirty =
    settings.round_robin_enabled !== initialSettings.round_robin_enabled ||
    settings.round_robin_only_online !== initialSettings.round_robin_only_online ||
    settings.sla_first_response_minutes !== initialSettings.sla_first_response_minutes ||
    settings.sla_warning_pct !== initialSettings.sla_warning_pct;

  async function handleSave() {
    startTransition(async () => {
      try {
        const res = await fetch("/api/account/routing", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(settings),
        });

        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.error || "Erro ao salvar configurações");
        }

        const data = await res.json();
        setSettings(data.routing_settings);
        setInitialSettings(data.routing_settings);
        toast.success("Regras de distribuição e SLA salvas com sucesso!");
      } catch (err: unknown) {
        toast.error((err as Error).message || "Erro ao salvar configurações");
      }
    });
  }

  function handleReset() {
    setSettings(initialSettings);
  }

  // Previews
  const warningMinutes = Math.round(
    (settings.sla_first_response_minutes * settings.sla_warning_pct) / 100
  );

  return (
    <section className="max-w-3xl space-y-6 animate-in fade-in-50 duration-200">
      <SettingsPanelHead
        title="Distribuição de Leads & SLA de Atendimento"
        description="Configure o roteamento automático de oportunidades entre atendentes e metas visuais de primeiro tempo de resposta no Inbox."
      />

      {/* Card 1: Distribuição Round-Robin */}
      <Card className="border-border bg-card">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-foreground text-base">
            <Users className="size-5 text-primary" />
            Distribuição Automática de Leads (Round-Robin)
          </CardTitle>
          <CardDescription className="text-muted-foreground text-sm">
            Distribui de forma cíclica e equilibrada novos contatos da API pública e novas conversas do WhatsApp entre os operadores.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Toggle 1: Round Robin Habilitado */}
          <div className="flex items-start justify-between gap-4 rounded-lg border border-border/60 bg-muted/30 p-4">
            <div className="space-y-1">
              <Label className="font-medium text-foreground cursor-pointer" htmlFor="rr-enabled">
                Ativar Roteamento Automático
              </Label>
              <p className="text-xs text-muted-foreground">
                Quando um novo lead ou conversa entrar sem atendente atribuído, o sistema seleciona o próximo operador da fila de forma justa.
              </p>
            </div>
            <Switch
              id="rr-enabled"
              checked={settings.round_robin_enabled}
              onCheckedChange={(checked) =>
                setSettings((s) => ({ ...s, round_robin_enabled: checked }))
              }
              disabled={!canEditSettings || profileLoading || loading}
            />
          </div>

          {/* Toggle 2: Apenas Atendentes Online */}
          <div className="flex items-start justify-between gap-4 rounded-lg border border-border/60 bg-muted/30 p-4">
            <div className="space-y-1">
              <Label className="font-medium text-foreground cursor-pointer" htmlFor="rr-online">
                Apenas Atendentes Online
              </Label>
              <p className="text-xs text-muted-foreground">
                Encaminha leads prioritariamente para membros que estiveram ativos nos últimos 5 minutos. Se todos estiverem ausentes, o sistema faz fallback seguro para a equipe inteira para não deixar nenhum cliente sem resposta.
              </p>
            </div>
            <Switch
              id="rr-online"
              checked={settings.round_robin_only_online}
              onCheckedChange={(checked) =>
                setSettings((s) => ({ ...s, round_robin_only_online: checked }))
              }
              disabled={!canEditSettings || profileLoading || loading || !settings.round_robin_enabled}
            />
          </div>
        </CardContent>
      </Card>

      {/* Card 2: Metas de SLA no Inbox */}
      <Card className="border-border bg-card">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-foreground text-base">
            <Clock className="size-5 text-primary" />
            SLA de Primeiro Atendimento (First-Response)
          </CardTitle>
          <CardDescription className="text-muted-foreground text-sm">
            Monitore o tempo de espera dos clientes que aguardam retorno da sua equipe e exiba alertas visuais dinâmicos na lista de conversas.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid gap-6 sm:grid-cols-2">
            {/* Meta de SLA em Minutos */}
            <div className="space-y-2">
              <Label htmlFor="sla-minutes" className="text-sm font-medium text-foreground">
                Tempo Limite de SLA (minutos)
              </Label>
              <div className="relative">
                <Input
                  id="sla-minutes"
                  type="number"
                  min={1}
                  max={1440}
                  value={settings.sla_first_response_minutes}
                  onChange={(e) => {
                    const val = parseInt(e.target.value, 10);
                    setSettings((s) => ({
                      ...s,
                      sla_first_response_minutes: isNaN(val) ? 15 : Math.max(1, Math.min(1440, val)),
                    }));
                  }}
                  disabled={!canEditSettings || profileLoading || loading}
                  className="bg-muted text-foreground pr-12 font-mono"
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                  min
                </span>
              </div>
              <p className="text-[11px] text-muted-foreground">
                Padrão recomendado: 15 minutos. Após este prazo, o atendimento é sinalizado como estourado.
              </p>
            </div>

            {/* Limiar de Alerta (%) */}
            <div className="space-y-2">
              <Label htmlFor="sla-warning" className="text-sm font-medium text-foreground">
                Alerta de Proximidade (%)
              </Label>
              <div className="relative">
                <Input
                  id="sla-warning"
                  type="number"
                  min={10}
                  max={95}
                  value={settings.sla_warning_pct}
                  onChange={(e) => {
                    const val = parseInt(e.target.value, 10);
                    setSettings((s) => ({
                      ...s,
                      sla_warning_pct: isNaN(val) ? 70 : Math.max(10, Math.min(95, val)),
                    }));
                  }}
                  disabled={!canEditSettings || profileLoading || loading}
                  className="bg-muted text-foreground pr-8 font-mono"
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                  %
                </span>
              </div>
              <p className="text-[11px] text-muted-foreground">
                Alerta amarelo a partir de {warningMinutes} minutos ({settings.sla_warning_pct}% do tempo total).
              </p>
            </div>
          </div>

          {/* Prévia dos Badges no Inbox */}
          <div className="rounded-lg border border-border/60 bg-muted/20 p-4 space-y-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <Sparkles className="size-3.5 text-primary" />
              Demonstração Visual dos Selos de SLA no Inbox
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="flex items-center gap-2 rounded-md border border-border bg-card p-3 shadow-xs">
                <CheckCircle2 className="size-4 text-emerald-500 shrink-0" />
                <div className="min-w-0">
                  <span className="inline-flex items-center gap-1 rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground border border-border">
                    ⏱️ 4m
                  </span>
                  <p className="text-[11px] text-muted-foreground mt-1">Dentro do prazo</p>
                </div>
              </div>

              <div className="flex items-center gap-2 rounded-md border border-amber-500/30 bg-amber-500/5 p-3 shadow-xs">
                <AlertTriangle className="size-4 text-amber-500 shrink-0" />
                <div className="min-w-0">
                  <span className="inline-flex items-center gap-1 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-600 dark:text-amber-400 border border-amber-500/30">
                    ⏳ {warningMinutes}m
                  </span>
                  <p className="text-[11px] text-muted-foreground mt-1">Atenção (imediato)</p>
                </div>
              </div>

              <div className="flex items-center gap-2 rounded-md border-destructive/30 bg-destructive/5 p-3 shadow-xs">
                <AlertOctagon className="size-4 text-destructive shrink-0" />
                <div className="min-w-0">
                  <span className="inline-flex items-center gap-1 rounded bg-destructive/15 px-1.5 py-0.5 text-[10px] font-bold text-destructive border border-destructive/30 animate-pulse">
                    ⚠️ {settings.sla_first_response_minutes + 5}m SLA
                  </span>
                  <p className="text-[11px] text-muted-foreground mt-1">SLA Estourado</p>
                </div>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Ações */}
      <div className="flex items-center justify-end gap-3 pt-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={handleReset}
          disabled={!isDirty || isPending}
          className="gap-1.5"
        >
          <RotateCcw className="size-3.5" />
          Descartar
        </Button>

        <Button
          type="button"
          size="sm"
          onClick={handleSave}
          disabled={!isDirty || isPending || !canEditSettings}
          className="gap-1.5 bg-primary text-primary-foreground hover:bg-primary/90"
        >
          <Save className="size-3.5" />
          {isPending ? "Salvando..." : "Salvar Alterações"}
        </Button>
      </div>
    </section>
  );
}
