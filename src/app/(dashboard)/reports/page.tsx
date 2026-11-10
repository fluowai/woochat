"use client";

import { useState } from "react";
import {
  BarChart3,
  Calendar,
  Clock,
  Download,
  Filter,
  MessageSquare,
  PhoneCall,
  Sparkles,
  TrendingUp,
  Users,
  CheckCircle2,
  AlertTriangle,
} from "lucide-react";
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";
import { toast } from "sonner";

const mockVolumeData = [
  { day: "Seg", mensagens: 240, chamadas: 45, resolvidas: 220 },
  { day: "Ter", mensagens: 310, chamadas: 52, resolvidas: 295 },
  { day: "Qua", mensagens: 280, chamadas: 38, resolvidas: 260 },
  { day: "Qui", mensagens: 390, chamadas: 65, resolvidas: 370 },
  { day: "Sex", mensagens: 420, chamadas: 70, resolvidas: 400 },
  { day: "Sáb", mensagens: 150, chamadas: 20, resolvidas: 140 },
  { day: "Dom", mensagens: 80, chamadas: 10, resolvidas: 75 },
];

const mockAgentPerformance = [
  { nome: "Ana Santos", atendimentos: 142, tma: "4m 12s", sla: "98%", csat: "4.9" },
  { nome: "Carlos Lima", atendimentos: 128, tma: "5m 45s", sla: "94%", csat: "4.7" },
  { nome: "Mariana Costa", atendimentos: 156, tma: "3m 50s", sla: "99%", csat: "5.0" },
  { nome: "Lucas Rocha", atendimentos: 98, tma: "6m 10s", sla: "91%", csat: "4.5" },
];

