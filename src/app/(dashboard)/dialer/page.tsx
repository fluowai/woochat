"use client";

import { useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { canManageDialer } from "@/lib/auth/roles";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Download,
  FileSpreadsheet,
  Filter,
  Pause,
  Phone,
  PhoneCall,
  Play,
  Plus,
  Radio,
  Search,
  ShieldAlert,
  Trash2,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import type { DialerCampaign } from "@/types";

export default function DialerPage() {
  const { accountRole } = useAuth();
  const [campaigns, setCampaigns] = useState<DialerCampaign[]>([
    {
      id: "camp-1",
      account_id: "acc-1",
      name: "Televendas - Black November Propostas",
      status: "running",
      dialer_mode: "progressive",
      script_content: "Olá [Nome do Cliente], meu nome é [Operador] da Wootech. Estamos com condições exclusivas...",
      max_attempts: 3,
      retry_interval_minutes: 60,
      total_leads: 500,
      completed_leads: 340,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
    {
      id: "camp-2",
      account_id: "acc-1",
      name: "Recuperação de Inadimplência",
      status: "paused",
      dialer_mode: "click_to_call",
      script_content: "Bom dia [Nome]. Identificamos uma pendência na fatura vencida em...",
      max_attempts: 2,
      retry_interval_minutes: 120,
      total_leads: 200,
      completed_leads: 85,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
  ]);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [campaignName, setCampaignName] = useState("");
  const [dialerMode, setDialerMode] = useState<"manual" | "click_to_call" | "progressive">("progressive");
  const [script, setScript] = useState("");

  const canManage = accountRole ? canManageDialer(accountRole) : true;

  const toggleStatus = (id: string) => {
    setCampaigns((prev) =>
      prev.map((c) => {
        if (c.id === id) {
          const next = c.status === "running" ? "paused" : "running";
          toast.info(`Campanha ${next === "running" ? "iniciada" : "pausada"}.`);
          return { ...c, status: next };
        }
        return c;
      })
    );
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!campaignName.trim()) {
      toast.error("Informe o nome da campanha.");
      return;
    }

    const newCamp: DialerCampaign = {
      id: `camp-${Date.now()}`,
      account_id: "acc-1",
      name: campaignName.trim(),
      status: "draft",
      dialer_mode: dialerMode,
      script_content: script.trim(),
      max_attempts: 3,
      retry_interval_minutes: 60,
      total_leads: 0,
      completed_leads: 0,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    setCampaigns((prev) => [newCamp, ...prev]);
    setIsModalOpen(false);
    setCampaignName("");
    setScript("");
    toast.success("Campanha criada com sucesso! Agora importe a lista de leads.");
  };

  return (
    <div className="flex-1 space-y-6 p-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Discadora & Campanhas
          </h1>
          <p className="text-sm text-muted-foreground">
            Gerenciamento de listas, campanhas ativas, discagem progressiva e proteção de opt-out.
          </p>
        </div>

        {canManage && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsModalOpen(true)}
              className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground shadow hover:bg-primary/90 transition"
            >
              <Plus className="h-4 w-4" />
              Nova Campanha
            </button>
          </div>
        )}
      </div>

      {/* Compliance / Opt-Out Banner */}
      <div className="flex items-start gap-3 rounded-xl border border-border bg-card p-4 shadow-sm text-xs text-muted-foreground">
        <ShieldAlert className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
        <div>
          <span className="font-semibold text-foreground">Proteção Nativa de Opt-out (Não Perturbe):</span>
          <p className="mt-0.5">
            O motor da discadora bloqueia automaticamente contatos marcados com desfecho de recusa ou cadastrados na lista nacional de bloqueio de chamadas.
          </p>
        </div>
      </div>

      {/* Campaigns Grid */}
      <div className="grid gap-6 md:grid-cols-2">
        {campaigns.map((camp) => {
          const progressPercent = camp.total_leads > 0
            ? Math.round((camp.completed_leads / camp.total_leads) * 100)
            : 0;

          return (
            <div
              key={camp.id}
              className="rounded-xl border border-border bg-card p-5 shadow-sm space-y-4 hover:shadow-md transition"
            >
              <div className="flex items-start justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-foreground text-base">{camp.name}</h3>
                    {camp.status === "running" && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                        <Radio className="h-3 w-3 animate-pulse" /> Ativa
                      </span>
                    )}
                    {camp.status === "paused" && (
                      <span className="rounded-full bg-amber-500/10 px-2 py-0.5 text-[10px] font-bold text-amber-600 dark:text-amber-400">
                        Pausada
                      </span>
                    )}
                    {camp.status === "draft" && (
                      <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-bold text-muted-foreground">
                        Rascunho
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground mt-1 capitalize">
                    Modo: {camp.dialer_mode.replace("_", " ")} • Máx {camp.max_attempts} tentativas
                  </p>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => toggleStatus(camp.id)}
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-border text-foreground hover:bg-muted transition"
                    title={camp.status === "running" ? "Pausar" : "Iniciar"}
                  >
                    {camp.status === "running" ? (
                      <Pause className="h-4 w-4 text-amber-500" />
                    ) : (
                      <Play className="h-4 w-4 text-emerald-500" />
                    )}
                  </button>
                </div>
              </div>

              {/* Progress Bar */}
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span>Progresso da Lista</span>
                  <span className="font-semibold text-foreground">
                    {camp.completed_leads} / {camp.total_leads} ({progressPercent}%)
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                  <div
                    className="h-full bg-primary rounded-full transition-all"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
              </div>

              {/* Script Preview */}
              {camp.script_content && (
                <div className="rounded-lg bg-muted/30 p-3 text-xs text-muted-foreground border border-border/60">
                  <span className="font-semibold text-foreground block mb-1">Roteiro Guiado:</span>
                  <p className="line-clamp-2 italic">"{camp.script_content}"</p>
                </div>
              )}

              {/* Action Footer */}
              <div className="border-t border-border pt-3 flex items-center justify-between text-xs">
                <button
                  type="button"
                  onClick={() => toast.info("Abrindo importador de planilha de leads (CSV / Excel)...")}
                  className="inline-flex items-center gap-1.5 font-semibold text-primary hover:underline"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5" /> Importar Leads
                </button>
                <span className="text-muted-foreground text-[11px]">
                  Intervalo entre tentativas: {camp.retry_interval_minutes}m
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Modal Nova Campanha */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-xl border border-border bg-card p-6 shadow-xl space-y-4">
            <h2 className="text-lg font-bold text-foreground">Nova Campanha de Discagem</h2>
            <p className="text-xs text-muted-foreground">
              Configure os parâmetros e o roteiro para os atendentes.
            </p>

            <form onSubmit={handleCreate} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-foreground mb-1">
                  Nome da Campanha *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Prospecção de Novos Clientes"
                  value={campaignName}
                  onChange={(e) => setCampaignName(e.target.value)}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-foreground mb-1">
                  Modo de Discagem
                </label>
                <select
                  value={dialerMode}
                  onChange={(e) => setDialerMode(e.target.value as any)}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground focus:outline-none"
                >
                  <option value="progressive">Progressiva (Disca automaticamente para o atendente livre)</option>
                  <option value="click_to_call">Click-to-Call (Atendente clica para iniciar cada ligação)</option>
                  <option value="manual">Manual (Operador visualiza lista e digita)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-foreground mb-1">
                  Roteiro de Atendimento (Script)
                </label>
                <textarea
                  rows={3}
                  placeholder="Instruções para o operador falar ao telefone..."
                  value={script}
                  onChange={(e) => setScript(e.target.value)}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="rounded-lg border border-border px-4 py-2 text-xs font-semibold text-foreground hover:bg-muted"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90"
                >
                  Salvar Campanha
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
