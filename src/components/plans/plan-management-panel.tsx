'use client';

import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';

type Plan = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  is_active: boolean;
  plan_limits?: Array<Record<string, number>> | Record<string, number> | null;
  reseller_id?: string | null;
};

type Form = {
  code: string;
  name: string;
  description: string;
  maxUsers: string;
  maxChannels: string;
  maxAutomations: string;
  maxContacts: string;
  maxAiTokensMonthly: string;
};

const emptyForm: Form = {
  code: '',
  name: '', description: '', maxUsers: '5', maxChannels: '1',
  maxAutomations: '10', maxContacts: '1000', maxAiTokensMonthly: '100000',
};

export function PlanManagementPanel() {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [editing, setEditing] = useState<string | null>(null);
  const [form, setForm] = useState<Form>(emptyForm);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);

  async function load() {
    const response = await fetch('/api/plans', { cache: 'no-store' });
    if (response.ok) setPlans((await response.json()).plans ?? []);
    setLoading(false);
  }

  useEffect(() => { void load(); }, []);

  function startEdit(plan: Plan) {
    const limits = Array.isArray(plan.plan_limits) ? plan.plan_limits[0] : plan.plan_limits;
    setEditing(plan.id);
    setForm({
      code: plan.code,
      name: plan.name,
      description: plan.description ?? '',
      maxUsers: String(limits?.max_users ?? 5),
      maxChannels: String(limits?.max_channels ?? 1),
      maxAutomations: String(limits?.max_automations ?? 10),
      maxContacts: String(limits?.max_contacts ?? 1000),
      maxAiTokensMonthly: String(limits?.max_ai_tokens_monthly ?? 100000),
    });
  }

  async function save() {
    const response = await fetch(editing ? `/api/plans/${editing}` : '/api/plans', {
      method: editing ? 'PATCH' : 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...form, isActive: true, ...Object.fromEntries(
        ['maxUsers', 'maxChannels', 'maxAutomations', 'maxContacts', 'maxAiTokensMonthly']
          .map((key) => [key, Number(form[key as keyof Form])]),
      ) }),
    });
    if (!response.ok) {
      toast.error((await response.json()).error ?? 'Não foi possível salvar o plano.');
      return;
    }
    toast.success(editing ? 'Plano atualizado.' : 'Plano criado.');
    setEditing(null);
    setCreating(false);
    await load();
  }

  if (loading) return <p className="text-sm text-muted-foreground">Carregando planos...</p>;
  return (
    <section className="space-y-4 rounded-xl border border-border bg-card p-5">
      <div>
        <h2 className="text-lg font-semibold">Editar planos e cotas</h2>
        <div className="flex items-center justify-between gap-3"><p className="text-sm text-muted-foreground">Edite todas as cotas, incluindo o número de instâncias WhatsApp.</p><Button size="sm" onClick={() => { setCreating(true); setEditing(null); setForm(emptyForm); }}>Criar plano</Button></div>
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        {creating && <div className="rounded-lg border border-primary p-4"><div className="space-y-2"><input className="w-full rounded border p-2 text-sm" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} placeholder="Código (ex.: premium)" /><input className="w-full rounded border p-2 text-sm" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Nome" /><textarea className="w-full rounded border p-2 text-sm" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Descrição" /><div className="grid grid-cols-2 gap-2">{([['maxUsers', 'Usuários'], ['maxChannels', 'Instâncias WhatsApp'], ['maxContacts', 'Contatos'], ['maxAutomations', 'Automações'], ['maxAiTokensMonthly', 'Tokens IA']] as const).map(([key, label]) => <label key={key} className="text-xs text-muted-foreground">{label}<input type="number" min="0" className="mt-1 w-full rounded border p-2 text-sm text-foreground" value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} /></label>)}</div><div className="flex gap-2"><Button size="sm" onClick={save}>Criar</Button><Button size="sm" variant="outline" onClick={() => setCreating(false)}>Cancelar</Button></div></div></div>}
        {plans.map((plan) => (
          <div key={plan.id} className="rounded-lg border border-border p-4">
            {editing === plan.id ? (
              <div className="space-y-2">
                <input className="w-full rounded border p-2 text-sm" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Nome" />
                <textarea className="w-full rounded border p-2 text-sm" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Descrição" />
                <div className="grid grid-cols-2 gap-2">
                  {([['maxUsers', 'Usuários'], ['maxChannels', 'Canais'], ['maxContacts', 'Contatos'], ['maxAutomations', 'Automações'], ['maxAiTokensMonthly', 'Tokens IA']] as const).map(([key, label]) => (
                    <label key={key} className="text-xs text-muted-foreground">{label}<input type="number" min="0" className="mt-1 w-full rounded border p-2 text-sm text-foreground" value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} /></label>
                  ))}
                </div>
                <div className="flex gap-2"><Button size="sm" onClick={save}>Salvar</Button><Button size="sm" variant="outline" onClick={() => setEditing(null)}>Cancelar</Button></div>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-3"><div><p className="font-semibold">{plan.name}</p><p className="text-xs text-muted-foreground">{plan.code}</p></div><Button size="sm" variant="outline" onClick={() => startEdit(plan)}>Editar</Button></div>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
