"use client";

import { useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { isMegaAdmin } from "@/lib/auth/roles";
import {
  Activity,
  AlertCircle,
  BarChart3,
  Building,
  CheckCircle2,
  Cpu,
  CreditCard,
  DollarSign,
  Globe,
  HardDrive,
  Key,
  Layers,
  Lock,
  Pause,
  Play,
  Plus,
  Radio,
  RefreshCw,
  Search,
  Server,
  Settings,
  Shield,
  ShieldAlert,
  Sparkles,
  ToggleLeft,
  ToggleRight,
  TrendingUp,
  UserCheck,
  Users,
} from "lucide-react";
import { toast } from "sonner";

export default function MegaAdminPage() {
  const { accountRole } = useAuth();
  const [activeTab, setActiveTab] = useState<
    | "dashboard"
    | "companies"
    | "resellers"
    | "plans"
    | "subscriptions"
    | "infra"
    | "whatsapp"
    | "telephony"
    | "ai"
    | "security"
    | "support"
    | "settings"
  >("dashboard");

  // Mock global data
  const [companies, setCompanies] = useState([
    { id: "1", name: "Alpha Seguros SA", plan: "Enterprise", agents: 45, channels: 4, status: "active", mrr: "R$ 4.500" },
    { id: "2", name: "Clínica Saúde Plena", plan: "Pro", agents: 12, channels: 2, status: "active", mrr: "R$ 1.200" },
    { id: "3", name: "Vendas Express", plan: "Starter", agents: 5, channels: 1, status: "suspended", mrr: "R$ 450" },
  ]);

  const [resellers, setResellers] = useState([
    { id: "r1", name: "TechPartner Brasil", domain: "app.techpartner.com.br", companies: 18, mrr: "R$ 14.800", status: "active" },
    { id: "r2", name: "Nexus Comunicações", domain: "painel.nexusvoip.com.br", companies: 8, mrr: "R$ 6.400", status: "active" },
  ]);

  const toggleCompanyStatus = (id: string) => {
    setCompanies((prev) =>
      prev.map((c) => {
        if (c.id === id) {
          const next = c.status === "active" ? "suspended" : "active";
          toast.info(`Empresa ${c.name} ${next === "active" ? "reativada" : "suspensa"}.`);
          return { ...c, status: next };
        }
        return c;
      })
    );
  };

  return (
    <div className="flex-1 space-y-6 p-6">
      {/* Top Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              Mega Admin Wootech
            </h1>
            <span className="rounded-full bg-purple-500/10 px-2.5 py-0.5 text-xs font-bold text-purple-700 dark:text-purple-300">
              Operador Global SaaS
            </span>
          </div>
          <p className="text-sm text-muted-foreground mt-0.5">
            Gestão da infraestrutura da plataforma, faturamento de revendas, tenants e parâmetros mestres.
          </p>
        </div>

        <div className="flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-1.5 text-xs">
          <Shield className="h-4 w-4 text-purple-600" />
          <span className="font-semibold text-foreground">Ambiente Seguro mTLS</span>
        </div>
      </div>

      {/* 12 Tabs Navigation (MA-01 to MA-12) */}
      <div className="flex items-center gap-1.5 overflow-x-auto border-b border-border pb-px">
        {[
          { key: "dashboard", label: "Dashboard (MA-01)", icon: BarChart3 },
          { key: "companies", label: "Empresas (MA-02)", icon: Building },
          { key: "resellers", label: "Revendedores (MA-03)", icon: Globe },
          { key: "plans", label: "Planos SaaS (MA-04)", icon: Layers },
          { key: "subscriptions", label: "Assinaturas (MA-05)", icon: CreditCard },
          { key: "infra", label: "Infraestrutura (MA-06)", icon: Server },
          { key: "whatsapp", label: "WhatsApp Global (MA-07)", icon: Radio },
          { key: "telephony", label: "Telefonia SIP (MA-08)", icon: Activity },
          { key: "ai", label: "IA & Consumo (MA-09)", icon: Sparkles },
          { key: "security", label: "Segurança & Logs (MA-10)", icon: Lock },
          { key: "support", label: "Suporte Interno (MA-11)", icon: UserCheck },
          { key: "settings", label: "Configs Globais (MA-12)", icon: Settings },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key as any)}
              className={`flex items-center gap-2 whitespace-nowrap border-b-2 px-3.5 py-2.5 text-xs font-medium transition-colors ${
                isActive
                  ? "border-primary text-primary font-bold"
                  : "border-transparent text-muted-foreground hover:border-border hover:text-foreground"
              }`}
            >
              <Icon className="h-4 w-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* MA-01: DASHBOARD GLOBAL */}
      {activeTab === "dashboard" && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
              <div className="flex items-center justify-between text-muted-foreground">
                <span className="text-xs font-medium">MRR Global da Plataforma</span>
                <DollarSign className="h-4 w-4 text-emerald-500" />
              </div>
              <div className="mt-2 text-2xl font-bold text-foreground">R$ 148.950</div>
              <p className="mt-1 text-xs text-emerald-600 dark:text-emerald-400 font-semibold">
                +14.2% vs mês anterior
              </p>
            </div>

            <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
              <div className="flex items-center justify-between text-muted-foreground">
                <span className="text-xs font-medium">Total de Empresas Clientes</span>
                <Building className="h-4 w-4 text-primary" />
              </div>
              <div className="mt-2 text-2xl font-bold text-foreground">124</div>
              <p className="mt-1 text-xs text-muted-foreground">Em 12 revendas ativas</p>
            </div>

            <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
              <div className="flex items-center justify-between text-muted-foreground">
                <span className="text-xs font-medium">Sessões WhatsApp Online</span>
                <Radio className="h-4 w-4 text-emerald-500" />
              </div>
              <div className="mt-2 text-2xl font-bold text-foreground">189 / 192</div>
              <p className="mt-1 text-xs text-muted-foreground">98.4% de disponibilidade</p>
            </div>

            <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
              <div className="flex items-center justify-between text-muted-foreground">
                <span className="text-xs font-medium">Consumo de IA no Mês</span>
                <Sparkles className="h-4 w-4 text-purple-500" />
              </div>
              <div className="mt-2 text-2xl font-bold text-foreground">18.4M Tokens</div>
              <p className="mt-1 text-xs text-muted-foreground">Custo estimado: $ 38.60</p>
            </div>
          </div>
        </div>
      )}

      {/* MA-02: GESTÃO DE EMPRESAS (TENANTS) */}
      {activeTab === "companies" && (
        <div className="rounded-xl border border-border bg-card shadow-sm overflow-hidden space-y-4 p-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-foreground">Empresas Contratantes (Tenants)</h2>
              <p className="text-xs text-muted-foreground">
                Provisionamento, limites de franquia e controle de suspensão/reativação.
              </p>
            </div>
            <button
              type="button"
              onClick={() => toast.info("Provisionando novo tenant corporativo...")}
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90"
            >
              <Plus className="h-3.5 w-3.5" /> Provisionar Empresa
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-muted/50 text-xs font-medium text-muted-foreground border-b border-border">
                <tr>
                  <th className="px-4 py-3">Empresa</th>
                  <th className="px-4 py-3">Plano</th>
                  <th className="px-4 py-3">Assentos</th>
                  <th className="px-4 py-3">Canais</th>
                  <th className="px-4 py-3">MRR</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {companies.map((c) => (
                  <tr key={c.id} className="hover:bg-muted/30">
                    <td className="px-4 py-3.5 font-semibold text-foreground">{c.name}</td>
                    <td className="px-4 py-3.5 text-xs text-muted-foreground">{c.plan}</td>
                    <td className="px-4 py-3.5 text-xs text-foreground">{c.agents}</td>
                    <td className="px-4 py-3.5 text-xs text-foreground">{c.channels}</td>
                    <td className="px-4 py-3.5 font-semibold text-foreground text-xs">{c.mrr}</td>
                    <td className="px-4 py-3.5">
                      {c.status === "active" ? (
                        <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                          Ativa
                        </span>
                      ) : (
                        <span className="rounded-full bg-destructive/10 px-2 py-0.5 text-xs font-semibold text-destructive">
                          Suspensa
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => toggleCompanyStatus(c.id)}
                        className="rounded border border-border px-2.5 py-1 text-xs font-medium text-foreground hover:bg-muted"
                      >
                        {c.status === "active" ? "Suspender" : "Reativar"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MA-03: REVENDEDORES WHITE LABEL */}
      {activeTab === "resellers" && (
        <div className="rounded-xl border border-border bg-card shadow-sm p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-foreground">Parceiros de Revenda White Label</h2>
              <p className="text-xs text-muted-foreground">
                Gestão de domínios customizados, comissões e limites globais de revenda.
              </p>
            </div>
            <button
              type="button"
              onClick={() => toast.info("Criar parceiro White Label...")}
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90"
            >
              <Plus className="h-3.5 w-3.5" /> Novo Revendedor
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 pt-2">
            {resellers.map((r) => (
              <div key={r.id} className="rounded-xl border border-border p-4 bg-background space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-foreground text-sm">{r.name}</h3>
                  <span className="rounded bg-emerald-500/10 px-2 py-0.5 text-xs font-bold text-emerald-600 dark:text-emerald-400">
                    Ativo
                  </span>
                </div>
                <div className="space-y-1 text-xs text-muted-foreground">
                  <div className="flex justify-between">
                    <span>Domínio CNAME:</span>
                    <strong className="text-primary font-mono">{r.domain}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span>Empresas Ativas:</span>
                    <strong className="text-foreground">{r.companies} clientes</strong>
                  </div>
                  <div className="flex justify-between">
                    <span>Faturamento Agregado:</span>
                    <strong className="text-foreground font-semibold">{r.mrr}</strong>
                  </div>
                </div>
                <div className="border-t border-border pt-2 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => toast.info(`Acessando painel da revenda ${r.name}...`)}
                    className="rounded border border-border px-3 py-1 text-xs text-foreground hover:bg-muted"
                  >
                    Gerenciar Quotas
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* MA-06: INFRAESTRUTURA E SAÚDE */}
      {activeTab === "infra" && (
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-border bg-card p-5 shadow-sm space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-muted-foreground">PostgreSQL & pgvector</span>
              <CheckCircle2 className="h-4 w-4 text-emerald-500" />
            </div>
            <div className="text-xl font-bold text-foreground">Latência: 4ms</div>
            <p className="text-xs text-muted-foreground">59 migrações aplicadas • 100% íntegro</p>
          </div>

          <div className="rounded-xl border border-border bg-card p-5 shadow-sm space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-muted-foreground">Workers de Webhook</span>
              <CheckCircle2 className="h-4 w-4 text-emerald-500" />
            </div>
            <div className="text-xl font-bold text-foreground">Fila: 0 pendências</div>
            <p className="text-xs text-muted-foreground">Processamento médio: 85ms</p>
          </div>

          <div className="rounded-xl border border-border bg-card p-5 shadow-sm space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-muted-foreground">Gateway SIP & WebRTC</span>
              <CheckCircle2 className="h-4 w-4 text-emerald-500" />
            </div>
            <div className="text-xl font-bold text-foreground">Uptime: 99.99%</div>
            <p className="text-xs text-muted-foreground">30 canais simultâneos disponíveis</p>
          </div>
        </div>
      )}

      {/* MA-12: CONFIGS GLOBAIS E FEATURE FLAGS */}
      {activeTab === "settings" && (
        <div className="rounded-xl border border-border bg-card p-6 shadow-sm space-y-5">
          <h2 className="text-lg font-bold text-foreground">Parâmetros Globais da Plataforma</h2>

          <div className="space-y-4 pt-2 divide-y divide-border text-xs">
            <div className="flex items-center justify-between pt-3">
              <div>
                <span className="font-semibold text-foreground text-sm block">WhatsApp Calling Experimental (WaCalls)</span>
                <span className="text-muted-foreground">Habilita o conector de chamadas de voz 1:1 via WhatsApp</span>
              </div>
              <span className="rounded bg-amber-500/10 px-2 py-0.5 font-bold text-amber-600">Sob Feature Flag</span>
            </div>

            <div className="flex items-center justify-between pt-3">
              <div>
                <span className="font-semibold text-foreground text-sm block">Autenticação em Dois Fatores (MFA) Obrigatória</span>
                <span className="text-muted-foreground">Exige autenticador TOTP para todos os papéis administrativos</span>
              </div>
              <span className="rounded bg-emerald-500/10 px-2 py-0.5 font-bold text-emerald-600">Ativado</span>
            </div>

            <div className="flex items-center justify-between pt-3">
              <div>
                <span className="font-semibold text-foreground text-sm block">Circuit Breaker de IA</span>
                <span className="text-muted-foreground">Interrompe chamadas de LLM se o tenant exceder 120% do orçamento contratado</span>
              </div>
              <span className="rounded bg-emerald-500/10 px-2 py-0.5 font-bold text-emerald-600">Ativado (Segurança Financeira)</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
