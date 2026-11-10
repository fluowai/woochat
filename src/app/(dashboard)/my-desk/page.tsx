"use client";

import { useState } from "react";
import Link from "next/link";
import { useAuth } from "@/hooks/use-auth";
import {
  Calendar,
  CheckCircle2,
  Clock,
  Coffee,
  MessageSquare,
  Phone,
  PhoneCall,
  Play,
  TrendingUp,
  User,
  Users,
  AlertCircle,
  ArrowRight,
} from "lucide-react";
import { toast } from "sonner";

export default function MyDeskPage() {
  const { profile } = useAuth();
  const [operatorStatus, setOperatorStatus] = useState<
    "available" | "busy" | "lunch" | "break" | "offline"
  >("available");

  const [tasks, setTasks] = useState([
    {
      id: 1,
      contact: "Roberto Figueiredo",
      action: "Retornar ligação sobre proposta comercial",
      due: "14:30",
      type: "call",
      done: false,
    },
    {
      id: 2,
      contact: "Clínica Odonto Vida",
      action: "Enviar demonstração da integração WhatsApp",
      due: "16:00",
      type: "whatsapp",
      done: false,
    },
    {
      id: 3,
      contact: "Dra. Juliana Prado",
      action: "Confirmar agendamento de implantação",
      due: "17:15",
      type: "task",
      done: true,
    },
  ]);

  const handleStatusChange = (newStatus: any) => {
    setOperatorStatus(newStatus);
    const labels: Record<string, string> = {
      available: "Disponível para atendimento",
      busy: "Em atendimento ativo",
      lunch: "Pausa Almoço registrada",
      break: "Pausa rápida / Descanso",
      offline: "Desconectado da fila",
    };
    toast.info(`Status alterado: ${labels[newStatus]}`);
  };

  const toggleTask = (id: number) => {
    setTasks((prev) =>
      prev.map((t) => (t.id === id ? { ...t, done: !t.done } : t))
    );
  };

  return (
    <div className="flex-1 space-y-6 p-6">
      {/* Welcome & Status Bar */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-border bg-card p-5 shadow-sm">
        <div className="flex items-center gap-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary font-bold text-lg">
            {profile?.full_name ? profile.full_name[0] : "A"}
          </div>
          <div>
            <h1 className="text-xl font-bold text-foreground">
              Olá, {profile?.full_name || "Atendente"}!
            </h1>
            <p className="text-xs text-muted-foreground">
              Sua central de atendimento diário, tarefas e controle de produtividade.
            </p>
          </div>
        </div>

        {/* Status Selector */}
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-muted-foreground">Meu Status:</span>
          <select
            value={operatorStatus}
            onChange={(e) => handleStatusChange(e.target.value)}
            className="rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-semibold text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
          >
            <option value="available">🟢 Disponível</option>
            <option value="busy">🔴 Em Atendimento</option>
            <option value="lunch">☕ Pausa Almoço</option>
            <option value="break">⏸️ Pausa Rápida</option>
            <option value="offline">⚪ Offline</option>
          </select>
        </div>
      </div>

      {/* KPI Cards do Dia */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-xs font-medium">Conversas em Aberto</span>
            <MessageSquare className="h-4 w-4 text-primary" />
          </div>
          <div className="mt-2 text-2xl font-bold text-foreground">6</div>
          <p className="mt-1 text-xs text-muted-foreground">Atribuídas diretamente a você</p>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-xs font-medium">Atendimentos Hoje</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
          </div>
          <div className="mt-2 text-2xl font-bold text-foreground">23</div>
          <p className="mt-1 text-xs text-emerald-600 dark:text-emerald-400 font-medium">
            Meta diária: 25 (92%)
          </p>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-xs font-medium">Meu TMA Médio</span>
            <Clock className="h-4 w-4 text-primary" />
          </div>
          <div className="mt-2 text-2xl font-bold text-foreground">3m 48s</div>
          <p className="mt-1 text-xs text-muted-foreground">Dentro do padrão do setor</p>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-xs font-medium">Chamadas Realizadas</span>
            <PhoneCall className="h-4 w-4 text-primary" />
          </div>
          <div className="mt-2 text-2xl font-bold text-foreground">14</div>
          <p className="mt-1 text-xs text-muted-foreground">Via softphone & discadora</p>
        </div>
      </div>

      {/* Main Grid: Inbox Rápido & Tarefas */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Atendimentos Prioritários */}
        <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-semibold text-foreground">Minhas Conversas Ativas</h2>
              <p className="text-xs text-muted-foreground">
                Clientes aguardando sua resposta na fila individual.
              </p>
            </div>
            <Link
              href="/inbox"
              className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
            >
              Abrir Inbox <ArrowRight className="h-3 w-3" />
            </Link>
          </div>

          <div className="space-y-3">
            {[
              {
                id: "c1",
                name: "Marcos Vinicius",
                phone: "+55 11 98765-4321",
                lastMsg: "Gostaria de fechar o plano empresarial para 5 usuários.",
                time: "Há 4 min",
                unread: true,
              },
              {
                id: "c2",
                name: "Distribuidora Beta",
                phone: "+55 21 99887-1122",
                lastMsg: "Pode me enviar a segunda via do boleto por favor?",
                time: "Há 12 min",
                unread: false,
              },
              {
                id: "c3",
                name: "Dra. Camila Lins",
                phone: "+55 31 97654-3210",
                lastMsg: "Perfeito, vou testar o softphone agora mesmo.",
                time: "Há 25 min",
                unread: false,
              },
            ].map((c) => (
              <Link
                key={c.id}
                href="/inbox"
                className="flex items-start justify-between rounded-lg border border-border p-3 hover:bg-muted/40 transition-colors"
              >
                <div className="flex items-start gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/10 text-primary font-semibold text-xs">
                    {c.name[0]}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-sm text-foreground">{c.name}</span>
                      {c.unread && (
                        <span className="h-2 w-2 rounded-full bg-primary" />
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground line-clamp-1 mt-0.5">
                      {c.lastMsg}
                    </p>
                  </div>
                </div>
                <span className="text-[11px] text-muted-foreground">{c.time}</span>
              </Link>
            ))}
          </div>
        </div>

        {/* Tarefas e Agendamentos */}
        <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-semibold text-foreground">Agenda de Retornos & Tarefas</h2>
              <p className="text-xs text-muted-foreground">
                Lembretes agendados para hoje.
              </p>
            </div>
            <span className="text-xs font-semibold text-muted-foreground">
              {tasks.filter((t) => t.done).length}/{tasks.length} concluídas
            </span>
          </div>

          <div className="space-y-3">
            {tasks.map((task) => (
              <div
                key={task.id}
                onClick={() => toggleTask(task.id)}
                className={`flex items-start justify-between rounded-lg border p-3 cursor-pointer transition-colors ${
                  task.done
                    ? "border-border/60 bg-muted/20 opacity-70"
                    : "border-border hover:bg-muted/40"
                }`}
              >
                <div className="flex items-start gap-3">
                  <input
                    type="checkbox"
                    checked={task.done}
                    onChange={() => toggleTask(task.id)}
                    className="mt-1 h-4 w-4 rounded border-border text-primary focus:ring-primary/20"
                  />
                  <div>
                    <span
                      className={`text-sm font-medium text-foreground ${
                        task.done ? "line-through text-muted-foreground" : ""
                      }`}
                    >
                      {task.contact}
                    </span>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {task.action}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 text-xs font-medium text-primary bg-primary/10 px-2 py-0.5 rounded">
                  <Clock className="h-3 w-3" />
                  {task.due}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
