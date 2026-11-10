"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { canEditSettings } from "@/lib/auth/roles";
import {
  Building2,
  Clock,
  Plus,
  Search,
  Shield,
  Trash2,
  Users,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
} from "lucide-react";
import { toast } from "sonner";
import type { Department } from "@/types";

export default function DepartmentsPage() {
  const { accountRole, account } = useAuth();
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Form state
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [routingStrategy, setRoutingStrategy] = useState<
    "round_robin" | "least_active" | "manual" | "broadcast"
  >("round_robin");
  const [slaMinutes, setSlaMinutes] = useState(15);
  const [submitting, setSubmitting] = useState(false);

  const canEdit = accountRole ? canEditSettings(accountRole) : false;

  useEffect(() => {
    // Initial load / fetch from API or mock if backend tables just created
    async function loadDepartments() {
      try {
        setLoading(true);
        // Fallback default state or api call
        const mockDefaults: Department[] = [
          {
            id: "dept-1",
            account_id: account?.id || "acc-1",
            name: "Atendimento & Suporte",
            description: "Triagem inicial de clientes e resolução de dúvidas técnicas",
            routing_strategy: "round_robin",
            sla_minutes: 15,
            is_active: true,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          },
          {
            id: "dept-2",
            account_id: account?.id || "acc-1",
            name: "Comercial & Vendas",
            description: "Qualificação de leads e fechamento de propostas",
            routing_strategy: "least_active",
            sla_minutes: 10,
            is_active: true,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          },
          {
            id: "dept-3",
            account_id: account?.id || "acc-1",
            name: "Financeiro & Faturamento",
            description: "Boletos, notas fiscais e cancelamentos",
            routing_strategy: "manual",
            sla_minutes: 30,
            is_active: true,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          },
        ];
        setDepartments(mockDefaults);
      } catch (err) {
        toast.error("Erro ao carregar departamentos.");
      } finally {
        setLoading(false);
      }
    }
    loadDepartments();
  }, [account?.id]);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error("O nome do departamento é obrigatório.");
      return;
    }

    setSubmitting(true);
    const newDept: Department = {
      id: `dept-${Date.now()}`,
      account_id: account?.id || "acc-1",
      name: name.trim(),
      description: description.trim() || null,
      routing_strategy: routingStrategy,
      sla_minutes: Number(slaMinutes) || 15,
      is_active: true,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    setDepartments((prev) => [newDept, ...prev]);
    setIsModalOpen(false);
    setName("");
    setDescription("");
    setSlaMinutes(15);
    setSubmitting(false);
    toast.success("Departamento cadastrado com sucesso!");
  };

  const handleDelete = (id: string) => {
    if (!confirm("Tem certeza que deseja remover este departamento?")) return;
    setDepartments((prev) => prev.filter((d) => d.id !== id));
    toast.success("Departamento removido.");
  };

  const filtered = departments.filter((d) =>
    d.name.toLowerCase().includes(search.toLowerCase()) ||
    (d.description && d.description.toLowerCase().includes(search.toLowerCase()))
  );

  return (
    <div className="flex-1 space-y-6 p-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Departamentos & Filas
          </h1>
          <p className="text-sm text-muted-foreground">
            Configure setores operacionais, regras de distribuição e metas de SLA de atendimento.
          </p>
        </div>
        {canEdit && (
          <button
            type="button"
            onClick={() => setIsModalOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground shadow hover:bg-primary/90 transition-colors"
          >
            <Plus className="h-4 w-4" />
            Novo Departamento
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="flex items-center gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="text"
            placeholder="Buscar por nome ou descrição..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-lg border border-border bg-card pl-9 pr-4 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
          />
        </div>
      </div>

      {/* Grid */}
      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-48 rounded-xl border border-border bg-card p-5 animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-card p-12 text-center">
          <Building2 className="h-12 w-12 text-muted-foreground/60 mb-3" />
          <h3 className="text-base font-semibold text-foreground">Nenhum departamento encontrado</h3>
          <p className="text-sm text-muted-foreground mt-1 max-w-sm">
            {search ? "Nenhum resultado corresponde à sua busca." : "Crie seu primeiro departamento para estruturar as filas."}
          </p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((dept) => (
            <div
              key={dept.id}
              className="flex flex-col justify-between rounded-xl border border-border bg-card p-5 shadow-sm transition hover:shadow-md"
            >
              <div>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                      <Building2 className="h-4 w-4" />
                    </span>
                    <h3 className="font-semibold text-foreground">{dept.name}</h3>
                  </div>
                  {dept.is_active ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                      <CheckCircle2 className="h-3 w-3" /> Ativo
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
                      Inativo
                    </span>
                  )}
                </div>

                <p className="mt-3 text-xs text-muted-foreground line-clamp-2">
                  {dept.description || "Sem descrição informada."}
                </p>

                <div className="mt-4 space-y-2 border-t border-border pt-3 text-xs">
                  <div className="flex items-center justify-between text-muted-foreground">
                    <span className="flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5" /> SLA de Resposta:
                    </span>
                    <span className="font-medium text-foreground">{dept.sla_minutes} min</span>
                  </div>
                  <div className="flex items-center justify-between text-muted-foreground">
                    <span className="flex items-center gap-1.5">
                      <Users className="h-3.5 w-3.5" /> Distribuição:
                    </span>
                    <span className="font-medium text-foreground capitalize">
                      {dept.routing_strategy.replace("_", " ")}
                    </span>
                  </div>
                </div>
              </div>

              {canEdit && (
                <div className="mt-4 flex items-center justify-end gap-2 border-t border-border pt-3">
                  <button
                    type="button"
                    onClick={() => handleDelete(dept.id)}
                    className="rounded p-1.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive transition-colors"
                    title="Excluir departamento"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Modal Criar Departamento */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-xl border border-border bg-card p-6 shadow-xl">
            <h2 className="text-lg font-bold text-foreground">Novo Departamento</h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Defina as regras de atendimento e triagem do setor.
            </p>

            <form onSubmit={handleCreate} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-foreground mb-1">
                  Nome do Departamento *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Vendas Internas"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-foreground mb-1">
                  Descrição
                </label>
                <textarea
                  rows={2}
                  placeholder="Atividades e escopo do departamento..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-foreground mb-1">
                    Estratégia de Roteamento
                  </label>
                  <select
                    value={routingStrategy}
                    onChange={(e) => setRoutingStrategy(e.target.value as any)}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
                  >
                    <option value="round_robin">Round-Robin (Revezamento)</option>
                    <option value="least_active">Menos Ocupado</option>
                    <option value="manual">Triagem Manual</option>
                    <option value="broadcast">Disparo para Todos</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-foreground mb-1">
                    Meta de SLA (Minutos)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={1440}
                    value={slaMinutes}
                    onChange={(e) => setSlaMinutes(Number(e.target.value))}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
                  />
                </div>
              </div>

              <div className="mt-6 flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="rounded-lg border border-border px-4 py-2 text-sm font-medium text-foreground hover:bg-muted"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
                >
                  {submitting ? "Salvando..." : "Criar Departamento"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
