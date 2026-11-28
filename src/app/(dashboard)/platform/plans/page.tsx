"use client";

import { useCallback, useEffect, useState, useTransition } from "react";
import { useAuth } from "@/hooks/use-auth";
import {
  ShieldAlert,
  Clock,
  ArrowLeft,
  Users,
  Smartphone,
  BookUser,
  Zap,
  CheckCircle2,
  XCircle,
  Plus,
  Edit2,
  Trash2,
  Sparkles,
  Layers,
  Copy,
  ExternalLink,
} from "lucide-react";
import Link from "next/link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { buildPlanSignupLink } from '@/lib/plans/links';

interface PlanItem {
  id: string;
  code: string;
  name: string;
  description?: string;
  isActive: boolean;
  audience: "user" | "reseller";
  reseller: {
    maxClients: number;
    maxUsersPerClient: number;
    maxChannelsPerClient: number;
    allowWhiteLabel: boolean;
    allowCustomDomain: boolean;
    allowClientBilling: boolean;
  };
  limits: {
    maxUsers: number;
    maxChannels: number;
    maxContacts: number;
    maxAutomations: number;
    maxAiTokensMonthly: number;
  };
}

type FormState = {
  id?: string;
  code: string;
  name: string;
  description: string;
  isActive: boolean;
  audience: "user" | "reseller";
  maxUsers: string;
  maxChannels: string;
  maxAutomations: string;
  maxContacts: string;
  maxAiTokensMonthly: string;
  maxResellerClients: string;
  maxUsersPerClient: string;
  maxChannelsPerClient: string;
  allowWhiteLabel: boolean;
  allowCustomDomain: boolean;
  allowClientBilling: boolean;
};

const defaultForm: FormState = {
  code: "",
  name: "",
  description: "",
  isActive: true,
  audience: "user",
  maxUsers: "5",
  maxChannels: "1",
  maxAutomations: "10",
  maxContacts: "1000",
  maxAiTokensMonthly: "100000",
  maxResellerClients: "0",
  maxUsersPerClient: "0",
  maxChannelsPerClient: "0",
  allowWhiteLabel: false,
  allowCustomDomain: false,
  allowClientBilling: false,
};

