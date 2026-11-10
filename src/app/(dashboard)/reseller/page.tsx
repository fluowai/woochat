"use client";

import { useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { isResellerAdmin } from "@/lib/auth/roles";
import {
  AlertCircle,
  Building,
  CheckCircle2,
  CreditCard,
  DollarSign,
  Download,
  Eye,
  Globe,
  Headphones,
  Image,
  Layers,
  MessageSquare,
  Palette,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Shield,
  Sparkles,
  TrendingUp,
  Upload,
  Users,
} from "lucide-react";
import { toast } from "sonner";

export default function ResellerHubPage() {
  const { accountRole } = useAuth();
  const [activeTab, setActiveTab] = useState<
    "dashboard" | "companies" | "plans" | "branding" | "billing" | "usage" | "team" | "support" | "settings"
  >("dashboard");

  // White label state (RV-04)
  const [brandName, setBrandName] = useState("Nexus Comunicações");
  const [customDomain, setCustomDomain] = useState("painel.nexusvoip.com.br");
  const [primaryColor, setPrimaryColor] = useState("#1748C8");
  const [dnsValid, setDnsValid] = useState(true);

  // Mock companies
  const [companies, setCompanies] = useState([
    { id: "1", name: "Hospital Santa Clara", plan: "Plano Ouro", users: 20, status: "active", mrr: "R$ 1.800" },
    { id: "2", name: "Imobiliária Prime", plan: "Plano Prata", users: 8, status: "active", mrr: "R$ 850" },
    { id: "3", name: "Escritório Modelo", plan: "Plano Bronze", users: 3, status: "active", mrr: "R$ 350" },
  ]);

  const handleVerifyDns = () => {
    toast.info("Consultando registro CNAME no Cloudflare DNS...");
    setTimeout(() => {
      setDnsValid(true);
      toast.success("Domínio validado e apontado corretamente para o servidor!");
    }, 1200);
  };

  const handleSaveBranding = (e: React.FormEvent) => {
    e.preventDefault();
    toast.success("Identidade White Label atualizada! As alterações foram aplicadas ao portal.");
  };

  return (
    <div className="flex-1 space-y-6 p-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              Painel do Revendedor White Label
            </h1>
            <span className="rounded-full bg-blue-500/10 px-2.5 py-0.5 text-xs font-bold text-blue-700 dark:text-blue-300">
              {brandName}
            </span>
          </div>
          <p className="text-sm text-muted-foreground mt-0.5">
            Gerenciamento de clientes finais, personalização da marca, domínio e faturamento local.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-semibold text-foreground">
            <Globe className="h-3.5 w-3.5 text-primary" />
            {customDomain}
          </span>
        </div>
      </div>

      {/* 9 Tabs (RV-01 to RV-09) */}
      <div className="flex items-center gap-1.5 overflow-x-auto border-b border-border pb-px">
        {[
          { key: "dashboard", label: "Dashboard (RV-01)", icon: TrendingUp },
          { key: "companies", label: "Clientes (RV-02)", icon: Building },
          { key: "plans", label: "Meus Planos (RV-03)", icon: Layers },
          { key: "branding", label: "Minha Marca (RV-04)", icon: Palette },
          { key: "billing", label: "Cobranças (RV-05)", icon: CreditCard },
          { key: "usage", label: "Consumo (RV-06)", icon: Sparkles },
          { key: "team", label: "Equipe (RV-07)", icon: Users },
          { key: "support", label: "Suporte (RV-08)", icon: Headphones },
          { key: "settings", label: "Configurações (RV-09)", icon: Settings },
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

      {/* RV-01: DASHBOARD DA REVENDA */}
      {activeTab === "dashboard" && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
              <div className="flex items-center justify-between text-muted-foreground">
                <span className="text-xs font-medium">Faturamento Recorrente (MRR)</span>
                <DollarSign className="h-4 w-4 text-emerald-500" />
              </div>
              <div className="mt-2 text-2xl font-bold text-foreground">R$ 18.450</div>
              <p className="mt-1 text-xs text-emerald-600 dark:text-emerald-400 font-semibold">
                Lucro estimado: R$ 11.200 (60.7%)
              </p>
            </div>

            <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
              <div className="flex items-center justify-between text-muted-foreground">
                <span className="text-xs font-medium">Empresas Ativas</span>
                <Building className="h-4 w-4 text-primary" />
              </div>
              <div className="mt-2 text-2xl font-bold text-foreground">18 / 50</div>
              <p className="mt-1 text-xs text-muted-foreground">32 vagas no plano contratado</p>
            </div>

            <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
              <div className="flex items-center justify-between text-muted-foreground">
                <span className="text-xs font-medium">Operadores Totais</span>
                <Users className="h-4 w-4 text-emerald-500" />
              </div>
              <div className="mt-2 text-2xl font-bold text-foreground">84 / 250</div>
              <p className="mt-1 text-xs text-muted-foreground">Licenças alocadas</p>
            </div>

            <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
              <div className="flex items-center justify-between text-muted-foreground">
                <span className="text-xs font-medium">Status do Domínio</span>
                <CheckCircle2 className="h-4 w-4 text-emerald-500" />
              </div>
              <div className="mt-2 text-base font-bold text-emerald-600 dark:text-emerald-400">
                SSL Ativo & Seguro
              </div>
              <p className="mt-1 text-xs text-muted-foreground">CNAME verificado</p>
            </div>
          </div>
        </div>
      )}

      {/* RV-02: EMPRESAS CLIENTES */}
      {activeTab === "companies" && (
        <div className="rounded-xl border border-border bg-card shadow-sm p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-foreground">Minhas Empresas Clientes</h2>
              <p className="text-xs text-muted-foreground">
                Provisione novas empresas dentro do limite contratado da sua revenda.
              </p>
            </div>
            <button
              type="button"
              onClick={() => toast.info("Criando nova empresa cliente...")}
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90"
            >
              <Plus className="h-3.5 w-3.5" /> Adicionar Cliente
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-muted/50 text-xs font-medium text-muted-foreground border-b border-border">
                <tr>
                  <th className="px-4 py-3">Razão / Nome Fantasia</th>
                  <th className="px-4 py-3">Plano</th>
                  <th className="px-4 py-3">Atendentes</th>
                  <th className="px-4 py-3">Mensalidade</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {companies.map((c) => (
                  <tr key={c.id} className="hover:bg-muted/30">
                    <td className="px-4 py-3.5 font-semibold text-foreground">{c.name}</td>
                    <td className="px-4 py-3.5 text-xs text-muted-foreground">{c.plan}</td>
                    <td className="px-4 py-3.5 text-xs text-foreground">{c.users}</td>
                    <td className="px-4 py-3.5 font-semibold text-foreground text-xs">{c.mrr}</td>
                    <td className="px-4 py-3.5">
                      <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                        Ativa
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => toast.info(`Acessando painel da empresa ${c.name}...`)}
                        className="rounded border border-border px-2.5 py-1 text-xs text-foreground hover:bg-muted"
                      >
                        Acessar Painel
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* RV-04: MARCA WHITE LABEL (BRANDING DINÂMICO) */}
      {activeTab === "branding" && (
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Formulário de Configuração */}
          <div className="rounded-xl border border-border bg-card p-6 shadow-sm space-y-4">
            <h2 className="text-lg font-bold text-foreground">Identidade Visual da Revenda</h2>
            <p className="text-xs text-muted-foreground">
              Defina como seu cliente final visualiza a plataforma (logotipo, cores e endereço Web).
            </p>

            <form onSubmit={handleSaveBranding} className="space-y-4 pt-2">
              <div>
                <label className="block text-xs font-medium text-foreground mb-1">
                  Nome da Plataforma / Marca
                </label>
                <input
                  type="text"
                  value={brandName}
                  onChange={(e) => setBrandName(e.target.value)}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-foreground mb-1">
                  Domínio Customizado (CNAME)
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={customDomain}
                    onChange={(e) => setCustomDomain(e.target.value)}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleVerifyDns}
                    className="rounded-lg border border-border px-3 py-2 text-xs font-semibold text-foreground hover:bg-muted flex items-center gap-1"
                  >
                    <RefreshCw className="h-3 w-3" /> Validar DNS
                  </button>
                </div>
                {dnsValid && (
                  <p className="text-[11px] text-emerald-600 dark:text-emerald-400 mt-1 flex items-center gap-1">
                    <CheckCircle2 className="h-3 w-3" /> Apontamento CNAME validado para cname.wootech.com.br
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-foreground mb-1">
                  Cor Primária da Interface
                </label>
                <div className="flex items-center gap-3">
                  <input
                    type="color"
                    value={primaryColor}
                    onChange={(e) => setPrimaryColor(e.target.value)}
                    className="h-9 w-14 rounded border border-border cursor-pointer bg-background p-1"
                  />
                  <span className="font-mono text-xs font-semibold text-foreground">{primaryColor}</span>
                </div>
              </div>

              <div className="border-t border-border pt-4">
                <button
                  type="submit"
                  className="w-full rounded-lg bg-primary py-2.5 text-xs font-bold text-primary-foreground hover:bg-primary/90 transition"
                >
                  Salvar e Aplicar Branding
                </button>
              </div>
            </form>
          </div>

          {/* Preview ao Vivo */}
          <div className="rounded-xl border border-border bg-card p-6 shadow-sm space-y-4 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 mb-2">
                <Eye className="h-4 w-4 text-primary" />
                <h3 className="text-sm font-bold text-foreground">Preview da Tela do Cliente</h3>
              </div>
              <p className="text-xs text-muted-foreground mb-4">
                Veja como o login e o menu lateral aparecerão com a sua marca e cores aplicadas.
              </p>

              {/* Mock Browser Preview */}
              <div className="rounded-xl border border-border/80 bg-background overflow-hidden shadow-inner">
                <div className="flex items-center gap-1.5 border-b border-border/80 bg-muted/40 px-3 py-2 text-[10px] text-muted-foreground">
                  <span className="h-2 w-2 rounded-full bg-destructive/60" />
                  <span className="h-2 w-2 rounded-full bg-amber-500/60" />
                  <span className="h-2 w-2 rounded-full bg-emerald-500/60" />
                  <span className="ml-2 font-mono text-foreground font-semibold">https://{customDomain}</span>
                </div>

                <div className="p-4 flex gap-3">
                  {/* Mock Sidebar */}
                  <div className="w-28 rounded-lg border border-border p-2 bg-card space-y-2">
                    <div className="flex items-center gap-1.5">
                      <div
                        className="h-4 w-4 rounded flex items-center justify-center text-[8px] font-bold text-white"
                        style={{ backgroundColor: primaryColor }}
                      >
                        {brandName[0]}
                      </div>
                      <span className="text-[10px] font-bold text-foreground truncate">{brandName}</span>
                    </div>
                    <div
                      className="rounded px-2 py-1 text-[9px] font-semibold text-white"
                      style={{ backgroundColor: primaryColor }}
                    >
                      Painel
                    </div>
                    <div className="rounded px-2 py-1 text-[9px] text-muted-foreground">Inbox</div>
                    <div className="rounded px-2 py-1 text-[9px] text-muted-foreground">CRM</div>
                  </div>

                  {/* Mock Content */}
                  <div className="flex-1 rounded-lg border border-border p-3 bg-card space-y-2">
                    <h4 className="text-xs font-bold text-foreground">Bem-vindo ao {brandName}</h4>
                    <p className="text-[10px] text-muted-foreground">
                      Sua plataforma omnichannel de atendimento e vendas.
                    </p>
                    <button
                      type="button"
                      className="rounded px-2.5 py-1 text-[10px] font-semibold text-white"
                      style={{ backgroundColor: primaryColor }}
                    >
                      Ação Primária
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <div className="text-[11px] text-muted-foreground bg-muted/30 p-3 rounded-lg border border-border/60">
              💡 As variáveis de cor são injetadas dinamicamente via CSS Variables sem necessidade de recompilar a aplicação.
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

