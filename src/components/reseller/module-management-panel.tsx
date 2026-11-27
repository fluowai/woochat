'use client';

import { useEffect, useMemo, useState } from 'react';
import { Check, Layers3, Lock, Save } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { DEFAULT_MODULE_CATALOG, type ModuleCode } from '@/lib/saas/modules';

type Plan = { id: string; name: string; code: string };
type ModuleState = { code: ModuleCode; enabled: boolean; isCore: boolean };

export function ModuleManagementPanel() {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [selectedPlan, setSelectedPlan] = useState('');
  const [modules, setModules] = useState<ModuleState[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  async function load(planId?: string) {
    setLoading(true);
    try {
      const query = planId ? `?planId=${encodeURIComponent(planId)}` : '';
      const response = await fetch(`/api/reseller/modules${query}`, { cache: 'no-store' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? 'Não foi possível carregar os módulos.');
      setPlans(data.plans ?? []);
      const nextPlan = planId ?? data.plans?.[0]?.id ?? '';
      setSelectedPlan(nextPlan);
      setModules(data.modules ?? []);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Erro ao carregar módulos.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  const groups = useMemo(() => {
    return Array.from(new Set(DEFAULT_MODULE_CATALOG.map((module) => module.category)));
  }, []);

  function toggle(code: ModuleCode) {
    setModules((current) => current.map((module) =>
      module.code === code && !module.isCore ? { ...module, enabled: !module.enabled } : module,
    ));
  }

  async function save() {
    setSaving(true);
    try {
      const response = await fetch('/api/reseller/modules', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ planId: selectedPlan, modules: modules.map(({ code, enabled }) => ({ code, enabled })) }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? 'Não foi possível salvar os módulos.');
      toast.success('Módulos do plano atualizados.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Erro ao salvar módulos.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card className="border-border bg-card">
      <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex items-center gap-2"><Layers3 className="size-5 text-primary" /><CardTitle>Módulos disponíveis</CardTitle></div>
          <CardDescription className="mt-1">Libere funcionalidades por plano. O dono da revenda é o único responsável por esta configuração.</CardDescription>
        </div>
        <div className="flex items-center gap-2">
          <select aria-label="Plano da revenda" value={selectedPlan} onChange={(event) => { setSelectedPlan(event.target.value); void load(event.target.value); }} className="h-9 rounded-md border bg-background px-3 text-sm">
            {plans.length === 0 && <option value="">Nenhum plano criado</option>}
            {plans.map((plan) => <option key={plan.id} value={plan.id}>{plan.name}</option>)}
          </select>
          <Button onClick={save} disabled={saving || loading || !selectedPlan} size="sm" className="gap-2"><Save className="size-4" />Salvar</Button>
        </div>
      </CardHeader>
      <CardContent>
        {loading ? <p className="py-10 text-center text-sm text-muted-foreground">Carregando catálogo…</p> : plans.length === 0 ? <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">Crie um plano em “Planos e funções” para começar a liberar módulos.</div> : <div className="space-y-6">
          {groups.map((group) => <section key={group}><div className="mb-3 flex items-center justify-between"><h3 className="text-sm font-semibold capitalize">{group === 'core' ? 'Núcleo' : group}</h3><span className="text-xs text-muted-foreground">{DEFAULT_MODULE_CATALOG.filter((item) => item.category === group).length} módulos</span></div><div className="grid gap-3 md:grid-cols-2">
            {DEFAULT_MODULE_CATALOG.filter((item) => item.category === group).map((item) => { const state = modules.find((module) => module.code === item.code); const enabled = state?.enabled ?? false; const locked = item.isCore; return <button key={item.code} type="button" onClick={() => toggle(item.code)} className={`flex items-start justify-between rounded-lg border p-4 text-left transition-colors ${enabled ? 'border-primary/40 bg-primary/5' : 'border-border bg-background/40'} ${locked ? 'cursor-default' : 'hover:border-primary/40'}`}><span><span className="flex items-center gap-2 font-medium">{item.name}{locked && <Lock className="size-3.5 text-muted-foreground" />}</span><span className="mt-1 block text-xs text-muted-foreground">{item.description}</span></span><span className={`mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border ${enabled ? 'border-primary bg-primary text-primary-foreground' : 'border-border'}`}>{enabled && <Check className="size-4" />}</span></button>; })}
          </div></section>)}
          <div className="flex items-center gap-2 rounded-lg border border-amber-500/20 bg-amber-500/5 p-3 text-xs text-muted-foreground"><Badge variant="outline" className="border-amber-500/30 text-amber-600">Dono da revenda</Badge> Esta regra vale para novos clientes vinculados ao plano selecionado. O bloqueio de acesso continua sendo validado no servidor.</div>
        </div>}
      </CardContent>
    </Card>
  );
}
