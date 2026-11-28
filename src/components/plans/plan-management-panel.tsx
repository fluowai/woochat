'use client';

import { useEffect, useState, useTransition } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Users,
  Smartphone,
  BookUser,
  Zap,
  Sparkles,
  Edit2,
  Trash2,
  Plus,
  CheckCircle2,
  XCircle,
  Clock,
  Layers,
  Copy,
  ExternalLink,
} from 'lucide-react';
import { buildPlanSignupLink } from '@/lib/plans/links';

export type PlanLimitData = {
  plan_id?: string;
  max_users?: number;
  max_channels?: number;
  max_automations?: number;
  max_contacts?: number;
  max_ai_tokens_monthly?: number;
};

export type Plan = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  is_active: boolean;
  plan_limits?: PlanLimitData[] | PlanLimitData | null;
  reseller_id?: string | null;
  created_at?: string;
};

type FormState = {
  code: string;
  name: string;
  description: string;
  isActive: boolean;
  maxUsers: string;
  maxChannels: string;
  maxAutomations: string;
  maxContacts: string;
  maxAiTokensMonthly: string;
};

const defaultForm: FormState = {
  code: '',
  name: '',
  description: '',
  isActive: true,
  maxUsers: '5',
  maxChannels: '1',
  maxAutomations: '10',
  maxContacts: '1000',
  maxAiTokensMonthly: '100000',
};

interface PlanManagementPanelProps {
  onChanged?: () => void;
}