export default function ReportsPage() {
  const [period, setPeriod] = useState("7d");
  const [dept, setDept] = useState("all");

  const handleExport = () => {
    toast.success("Relatório analítico exportado com sucesso (CSV).");
  };

  return (
    <div className="flex-1 space-y-6 p-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Relatórios & Indicadores
          </h1>
          <p className="text-sm text-muted-foreground">
            Métricas de desempenho de atendimento, cumprimento de SLA, telefonia e IA.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <select
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
            className="rounded-lg border border-border bg-card px-3 py-2 text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
          >
            <option value="today">Hoje</option>
            <option value="7d">Últimos 7 dias</option>
            <option value="30d">Últimos 30 dias</option>
            <option value="month">Este Mês</option>
          </select>

          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-xs font-medium text-foreground hover:bg-muted transition-colors shadow-sm"
          >
            <Download className="h-4 w-4" />
            Exportar CSV
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-xs font-medium">Tempo Médio de Espera (TME)</span>
            <Clock className="h-4 w-4 text-primary" />
          </div>
          <div className="mt-2 text-2xl font-bold text-foreground">1m 18s</div>
          <div className="mt-1 flex items-center gap-1 text-xs text-emerald-600 dark:text-emerald-400 font-medium">
            <TrendingUp className="h-3.5 w-3.5" /> -18% vs período anterior
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-xs font-medium">Tempo Médio Atendimento (TMA)</span>
            <MessageSquare className="h-4 w-4 text-primary" />
          </div>
          <div className="mt-2 text-2xl font-bold text-foreground">4m 35s</div>
          <div className="mt-1 flex items-center gap-1 text-xs text-emerald-600 dark:text-emerald-400 font-medium">
            <TrendingUp className="h-3.5 w-3.5" /> Dentro da meta planejada
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-xs font-medium">Cumprimento de SLA</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
          </div>
          <div className="mt-2 text-2xl font-bold text-foreground">96.4%</div>
          <div className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
            Meta corporativa: ≥ 95%
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-xs font-medium">Resolução por IA / Bot</span>
            <Sparkles className="h-4 w-4 text-primary" />
          </div>
          <div className="mt-2 text-2xl font-bold text-foreground">38.2%</div>
          <div className="mt-1 flex items-center gap-1 text-xs text-emerald-600 dark:text-emerald-400 font-medium">
            +5.4% de desoneração da equipe
          </div>
        </div>
      </div>

      {/* Main Charts */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 rounded-xl border border-border bg-card p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-semibold text-foreground">Volume de Atendimentos</h3>
              <p className="text-xs text-muted-foreground">
                Mensagens recebidas, ligações e conversas finalizadas.
              </p>
            </div>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={mockVolumeData}>
                <defs>
                  <linearGradient id="colorMsg" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#1748C8" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#1748C8" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="colorCall" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#12B76A" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#12B76A" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(0,0,0,0.06)" />
                <XAxis dataKey="day" stroke="currentColor" className="text-xs text-muted-foreground" />
                <YAxis stroke="currentColor" className="text-xs text-muted-foreground" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#FFFFFF",
                    borderColor: "#E4E7EC",
                    borderRadius: "0.5rem",
                    fontSize: "12px",
                  }}
                />
                <Legend wrapperStyle={{ fontSize: "12px" }} />
                <Area
                  type="monotone"
                  dataKey="mensagens"
                  name="Mensagens WhatsApp"
                  stroke="#1748C8"
                  fillOpacity={1}
                  fill="url(#colorMsg)"
                  strokeWidth={2}
                />
                <Area
                  type="monotone"
                  dataKey="chamadas"
                  name="Chamadas VoIP"
                  stroke="#12B76A"
                  fillOpacity={1}
                  fill="url(#colorCall)"
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Breakdown Card */}
        <div className="rounded-xl border border-border bg-card p-5 shadow-sm flex flex-col justify-between">
          <div>
            <h3 className="font-semibold text-foreground">Distribuição por Canal</h3>
            <p className="text-xs text-muted-foreground mb-4">
              Canais mais utilizados pelos clientes no período.
            </p>

            <div className="space-y-4">
              <div>
                <div className="flex justify-between text-xs font-medium mb-1">
                  <span className="text-foreground">WhatsApp Oficial (Meta)</span>
                  <span className="text-muted-foreground">72%</span>
                </div>
                <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                  <div className="h-full bg-primary rounded-full" style={{ width: "72%" }} />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs font-medium mb-1">
                  <span className="text-foreground">Telefonia SIP / PBX</span>
                  <span className="text-muted-foreground">18%</span>
                </div>
                <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                  <div className="h-full bg-emerald-500 rounded-full" style={{ width: "18%" }} />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs font-medium mb-1">
                  <span className="text-foreground">WhatsApp Conector (Whatsmeow)</span>
                  <span className="text-muted-foreground">10%</span>
                </div>
                <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                  <div className="h-full bg-amber-500 rounded-full" style={{ width: "10%" }} />
                </div>
              </div>
            </div>
          </div>

          <div className="mt-6 rounded-lg bg-primary/5 p-4 border border-primary/10">
            <div className="flex items-center gap-2 text-primary font-semibold text-xs">
              <Sparkles className="h-4 w-4" /> Eficiência Operacional
            </div>
            <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
              O tempo médio de primeira resposta caiu em 24% após a ativação dos Agentes de IA nos departamentos de Suporte.
            </p>
          </div>
        </div>
      </div>

      {/* Agents Roster Performance */}
      <div className="rounded-xl border border-border bg-card shadow-sm overflow-hidden">
        <div className="p-5 border-b border-border">
          <h3 className="font-semibold text-foreground">Produtividade por Atendente</h3>
          <p className="text-xs text-muted-foreground">
            Acompanhamento individual de conversas concluídas, TMA e satisfação.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-muted/50 text-xs font-medium text-muted-foreground border-b border-border">
              <tr>
                <th className="px-5 py-3">Atendente</th>
                <th className="px-5 py-3">Atendimentos</th>
                <th className="px-5 py-3">Tempo Médio (TMA)</th>
                <th className="px-5 py-3">SLA Atingido</th>
                <th className="px-5 py-3">Avaliação (CSAT)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {mockAgentPerformance.map((ag) => (
                <tr key={ag.nome} className="hover:bg-muted/30 transition-colors">
                  <td className="px-5 py-3.5 font-medium text-foreground">{ag.nome}</td>
                  <td className="px-5 py-3.5 text-foreground">{ag.atendimentos}</td>
                  <td className="px-5 py-3.5 text-muted-foreground">{ag.tma}</td>
                  <td className="px-5 py-3.5">
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                      {ag.sla}
                    </span>
                  </td>
                  <td className="px-5 py-3.5 font-semibold text-foreground">★ {ag.csat}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
