"use client";

import { useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { canSupervise } from "@/lib/auth/roles";
import {
  Activity,
  AlertTriangle,
  ArrowRightLeft,
  Award,
  Bell,
  CheckCircle2,
  Clock,
  Filter,
  Headphones,
  LineChart,
  MessageSquare,
  PauseCircle,
  PhoneCall,
  PhoneForwarded,
  PlayCircle,
  Radio,
  Search,
  Shield,
  Star,
  UserCheck,
  UserX,
  Users,
} from "lucide-react";
import { toast } from "sonner";

export default function SupervisorHubPage() {
  const { accountRole } = useAuth();
  const [activeTab, setActiveTab] = useState<
    "realtime" | "queues" | "transfers" | "calls" | "team" | "dialer" | "quality" | "alerts"
  >("realtime");

  const isAuthorized = accountRole ? canSupervise(accountRole) : true;

  // Mock live agents
  const [agents, setAgents] = useState([
    { id: "1", name: "Ana Santos", status: "busy", queue: "Vendas", timeInStatus: "12m 40s", callsToday: 18 },
    { id: "2", name: "Carlos Lima", status: "available", queue: "Suporte N1", timeInStatus: "04m 15s", callsToday: 24 },
    { id: "3", name: "Mariana Costa", status: "lunch", queue: "Suporte N1", timeInStatus: "22m 10s", callsToday: 15 },
    { id: "4", name: "Lucas Rocha", status: "break", queue: "Financeiro", timeInStatus: "08m 05s", callsToday: 12 },
    { id: "5", name: "Beatriz Nogueira", status: "available", queue: "Vendas", timeInStatus: "02m 30s", callsToday: 21 },
  ]);

  // Mock queues
  const queues = [
    { name: "Comercial & Vendas", waiting: 3, oldestWait: "03m 12s", maxSLA: "10m", availableAgents: 2, status: "ok" },
    { name: "Suporte N1", waiting: 6, oldestWait: "08m 45s", maxSLA: "15m", availableAgents: 1, status: "warning" },
    { name: "Financeiro", waiting: 1, oldestWait: "01m 20s", maxSLA: "30m", availableAgents: 1, status: "ok" },
  ];

  // Mock quality evaluations
  const [evaluations, setEvaluations] = useState([
    { id: "1", contact: "Ricardo Souza", agent: "Ana Santos", date: "Hoje, 10:15", score: 5, notes: "Excelente postura e clareza na proposta." },
    { id: "2", contact: "Distribuidora Master", agent: "Lucas Rocha", date: "Ontem, 16:40", score: 4, notes: "Atendimento ágil, faltou confirmar dados cadastrais." },
  ]);

  const handleRedistribute = (agentName: string) => {
    toast.success(`Fila redistribuída com sucesso para o operador ${agentName}.`);
  };

  const handleSaveEvaluation = () => {
    toast.success("Avaliação de qualidade registrada com sucesso no histórico do atendente.");
  };

  if (!isAuthorized) {
    return (
      <div className="flex h-96 flex-col items-center justify-center p-6 text-center">
        <Shield className="h-12 w-12 text-destructive mb-3" />
        <h2 className="text-lg font-bold text-foreground">Acesso Restrito</h2>
        <p className="text-sm text-muted-foreground mt-1 max-w-md">
          Apenas Supervisores, Administradores e Mega Admins possuem permissão para acessar o Hub de Supervisão.
        </p>
      </div>
    );
  }

  return (
    <div className="flex-1 space-y-6 p-6">
      {/* Top Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              Central do Supervisor
            </h1>
            <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary">
              Operação Ao Vivo
            </span>
          </div>
          <p className="text-sm text-muted-foreground mt-0.5">
            Monitoramento de filas, controle de SLA, presença da equipe e qualidade operacional.
          </p>
        </div>

        {/* Global Live Indicator */}
        <div className="flex items-center gap-2 rounded-lg border border-border bg-card px-3.5 py-2 shadow-sm text-xs">
          <span className="relative flex h-2.5 w-2.5">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
          </span>
          <span className="font-semibold text-foreground">WebSocket Realtime Ativo</span>
        </div>
      </div>

      {/* Tabs Navigation (Cobring SU-01 to SU-09) */}
      <div className="flex items-center gap-1.5 overflow-x-auto border-b border-border pb-px">
        {[
          { key: "realtime", label: "Tempo Real (SU-01)", icon: Activity },
          { key: "queues", label: "Filas & SLA (SU-02)", icon: Clock },
          { key: "transfers", label: "Gestão Atendimentos (SU-03)", icon: ArrowRightLeft },
          { key: "calls", label: "Chamadas (SU-04)", icon: PhoneCall },
          { key: "team", label: "Equipe & Pausas (SU-05)", icon: Users },
          { key: "dialer", label: "Discadora (SU-06)", icon: Radio },
          { key: "quality", label: "Qualidade (SU-07)", icon: Award },
          { key: "alerts", label: "Alertas (SU-09)", icon: AlertTriangle },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key as any)}
              className={`flex items-center gap-2 whitespace-nowrap border-b-2 px-3.5 py-2.5 text-xs font-medium transition-colors ${
                isActive
                  ? "border-primary text-primary font-semibold"
                  : "border-transparent text-muted-foreground hover:border-border hover:text-foreground"
              }`}
            >
              <Icon className="h-4 w-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: TEMPO REAL (SU-01) */}
      {activeTab === "realtime" && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
              <div className="flex items-center justify-between text-muted-foreground">
                <span className="text-xs font-medium">Clientes na Fila</span>
                <Clock className="h-4 w-4 text-primary" />
              </div>
              <div className="mt-2 text-2xl font-bold text-foreground">10</div>
              <p className="mt-1 text-xs text-muted-foreground">Em 3 departamentos ativos</p>
            </div>

            <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
              <div className="flex items-center justify-between text-muted-foreground">
                <span className="text-xs font-medium">Atendentes Logados</span>
                <Users className="h-4 w-4 text-emerald-500" />
              </div>
              <div className="mt-2 text-2xl font-bold text-foreground">5 / 6</div>
              <p className="mt-1 text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                2 disponíveis agora
              </p>
            </div>

            <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
              <div className="flex items-center justify-between text-muted-foreground">
                <span className="text-xs font-medium">Chamadas Telefônicas</span>
                <PhoneCall className="h-4 w-4 text-primary" />
              </div>
              <div className="mt-2 text-2xl font-bold text-foreground">3</div>
              <p className="mt-1 text-xs text-muted-foreground">VoIP SIP em andamento</p>
            </div>

            <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
              <div className="flex items-center justify-between text-muted-foreground">
                <span className="text-xs font-medium">Estouros de SLA Hoje</span>
                <AlertTriangle className="h-4 w-4 text-amber-500" />
              </div>
              <div className="mt-2 text-2xl font-bold text-foreground">1</div>
              <p className="mt-1 text-xs text-muted-foreground">Suporte N1 (pico às 11h)</p>
            </div>
          </div>

          {/* Realtime Queues List */}
          <div className="rounded-xl border border-border bg-card shadow-sm overflow-hidden">
            <div className="p-5 border-b border-border">
              <h3 className="font-semibold text-foreground">Status Operacional das Filas</h3>
              <p className="text-xs text-muted-foreground">
                Visão ao vivo do tempo de espera e carga de atendimento por setor.
              </p>
            </div>
            <div className="divide-y divide-border">
              {queues.map((q) => (
                <div key={q.name} className="flex items-center justify-between p-5 hover:bg-muted/30 transition-colors">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-sm text-foreground">{q.name}</span>
                      {q.status === "warning" && (
                        <span className="rounded bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                          Atenção SLA
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-4 text-xs text-muted-foreground">
                      <span>Esperando: <strong className="text-foreground">{q.waiting} clientes</strong></span>
                      <span>Maior espera: <strong className="text-foreground">{q.oldestWait}</strong></span>
                      <span>SLA configurado: {q.maxSLA}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-4">
                    <span className="text-xs font-medium text-muted-foreground">
                      {q.availableAgents} atendente(s) livre(s)
                    </span>
                    <button
                      type="button"
                      onClick={() => toast.info(`Priorizando fila ${q.name}`)}
                      className="rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted"
                    >
                      Transbordar
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: FILAS & SLA (SU-02) */}
      {activeTab === "queues" && (
        <div className="rounded-xl border border-border bg-card p-6 shadow-sm space-y-4">
          <h2 className="text-lg font-bold text-foreground">Monitor Detalhado de Filas e SLA</h2>
          <p className="text-xs text-muted-foreground">
            Acompanhe o tempo de fila segundo a segundo e ative transbordo para evitar estouros de SLA.
          </p>

          <div className="grid gap-4 sm:grid-cols-3 pt-2">
            {queues.map((q) => (
              <div key={q.name} className="rounded-xl border border-border p-4 bg-background space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-sm text-foreground">{q.name}</span>
                  <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-bold text-primary">
                    {q.waiting} na fila
                  </span>
                </div>
                <div className="space-y-1 text-xs text-muted-foreground">
                  <div className="flex justify-between">
                    <span>Tempo Máximo Atual:</span>
                    <strong className="text-foreground">{q.oldestWait}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span>Meta de SLA:</span>
                    <span>{q.maxSLA}</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => toast.success(`Alerta de fila disparado para a equipe de ${q.name}`)}
                  className="w-full rounded-lg bg-primary/10 py-1.5 text-xs font-semibold text-primary hover:bg-primary/20 transition-colors"
                >
                  Acionar Suporte Extra
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: GESTÃO DE ATENDIMENTOS & REDISTRIBUIÇÃO (SU-03) */}
      {activeTab === "transfers" && (
        <div className="rounded-xl border border-border bg-card p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-foreground">Redistribuição Rápida de Conversas</h2>
              <p className="text-xs text-muted-foreground">
                Reatribua conversas entre operadores com preservação de todo o histórico.
              </p>
            </div>
          </div>

          <div className="space-y-3 pt-2">
            {[
              { id: "cv-1", contact: "Eduardo Silveira", currentAgent: "Lucas Rocha", dept: "Financeiro", waitTime: "14m" },
              { id: "cv-2", contact: "Auto Peças Progresso", currentAgent: "Fila Geral", dept: "Vendas", waitTime: "08m" },
              { id: "cv-3", contact: "Larissa Menezes", currentAgent: "Carlos Lima", dept: "Suporte N1", waitTime: "05m" },
            ].map((item) => (
              <div key={item.id} className="flex flex-col sm:flex-row sm:items-center justify-between rounded-lg border border-border p-4 gap-3 bg-background">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-sm text-foreground">{item.contact}</span>
                    <span className="rounded bg-muted px-2 py-0.5 text-[10px] text-muted-foreground">
                      {item.dept}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Responsável atual: <strong className="text-foreground">{item.currentAgent}</strong> • Em espera: {item.waitTime}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <select className="rounded-lg border border-border bg-card px-3 py-1.5 text-xs text-foreground focus:outline-none">
                    <option value="">Transferir para...</option>
                    <option value="1">Ana Santos (Disponível)</option>
                    <option value="2">Carlos Lima (Disponível)</option>
                    <option value="5">Beatriz Nogueira (Disponível)</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => handleRedistribute("Ana Santos")}
                    className="rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:bg-primary/90"
                  >
                    Transferir
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: CHAMADAS EM ANDAMENTO (SU-04) */}
      {activeTab === "calls" && (
        <div className="rounded-xl border border-border bg-card p-6 shadow-sm space-y-4">
          <h2 className="text-lg font-bold text-foreground">Monitor de Chamadas VoIP / SIP</h2>
          <p className="text-xs text-muted-foreground">
            Acompanhamento das ligações ativas nos ramais corporativos.
          </p>

          <div className="space-y-3 pt-2">
            {[
              { id: "call-1", agent: "Ana Santos", ext: "Ramal 101", contact: "+55 11 98877-6655", duration: "03m 42s", direction: "Receptiva" },
              { id: "call-2", agent: "Beatriz Nogueira", ext: "Ramal 105", contact: "+55 21 97766-5544", duration: "01m 15s", direction: "Ativa (Discadora)" },
            ].map((c) => (
              <div key={c.id} className="flex items-center justify-between rounded-lg border border-border p-4 bg-background">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                    <PhoneCall className="h-5 w-5 animate-pulse" />
                  </div>
                  <div>
                    <span className="font-semibold text-sm text-foreground">{c.agent} ({c.ext})</span>
                    <p className="text-xs text-muted-foreground">
                      Cliente: {c.contact} • {c.direction}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <span className="font-mono text-xs font-bold text-primary bg-primary/10 px-2.5 py-1 rounded">
                    {c.duration}
                  </span>
                  <button
                    type="button"
                    onClick={() => toast.info("Conectando ao canal de áudio em modo escuta...")}
                    className="rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted"
                  >
                    Ouvir
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 5: EQUIPE & PAUSAS (SU-05) */}
      {activeTab === "team" && (
        <div className="rounded-xl border border-border bg-card shadow-sm overflow-hidden">
          <div className="p-5 border-b border-border flex items-center justify-between">
            <div>
              <h3 className="font-semibold text-foreground">Escala e Presença da Equipe</h3>
              <p className="text-xs text-muted-foreground">
                Tempo no status atual, pausas registradas e total de chamadas hoje.
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-muted/50 text-xs font-medium text-muted-foreground border-b border-border">
                <tr>
                  <th className="px-5 py-3">Atendente</th>
                  <th className="px-5 py-3">Departamento</th>
                  <th className="px-5 py-3">Status Atual</th>
                  <th className="px-5 py-3">Tempo no Status</th>
                  <th className="px-5 py-3">Atendimentos Hoje</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {agents.map((ag) => (
                  <tr key={ag.id} className="hover:bg-muted/30 transition-colors">
                    <td className="px-5 py-3.5 font-medium text-foreground">{ag.name}</td>
                    <td className="px-5 py-3.5 text-xs text-muted-foreground">{ag.queue}</td>
                    <td className="px-5 py-3.5">
                      {ag.status === "available" && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                          🟢 Disponível
                        </span>
                      )}
                      {ag.status === "busy" && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
                          🔴 Em Chamada
                        </span>
                      )}
                      {ag.status === "lunch" && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 px-2 py-0.5 text-xs font-medium text-amber-600 dark:text-amber-400">
                          ☕ Almoço
                        </span>
                      )}
                      {ag.status === "break" && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
                          ⏸️ Pausa Rápida
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-xs font-mono text-muted-foreground">{ag.timeInStatus}</td>
                    <td className="px-5 py-3.5 font-medium text-foreground">{ag.callsToday}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 6: DISCADORA (SU-06) */}
      {activeTab === "dialer" && (
        <div className="rounded-xl border border-border bg-card p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-foreground">Acompanhamento da Discadora</h2>
              <p className="text-xs text-muted-foreground">
                Desempenho de campanhas ativas, taxa de contato efetivo e controle de pausas globais.
              </p>
            </div>
            <button
              type="button"
              onClick={() => toast.warning("Todas as campanhas da discadora foram pausadas.")}
              className="rounded-lg bg-destructive/10 px-3 py-1.5 text-xs font-semibold text-destructive hover:bg-destructive/20"
            >
              Pausa Global Imediata
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 pt-2">
            <div className="rounded-xl border border-border p-4 bg-background space-y-2">
              <div className="flex justify-between items-center">
                <span className="font-semibold text-sm text-foreground">Televendas - Black November</span>
                <span className="rounded bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                  Em Execução
                </span>
              </div>
              <p className="text-xs text-muted-foreground">
                Progresso: 340 / 500 leads discados (68%)
              </p>
              <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                <div className="h-full bg-primary rounded-full" style={{ width: "68%" }} />
              </div>
              <div className="flex justify-between text-xs text-muted-foreground pt-1">
                <span>Contatos Efetivos: 142 (41.7%)</span>
                <span>Operadores: 3</span>
              </div>
            </div>

            <div className="rounded-xl border border-border p-4 bg-background space-y-2">
              <div className="flex justify-between items-center">
                <span className="font-semibold text-sm text-foreground">Recuperação de Inadimplência</span>
                <span className="rounded bg-amber-500/10 px-2 py-0.5 text-[10px] font-bold text-amber-600 dark:text-amber-400">
                  Pausada
                </span>
              </div>
              <p className="text-xs text-muted-foreground">
                Progresso: 85 / 200 leads discados (42.5%)
              </p>
              <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                <div className="h-full bg-amber-500 rounded-full" style={{ width: "42.5%" }} />
              </div>
              <div className="flex justify-between text-xs text-muted-foreground pt-1">
                <span>Contatos Efetivos: 39 (45.8%)</span>
                <span>Operadores: 1</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 7: QUALIDADE & AUDITORIA (SU-07) */}
      {activeTab === "quality" && (
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Formulário de Auditoria Amostral */}
          <div className="rounded-xl border border-border bg-card p-6 shadow-sm space-y-4">
            <h2 className="text-lg font-bold text-foreground">Nova Avaliação de Qualidade</h2>
            <p className="text-xs text-muted-foreground">
              Avalie atendimentos gravados ou conversas finalizadas para feedback contínuo.
            </p>

            <div className="space-y-3 pt-2">
              <div>
                <label className="block text-xs font-medium text-foreground mb-1">Atendente</label>
                <select className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground focus:outline-none">
                  {agents.map((a) => (
                    <option key={a.id} value={a.id}>{a.name} ({a.queue})</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-foreground mb-1">Contato / Cliente</label>
                <input
                  type="text"
                  placeholder="Nome ou telefone do cliente avaliado"
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-foreground mb-1">Nota Geral (1 a 5 estrelas)</label>
                <div className="flex gap-2">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      className="rounded border border-border p-2 hover:bg-primary/10 text-amber-500 transition-colors"
                    >
                      <Star className="h-4 w-4 fill-amber-500" />
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-foreground mb-1">Parecer / Feedback do Supervisor</label>
                <textarea
                  rows={3}
                  placeholder="Pontos fortes e oportunidades de melhoria..."
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground focus:outline-none"
                />
              </div>

              <button
                type="button"
                onClick={handleSaveEvaluation}
                className="w-full rounded-lg bg-primary py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90 transition-colors"
              >
                Salvar Avaliação de Qualidade
              </button>
            </div>
          </div>

          {/* Histórico Recente de Avaliações */}
          <div className="rounded-xl border border-border bg-card p-6 shadow-sm space-y-4">
            <h2 className="text-lg font-bold text-foreground">Avaliações Recentes</h2>
            <p className="text-xs text-muted-foreground">
              Últimas monitorias registradas no setor.
            </p>

            <div className="space-y-3 pt-2">
              {evaluations.map((ev) => (
                <div key={ev.id} className="rounded-lg border border-border p-4 bg-background space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-sm text-foreground">{ev.agent}</span>
                    <span className="text-xs font-bold text-amber-500 flex items-center gap-0.5">
                      ★ {ev.score}.0
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Cliente: {ev.contact} • {ev.date}
                  </p>
                  <p className="text-xs text-foreground italic bg-muted/40 p-2 rounded mt-1">
                    "{ev.notes}"
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 8: ALERTAS OPERACIONAIS (SU-09) */}
      {activeTab === "alerts" && (
        <div className="rounded-xl border border-border bg-card p-6 shadow-sm space-y-4">
          <h2 className="text-lg font-bold text-foreground">Central de Alertas e Incidentes</h2>
          <p className="text-xs text-muted-foreground">
            Disparos automáticos de SLA estourado, filas em sobrecarga ou canais desconectados.
          </p>

          <div className="space-y-3 pt-2">
            {[
              {
                id: "al-1",
                type: "sla",
                title: "Tempo de Espera Crítico no Suporte N1",
                time: "Há 14 min",
                desc: "Cliente aguardando há 18 minutos na fila. SLA máximo é de 15 minutos.",
              },
              {
                id: "al-2",
                type: "team",
                title: "Capacidade Mínima de Operadores",
                time: "Há 45 min",
                desc: "Apenas 1 operador disponível para a fila de Vendas no momento.",
              },
            ].map((al) => (
              <div key={al.id} className="flex items-start gap-3 rounded-lg border border-amber-500/30 bg-amber-500/5 p-4">
                <AlertTriangle className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div className="flex-1">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-foreground">{al.title}</h3>
                    <span className="text-xs text-muted-foreground">{al.time}</span>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">{al.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