export default function PlatformPlansPage() {
  const { isMegaAdmin, loading: authLoading } = useAuth();
  const [loading, setLoading] = useState(true);
  const [plans, setPlans] = useState<PlanItem[]>([]);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<PlanItem | null>(null);
  const [form, setForm] = useState<FormState>(defaultForm);
  const [isPending, startTransition] = useTransition();
  const [audienceTab, setAudienceTab] = useState<"user" | "reseller">("user");

  const loadPlans = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/platform/plans', { cache: 'no-store' });
      const payload = (await response.json().catch(() => ({}))) as {
        plans?: Array<{
          id: string;
          code: string;
          name: string;
          description?: string;
          isActive?: boolean;
          audience?: "user" | "reseller";
          limits?: {
            maxUsers?: number;
            maxChannels?: number;
            maxContacts?: number;
            maxAutomations?: number;
            maxAiTokensMonthly?: number;
          };
          reseller?: Partial<PlanItem["reseller"]>;
        }>;
      };

      if (response.ok && payload.plans && payload.plans.length > 0) {
        setPlans(
          payload.plans.map((p) => ({
            id: p.id,
            code: p.code,
            name: p.name,
            description: p.description ?? "",
            isActive: p.isActive !== false,
            audience: p.audience === "reseller" ? "reseller" : "user",
            reseller: {
              maxClients: p.reseller?.maxClients ?? 0,
              maxUsersPerClient: p.reseller?.maxUsersPerClient ?? 0,
              maxChannelsPerClient: p.reseller?.maxChannelsPerClient ?? 0,
              allowWhiteLabel: p.reseller?.allowWhiteLabel ?? false,
              allowCustomDomain: p.reseller?.allowCustomDomain ?? false,
              allowClientBilling: p.reseller?.allowClientBilling ?? false,
            },
            limits: {
              maxUsers: p.limits?.maxUsers ?? 5,
              maxChannels: p.limits?.maxChannels ?? 1,
              maxContacts: p.limits?.maxContacts ?? 1000,
              maxAutomations: p.limits?.maxAutomations ?? 10,
              maxAiTokensMonthly: p.limits?.maxAiTokensMonthly ?? 100000,
            },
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
            isActive: true,
            audience: "user",
            reseller: { maxClients: 0, maxUsersPerClient: 0, maxChannelsPerClient: 0, allowWhiteLabel: false, allowCustomDomain: false, allowClientBilling: false },
            limits: {
              maxUsers: 3,
              maxChannels: 1,
              maxContacts: 1000,
              maxAutomations: 5,
              maxAiTokensMonthly: 50000,
            },
          },
          {
            id: "pro",
            code: "PRO",
            name: "Woodesk Pro",
            description: "Plano profissional com multi-canais, automações avançadas e IA.",
            isActive: true,
            audience: "user",
            reseller: { maxClients: 0, maxUsersPerClient: 0, maxChannelsPerClient: 0, allowWhiteLabel: false, allowCustomDomain: false, allowClientBilling: false },
            limits: {
              maxUsers: 10,
              maxChannels: 3,
              maxContacts: 10000,
              maxAutomations: 25,
              maxAiTokensMonthly: 250000,
            },
          },
          {
            id: "enterprise",
            code: "ENTERPRISE",
            name: "Woodesk Enterprise",
            description: "Operação imobiliária de grande porte com limites personalizados.",
            isActive: true,
            audience: "user",
            reseller: { maxClients: 0, maxUsersPerClient: 0, maxChannelsPerClient: 0, allowWhiteLabel: false, allowCustomDomain: false, allowClientBilling: false },
            limits: {
              maxUsers: 50,
              maxChannels: 50,
              maxContacts: 100000,
              maxAutomations: 100,
              maxAiTokensMonthly: 1000000,
            },
          },
        ]);
      }
    } catch {
      toast.error("Erro ao carregar planos da plataforma.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPlans();
  }, [loadPlans]);

  function openCreate() {
    setEditingPlan(null);
    setForm(defaultForm);
    setDialogOpen(true);
  }

  async function copyPlanLink(plan: PlanItem) {
    await navigator.clipboard.writeText(buildPlanSignupLink(plan.code, window.location.origin));
    toast.success('Link do plano copiado.');
  }

  function openEdit(plan: PlanItem) {
    setEditingPlan(plan);
    setForm({
      id: plan.id,
      code: plan.code,
      name: plan.name,
      description: plan.description ?? "",
      isActive: plan.isActive,
      audience: plan.audience,
      maxUsers: String(plan.limits.maxUsers),
      maxChannels: String(plan.limits.maxChannels),
      maxContacts: String(plan.limits.maxContacts),
      maxAutomations: String(plan.limits.maxAutomations),
      maxAiTokensMonthly: String(plan.limits.maxAiTokensMonthly),
      maxResellerClients: String(plan.reseller.maxClients),
      maxUsersPerClient: String(plan.reseller.maxUsersPerClient),
      maxChannelsPerClient: String(plan.reseller.maxChannelsPerClient),
      allowWhiteLabel: plan.reseller.allowWhiteLabel,
      allowCustomDomain: plan.reseller.allowCustomDomain,
      allowClientBilling: plan.reseller.allowClientBilling,
    });
    setDialogOpen(true);
  }

  function closeDialog() {
    setDialogOpen(false);
    setEditingPlan(null);
    setForm(defaultForm);
  }

  async function handleSave() {
    if (!form.name.trim()) {
      toast.error("O nome do plano é obrigatório.");
      return;
    }
    if (!editingPlan && !form.code.trim()) {
      toast.error("O código identificador do plano é obrigatório.");
      return;
    }

    startTransition(async () => {
      try {
        const isEdit = Boolean(editingPlan);
        const method = isEdit ? "PATCH" : "POST";

        const payload = {
          id: form.id,
          code: form.code.trim().toLowerCase().replace(/[^a-z0-9_-]+/g, "-"),
          name: form.name.trim(),
          description: form.description.trim(),
          isActive: form.isActive,
          audience: form.audience,
          maxUsers: Math.max(0, parseInt(form.maxUsers, 10) || 5),
          maxChannels: Math.max(0, parseInt(form.maxChannels, 10) || 1),
          maxAutomations: Math.max(0, parseInt(form.maxAutomations, 10) || 10),
          maxContacts: Math.max(0, parseInt(form.maxContacts, 10) || 1000),
          maxAiTokensMonthly: Math.max(0, parseInt(form.maxAiTokensMonthly, 10) || 100000),
          maxResellerClients: Math.max(0, parseInt(form.maxResellerClients, 10) || 0),
          maxUsersPerClient: Math.max(0, parseInt(form.maxUsersPerClient, 10) || 0),
          maxChannelsPerClient: Math.max(0, parseInt(form.maxChannelsPerClient, 10) || 0),
          allowWhiteLabel: form.allowWhiteLabel,
          allowCustomDomain: form.allowCustomDomain,
          allowClientBilling: form.allowClientBilling,
        };

        const res = await fetch("/api/platform/plans", {
          method,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });

        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          toast.error(errData.error || "Erro ao salvar alterações no plano.");
          return;
        }

        toast.success(isEdit ? "Plano atualizado com sucesso!" : "Novo plano criado com sucesso!");
        closeDialog();
        await loadPlans();
      } catch {
        toast.error("Erro de comunicação ao salvar o plano.");
      }
    });
  }

  async function handleDelete(plan: PlanItem) {
    const confirmed = window.confirm(
      `Deseja realmente excluir ou desativar o plano "${plan.name}" (${plan.code.toUpperCase()})?\n\n` +
        `Se já houver contas ou assinaturas ativas vinculadas, o plano será desativado com segurança.`
    );
    if (!confirmed) return;

    startTransition(async () => {
      try {
        const res = await fetch(`/api/platform/plans?id=${encodeURIComponent(plan.id)}`, {
          method: "DELETE",
        });

        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          toast.error(data.error || "Não foi possível excluir o plano.");
          return;
        }

        if (data.inactivated) {
          toast.info(data.message || "Plano desativado para preservar o histórico de clientes.");
        } else {
          toast.success("Plano excluído definitivamente!");
        }

        await loadPlans();
      } catch {
        toast.error("Erro de rede ao excluir o plano.");
      }
    });
  }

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
      {/* Top Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground mb-1">
            <Link href="/platform" className="hover:text-foreground transition-colors flex items-center gap-1">
              <ArrowLeft className="h-3 w-3" />
              <span>Visão Geral</span>
            </Link>
            <span>/</span>
            <span className="text-foreground font-medium">Planos & Cotas</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <Layers className="h-6 w-6 text-primary" />
            Planos Oficiais & Cotas do Sistema
          </h1>
          <p className="text-sm text-muted-foreground">
            Defina limites de instâncias WhatsApp, usuários e cotas aplicados diretamente em cada tenant.
          </p>
        </div>

        <Button onClick={openCreate} className="gap-2 shadow-sm">
          <Plus className="h-4 w-4" />
          Novo Plano Oficial
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-1 rounded-xl border border-border bg-muted/40 p-1 sm:w-fit">
        {([['user', 'Planos para clientes finais'], ['reseller', 'Planos de revenda']] as const).map(([value, label]) => (
          <button key={value} type="button" onClick={() => setAudienceTab(value)} className={`rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${audienceTab === value ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}>
            {label} <span className="ml-1 text-xs">({plans.filter((plan) => plan.audience === value).length})</span>
          </button>
        ))}
      </div>

      {/* Plans Grid */}
      <div className="grid gap-6 md:grid-cols-3">
        {plans.filter((plan) => plan.audience === audienceTab).map((p, index, orderedPlans) => {
          const isFeatured = p.code.toLowerCase() === "pro";
          return (
            <div key={p.id} className="contents">
              {(index === 0 || orderedPlans[index - 1]?.audience !== p.audience) && (
                <div className="md:col-span-3">
                  <h2 className="text-lg font-bold text-foreground">
                    {p.audience === "reseller" ? "Planos para Revendas" : "Planos para Clientes Finais"}
                  </h2>
                  <p className="text-sm text-muted-foreground">
                    {p.audience === "reseller" ? "Limites comerciais destinados a parceiros revendedores." : "Planos aplicados diretamente aos clientes finais."}
                  </p>
                </div>
              )}
              <Card
              className={`border-border bg-card relative flex flex-col justify-between transition-all shadow-sm ${
                isFeatured ? "ring-2 ring-primary shadow-md" : ""
              } ${!p.isActive ? "opacity-75 bg-muted/20" : ""}`}
            >
              {isFeatured && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                  <Badge className="bg-primary text-primary-foreground text-xs uppercase px-3 py-0.5 font-bold shadow-sm">
                    Mais Popular
                  </Badge>
                </div>
              )}

              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-lg font-bold text-foreground">{p.name}</CardTitle>
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-mono font-bold uppercase bg-muted px-2 py-0.5 rounded text-muted-foreground">
                      {p.code}
                    </span>
                    <Badge variant={p.isActive ? "default" : "outline"} className="text-[10px] px-1.5 py-0">
                      {p.isActive ? (
                        <span className="flex items-center gap-1">
                          <CheckCircle2 className="h-2.5 w-2.5 text-emerald-400" />
                          Ativo
                        </span>
                      ) : (
                        <span className="flex items-center gap-1">
                          <XCircle className="h-2.5 w-2.5 text-muted-foreground" />
                          Inativo
                        </span>
                      )}
                    </Badge>
                  </div>
                </div>
                {p.description && (
                  <CardDescription className="text-xs mt-1.5 leading-relaxed line-clamp-2">
                    {p.description}
                  </CardDescription>
                )}
              </CardHeader>

              <CardContent className="space-y-4 pt-0">
                {p.audience === "reseller" && (
                  <div className="rounded-lg border border-primary/20 bg-primary/5 p-3 text-xs text-foreground">
                    <div className="mb-2 font-semibold text-primary">Funções da revenda</div>
                    <div className="grid grid-cols-2 gap-1.5 text-muted-foreground">
                      <span>Clientes: <strong className="text-foreground">{p.reseller.maxClients}</strong></span>
                      <span>Usuários/cliente: <strong className="text-foreground">{p.reseller.maxUsersPerClient}</strong></span>
                      <span>Canais/cliente: <strong className="text-foreground">{p.reseller.maxChannelsPerClient}</strong></span>
                      <span>{p.reseller.allowWhiteLabel ? "✓ White-label" : "— White-label"}</span>
                      <span>{p.reseller.allowCustomDomain ? "✓ Domínio próprio" : "— Domínio próprio"}</span>
                      <span>{p.reseller.allowClientBilling ? "✓ Cobrança" : "— Cobrança"}</span>
                    </div>
                  </div>
                )}
                <div className="space-y-2.5 rounded-lg border border-border/60 bg-muted/30 p-3 text-xs">
                  <div className="flex items-center justify-between text-foreground">
                    <span className="flex items-center gap-1.5 text-muted-foreground">
                      <Users className="h-3.5 w-3.5 text-primary" />
                      Limite de Usuários:
                    </span>
                    <span className="font-bold">{p.limits.maxUsers} assentos</span>
                  </div>
                  <div className="flex items-center justify-between text-foreground">
                    <span className="flex items-center gap-1.5 text-muted-foreground">
                      <Smartphone className="h-3.5 w-3.5 text-emerald-500" />
                      Canais WhatsApp:
                    </span>
                    <span className="font-bold">{p.limits.maxChannels} número(s)</span>
                  </div>
                  <div className="flex items-center justify-between text-foreground">
                    <span className="flex items-center gap-1.5 text-muted-foreground">
                      <BookUser className="h-3.5 w-3.5 text-blue-500" />
                      Contatos na Base:
                    </span>
                    <span className="font-bold">{p.limits.maxContacts.toLocaleString()}</span>
                  </div>
                  <div className="flex items-center justify-between text-foreground">
                    <span className="flex items-center gap-1.5 text-muted-foreground">
                      <Zap className="h-3.5 w-3.5 text-amber-500" />
                      Automações Ativas:
                    </span>
                    <span className="font-bold">{p.limits.maxAutomations} fluxos</span>
                  </div>
                  <div className="flex items-center justify-between text-foreground pt-1 border-t border-border/40">
                    <span className="flex items-center gap-1.5 text-muted-foreground">
                      <Sparkles className="h-3.5 w-3.5 text-purple-500" />
                      Tokens IA Mensais:
                    </span>
                    <span className="font-bold">{p.limits.maxAiTokensMonthly.toLocaleString()}</span>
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

                {/* Edit & Delete Action Buttons */}
                <div className="flex items-center justify-end gap-2 pt-3 border-t border-border/50">
                  <Button size="sm" variant="ghost" className="gap-1.5 text-xs" onClick={() => void copyPlanLink(p)}>
                    <Copy className="h-3.5 w-3.5" /> Link
                  </Button>
                  <a href={buildPlanSignupLink(p.code, window.location.origin)} target="_blank" rel="noreferrer" className="inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-semibold hover:bg-muted">
                    <ExternalLink className="h-3.5 w-3.5" /> Abrir
                  </a>
                  <Button
                    size="sm"
                    variant="outline"
                    className="flex-1 gap-1.5 text-xs font-semibold"
                    onClick={() => openEdit(p)}
                    disabled={isPending}
                  >
                    <Edit2 className="h-3.5 w-3.5 text-primary" />
                    Editar Plano
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    className="gap-1 px-3 text-xs"
                    onClick={() => handleDelete(p)}
                    disabled={isPending}
                    title="Excluir ou desativar este plano"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </CardContent>
              </Card>
            </div>
          );
        })}
      </div>

      {/* Modal Dialog for Edit / Create */}
      {dialogOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-xl rounded-2xl border border-border bg-card p-6 shadow-2xl animate-in fade-in-0 zoom-in-95">
            <div className="flex items-center justify-between border-b border-border/60 pb-3 mb-4">
              <h2 className="text-lg font-bold text-foreground flex items-center gap-2">
                {editingPlan ? (
                  <>
                    <Edit2 className="h-5 w-5 text-primary" />
                    Editar Plano: <span className="text-primary font-mono">{editingPlan.name}</span>
                  </>
                ) : (
                  <>
                    <Plus className="h-5 w-5 text-primary" />
                    Criar Novo Plano Oficial
                  </>
                )}
              </h2>
              <Badge variant={form.isActive ? "default" : "outline"}>
                {form.isActive ? "Plano Ativo" : "Plano Inativo"}
              </Badge>
            </div>

            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                {!editingPlan ? (
                  <div>
                    <label className="text-xs font-semibold text-muted-foreground">
                      Código Único (Slug)
                    </label>
                    <input
                      type="text"
                      className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary font-mono"
                      placeholder="ex.: enterprise-plus, corporate"
                      value={form.code}
                      onChange={(e) => setForm({ ...form, code: e.target.value })}
                    />
                  </div>
                ) : null}

                <div className={editingPlan ? "sm:col-span-2" : ""}>
                  <label className="text-xs font-semibold text-muted-foreground">
                    Nome de Exibição
                  </label>
                  <input
                    type="text"
                    className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary font-semibold"
                    placeholder="ex.: Woodesk Ultra"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-muted-foreground">
                  Descrição do Plano
                </label>
                <textarea
                  rows={2}
                  className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                  placeholder="Breve descrição dos recursos e público alvo do plano..."
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                />
              </div>

              {!editingPlan && (
                <div>
                  <label className="text-xs font-semibold text-muted-foreground">Tipo de plano</label>
                  <select
                    className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
                    value={form.audience}
                    onChange={(e) => setForm({ ...form, audience: e.target.value as FormState["audience"] })}
                  >
                    <option value="user">Usuário final</option>
                    <option value="reseller">Revenda</option>
                  </select>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Planos de revenda ficam separados abaixo dos planos de usuários e têm limites próprios para parceiros.
                  </p>
                </div>
              )}

              <div className="flex items-center gap-2 py-1">
                <input
                  type="checkbox"
                  id="dialog-plan-active"
                  className="h-4 w-4 rounded border-input text-primary focus:ring-primary cursor-pointer"
                  checked={form.isActive}
                  onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                />
                <label htmlFor="dialog-plan-active" className="text-sm font-medium text-foreground cursor-pointer">
                  Disponível para seleção (Plano Ativo no sistema)
                </label>
              </div>

              <div className="rounded-xl border border-border/70 bg-muted/20 p-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-3 flex items-center gap-1.5">
                  <Zap className="h-3.5 w-3.5 text-primary" />
                  Cotas & Limites Operacionais
                </h3>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                      <Users className="h-3 w-3 text-primary" />
                      Usuários (Assentos)
                    </label>
                    <input
                      type="number"
                      min="0"
                      className="mt-1 w-full rounded-md border border-input bg-background p-2 text-sm font-bold text-foreground"
                      value={form.maxUsers}
                      onChange={(e) => setForm({ ...form, maxUsers: e.target.value })}
                    />
                  </div>

                  <div>
                    <label className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                      <Smartphone className="h-3 w-3 text-emerald-500" />
                      Canais WhatsApp
                    </label>
                    <input
                      type="number"
                      min="0"
                      className="mt-1 w-full rounded-md border border-input bg-background p-2 text-sm font-bold text-foreground"
                      value={form.maxChannels}
                      onChange={(e) => setForm({ ...form, maxChannels: e.target.value })}
                    />
                  </div>

                  <div>
                    <label className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                      <BookUser className="h-3 w-3 text-blue-500" />
                      Contatos na Base
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="500"
                      className="mt-1 w-full rounded-md border border-input bg-background p-2 text-sm font-bold text-foreground"
                      value={form.maxContacts}
                      onChange={(e) => setForm({ ...form, maxContacts: e.target.value })}
                    />
                  </div>

                  <div>
                    <label className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                      <Zap className="h-3 w-3 text-amber-500" />
                      Automações Ativas
                    </label>
                    <input
                      type="number"
                      min="0"
                      className="mt-1 w-full rounded-md border border-input bg-background p-2 text-sm font-bold text-foreground"
                      value={form.maxAutomations}
                      onChange={(e) => setForm({ ...form, maxAutomations: e.target.value })}
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                      <Sparkles className="h-3 w-3 text-purple-500" />
                      Tokens IA Mensais
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="10000"
                      className="mt-1 w-full rounded-md border border-input bg-background p-2 text-sm font-bold text-foreground"
                      value={form.maxAiTokensMonthly}
                      onChange={(e) => setForm({ ...form, maxAiTokensMonthly: e.target.value })}
                    />
                  </div>
                </div>
              </div>

              {form.audience === "reseller" && (
                <div className="rounded-xl border border-primary/30 bg-primary/5 p-4">
                  <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-primary">Funções da revenda</h3>
                  <div className="grid gap-3 sm:grid-cols-3">
                    {([
                      ["maxResellerClients", "Clientes da revenda"],
                      ["maxUsersPerClient", "Usuários por cliente"],
                      ["maxChannelsPerClient", "Canais por cliente"],
                    ] as const).map(([key, label]) => (
                      <label key={key} className="text-xs font-medium text-muted-foreground">
                        {label}
                        <input
                          type="number"
                          min="0"
                          className="mt-1 w-full rounded-md border border-input bg-background p-2 text-sm font-bold text-foreground"
                          value={form[key]}
                          onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                        />
                      </label>
                    ))}
                  </div>
                  <div className="mt-3 grid gap-2 sm:grid-cols-3">
                    {([
                      ["allowWhiteLabel", "White-label"],
                      ["allowCustomDomain", "Domínio próprio"],
                      ["allowClientBilling", "Cobrança de clientes"],
                    ] as const).map(([key, label]) => (
                      <label key={key} className="flex items-center gap-2 text-xs font-medium text-foreground">
                        <input type="checkbox" checked={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.checked })} />
                        {label}
                      </label>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-border/50">
                <Button variant="outline" size="sm" onClick={closeDialog} disabled={isPending}>
                  Cancelar
                </Button>
                <Button size="sm" onClick={handleSave} disabled={isPending} className="gap-1.5">
                  {isPending ? (
                    <>
                      <Clock className="h-3.5 w-3.5 animate-spin" />
                      Salvando...
                    </>
                  ) : editingPlan ? (
                    "Salvar Alterações"
                  ) : (
                    "Criar Plano"
                  )}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