export function PlanManagementPanel({ onChanged }: PlanManagementPanelProps) {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState<FormState>(defaultForm);
  const [loading, setLoading] = useState(true);
  const [isPending, startTransition] = useTransition();
  const [resellerDomain, setResellerDomain] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    try {
      const response = await fetch('/api/plans', { cache: 'no-store' });
      if (response.ok) {
        const data = await response.json();
        setPlans(data.plans ?? []);
      } else {
        const errorData = await response.json().catch(() => ({}));
        toast.error(errorData.error ?? 'Falha ao carregar lista de planos.');
      }
    } catch {
      toast.error('Erro de conexão ao carregar planos.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    void fetch('/api/reseller/domain', { cache: 'no-store' }).then(async (response) => {
      if (!response.ok) return;
      const data = (await response.json()) as { domain?: string | null; status?: string | null };
      if (data.status === 'active') setResellerDomain(data.domain ?? null);
    }).catch(() => undefined);
  }, []);

  async function copyPlanLink(plan: Plan) {
    await navigator.clipboard.writeText(buildPlanSignupLink(plan.code, window.location.origin, resellerDomain));
    toast.success('Link do plano copiado.');
  }

  function extractLimits(plan: Plan): PlanLimitData | undefined {
    if (Array.isArray(plan.plan_limits)) {
      return plan.plan_limits[0];
    }
    return plan.plan_limits ?? undefined;
  }

  function startEdit(plan: Plan) {
    const limits = extractLimits(plan);
    setCreating(false);
    setEditingId(plan.id);
    setForm({
      code: plan.code,
      name: plan.name,
      description: plan.description ?? '',
      isActive: plan.is_active,
      maxUsers: String(limits?.max_users ?? 5),
      maxChannels: String(limits?.max_channels ?? 1),
      maxAutomations: String(limits?.max_automations ?? 10),
      maxContacts: String(limits?.max_contacts ?? 1000),
      maxAiTokensMonthly: String(limits?.max_ai_tokens_monthly ?? 100000),
    });
  }

  function startCreate() {
    setEditingId(null);
    setCreating(true);
    setForm(defaultForm);
  }

  function cancel() {
    setEditingId(null);
    setCreating(false);
    setForm(defaultForm);
  }

  async function save() {
    if (!form.name.trim()) {
      toast.error('O nome do plano é obrigatório.');
      return;
    }
    if (creating && !form.code.trim()) {
      toast.error('O código identificador do plano é obrigatório.');
      return;
    }

    startTransition(async () => {
      try {
        const isEdit = Boolean(editingId);
        const url = isEdit ? `/api/plans/${editingId}` : '/api/plans';
        const method = isEdit ? 'PATCH' : 'POST';

        const payload = {
          code: form.code.trim().toLowerCase().replace(/[^a-z0-9_-]+/g, '-'),
          name: form.name.trim(),
          description: form.description.trim(),
          isActive: form.isActive,
          maxUsers: Math.max(0, parseInt(form.maxUsers, 10) || 5),
          maxChannels: Math.max(0, parseInt(form.maxChannels, 10) || 1),
          maxAutomations: Math.max(0, parseInt(form.maxAutomations, 10) || 10),
          maxContacts: Math.max(0, parseInt(form.maxContacts, 10) || 1000),
          maxAiTokensMonthly: Math.max(0, parseInt(form.maxAiTokensMonthly, 10) || 100000),
        };

        const res = await fetch(url, {
          method,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });

        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          toast.error(errData.error ?? 'Não foi possível salvar o plano.');
          return;
        }

        toast.success(isEdit ? 'Plano atualizado com sucesso!' : 'Novo plano criado com sucesso!');
        cancel();
        await load();
        onChanged?.();
      } catch {
        toast.error('Ocorreu um erro ao comunicar com o servidor.');
      }
    });
  }

  async function deletePlan(plan: Plan) {
    const confirmed = window.confirm(
      `Deseja realmente excluir ou desativar o plano "${plan.name}" (${plan.code.toUpperCase()})?\n\n` +
        `Se já houver empresas vinculadas a este plano, ele será desativado com segurança para não corromper o histórico.`
    );
    if (!confirmed) return;

    startTransition(async () => {
      try {
        const res = await fetch(`/api/plans/${plan.id}`, { method: 'DELETE' });
        const data = await res.json().catch(() => ({}));

        if (!res.ok) {
          toast.error(data.error ?? 'Falha ao excluir o plano.');
          return;
        }

        if (data.inactivated) {
          toast.info(data.message ?? 'Plano desativado pois possui empresas vinculadas.');
        } else {
          toast.success('Plano excluído definitivamente!');
        }

        if (editingId === plan.id) cancel();
        await load();
        onChanged?.();
      } catch {
        toast.error('Erro de conexão ao tentar excluir plano.');
      }
    });
  }

  return (
    <section className="space-y-6 rounded-2xl border border-border bg-card p-6 shadow-sm">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Layers className="h-5 w-5 text-primary" />
            <h2 className="text-lg font-bold text-foreground">Planos da Revenda e Cotas</h2>
          </div>
          <p className="text-sm text-muted-foreground mt-0.5">
            Crie planos próprios para os seus clientes. Eles ficam separados dos planos oficiais da plataforma.
          </p>
        </div>
        {!creating && !editingId && (
          <Button onClick={startCreate} size="sm" className="gap-1.5 shadow-sm">
            <Plus className="h-4 w-4" />
            Criar Novo Plano
          </Button>
        )}
      </div>

      <div className="rounded-lg border border-primary/20 bg-primary/5 px-4 py-3 text-sm text-muted-foreground">
        <strong className="text-foreground">Escopo da revenda:</strong>{' '}
        alterações feitas aqui afetam somente as contas vinculadas a esta revenda. Os planos oficiais da Wootech permanecem intactos.
      </div>
      <div className="rounded-lg border border-border bg-muted/20 px-4 py-3 text-xs text-muted-foreground">
        <strong className="text-foreground">Domínio dos links:</strong>{' '}
        {resellerDomain ? <span className="font-mono text-foreground">https://{resellerDomain}</span> : 'domínio padrão da plataforma. Configure e ative o domínio white-label para trocar apenas a origem.'}
      </div>

      {/* Form (Create / Edit) */}
      {(creating || editingId) && (
        <div className="rounded-xl border border-primary/40 bg-primary/5 p-5 transition-all">
          <div className="mb-4 flex items-center justify-between border-b border-border/50 pb-3">
            <h3 className="font-semibold text-foreground flex items-center gap-2">
              {editingId ? (
                <>
                  <Edit2 className="h-4 w-4 text-primary" />
                  Editar Plano: <span className="font-mono text-primary">{form.name || form.code}</span>
                </>
              ) : (
                <>
                  <Plus className="h-4 w-4 text-primary" />
                  Novo Plano
                </>
              )}
            </h3>
            <Badge variant={form.isActive ? 'default' : 'outline'}>
              {form.isActive ? 'Plano Ativo' : 'Plano Inativo'}
            </Badge>
          </div>

          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              {creating && (
                <div>
                  <label className="text-xs font-semibold text-muted-foreground">
                    Código Identificador (slug único)
                  </label>
                  <input
                    type="text"
                    className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary font-mono"
                    placeholder="ex.: woodesk-custom, premium, vip"
                    value={form.code}
                    onChange={(e) => setForm({ ...form, code: e.target.value })}
                  />
                </div>
              )}
              <div className={creating ? '' : 'sm:col-span-2'}>
                <label className="text-xs font-semibold text-muted-foreground">
                  Nome de Exibição
                </label>
                <input
                  type="text"
                  className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                  placeholder="ex.: Woodesk Business Pro"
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
                placeholder="Breve descrição dos recursos inclusos..."
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
              />
            </div>

            <div className="flex items-center gap-2 py-1">
              <input
                type="checkbox"
                id="plan-is-active"
                className="h-4 w-4 rounded border-input text-primary focus:ring-primary"
                checked={form.isActive}
                onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
              />
              <label htmlFor="plan-is-active" className="text-sm font-medium text-foreground cursor-pointer">
                Disponível para seleção (Plano Ativo)
              </label>
            </div>

            <div className="rounded-lg border border-border/70 bg-background/50 p-4">
              <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-3">
                Cotas & Limites Operacionais
              </h4>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                <div>
                  <label className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                    <Users className="h-3 w-3 text-primary" />
                    Usuários
                  </label>
                  <input
                    type="number"
                    min="0"
                    className="mt-1 w-full rounded-md border border-input bg-background p-2 text-sm text-foreground"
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
                    className="mt-1 w-full rounded-md border border-input bg-background p-2 text-sm text-foreground"
                    value={form.maxChannels}
                    onChange={(e) => setForm({ ...form, maxChannels: e.target.value })}
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                    <BookUser className="h-3 w-3 text-blue-500" />
                    Contatos
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="500"
                    className="mt-1 w-full rounded-md border border-input bg-background p-2 text-sm text-foreground"
                    value={form.maxContacts}
                    onChange={(e) => setForm({ ...form, maxContacts: e.target.value })}
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                    <Zap className="h-3 w-3 text-amber-500" />
                    Automações
                  </label>
                  <input
                    type="number"
                    min="0"
                    className="mt-1 w-full rounded-md border border-input bg-background p-2 text-sm text-foreground"
                    value={form.maxAutomations}
                    onChange={(e) => setForm({ ...form, maxAutomations: e.target.value })}
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                    <Sparkles className="h-3 w-3 text-purple-500" />
                    Tokens IA / Mês
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="10000"
                    className="mt-1 w-full rounded-md border border-input bg-background p-2 text-sm text-foreground"
                    value={form.maxAiTokensMonthly}
                    onChange={(e) => setForm({ ...form, maxAiTokensMonthly: e.target.value })}
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <Button variant="outline" size="sm" onClick={cancel} disabled={isPending}>
                Cancelar
              </Button>
              <Button size="sm" onClick={save} disabled={isPending}>
                {isPending ? 'Salvando...' : editingId ? 'Salvar Alterações' : 'Criar Plano'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Plans List */}
      {loading ? (
        <div className="flex h-32 items-center justify-center">
          <Clock className="h-5 w-5 animate-spin text-muted-foreground" />
          <span className="ml-2 text-sm text-muted-foreground">Carregando planos...</span>
        </div>
      ) : plans.length === 0 ? (
        <div className="text-center py-8 border border-dashed rounded-xl border-border">
          <p className="text-sm text-muted-foreground">Nenhum plano encontrado no escopo atual.</p>
          <Button size="sm" variant="outline" onClick={startCreate} className="mt-3">
            <Plus className="h-4 w-4 mr-1" />
            Criar Primeiro Plano
          </Button>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {plans.map((plan) => {
            const limits = extractLimits(plan);
            const isEditing = editingId === plan.id;

            return (
              <div
                key={plan.id}
                className={`relative flex flex-col justify-between rounded-xl border p-4 transition-all bg-card ${
                  isEditing
                    ? 'border-primary ring-2 ring-primary/20'
                    : plan.is_active
                    ? 'border-border hover:border-border/80'
                    : 'border-border/50 bg-muted/20 opacity-75'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div>
                      <h4 className="font-semibold text-foreground text-sm flex items-center gap-1.5">
                        {plan.name}
                      </h4>
                      <span className="font-mono text-xs text-muted-foreground uppercase">
                        {plan.code}
                      </span>
                    </div>
                    <Badge variant={plan.is_active ? 'default' : 'outline'} className="text-[10px] px-2 py-0">
                      {plan.is_active ? (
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

                  {plan.description && (
                    <p className="text-xs text-muted-foreground line-clamp-2 mb-3">
                      {plan.description}
                    </p>
                  )}

                  <div className="grid grid-cols-2 gap-2 rounded-lg bg-muted/40 p-2.5 text-xs mb-3">
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">Usuários:</span>
                      <span className="font-bold text-foreground">{limits?.max_users ?? 5}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">WhatsApp:</span>
                      <span className="font-bold text-foreground">{limits?.max_channels ?? 1}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">Contatos:</span>
                      <span className="font-bold text-foreground">
                        {(limits?.max_contacts ?? 1000).toLocaleString()}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">Automações:</span>
                      <span className="font-bold text-foreground">{limits?.max_automations ?? 10}</span>
                    </div>
                    <div className="col-span-2 flex items-center justify-between pt-1 border-t border-border/40">
                      <span className="text-muted-foreground">Tokens IA:</span>
                      <span className="font-bold text-foreground">
                        {(limits?.max_ai_tokens_monthly ?? 100000).toLocaleString()}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-border/40">
                  <Button size="sm" variant="ghost" className="h-8 gap-1 text-xs" onClick={() => void copyPlanLink(plan)}>
                    <Copy className="h-3 w-3" /> Link
                  </Button>
                  <a href={buildPlanSignupLink(plan.code, window.location.origin, resellerDomain)} target="_blank" rel="noreferrer" className="inline-flex h-8 items-center gap-1 rounded-md border px-2.5 text-xs font-semibold hover:bg-muted">
                    <ExternalLink className="h-3 w-3" /> Abrir
                  </a>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-8 text-xs gap-1"
                    onClick={() => startEdit(plan)}
                    disabled={isPending}
                  >
                    <Edit2 className="h-3 w-3" />
                    Editar
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    className="h-8 text-xs gap-1"
                    onClick={() => deletePlan(plan)}
                    disabled={isPending}
                  >
                    <Trash2 className="h-3 w-3" />
                    Excluir
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
