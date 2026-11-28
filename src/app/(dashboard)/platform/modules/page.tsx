'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Check, Clock, Layers, ShieldAlert } from 'lucide-react';
import { useAuth } from '@/hooks/use-auth';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';

type Module = {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  category: string;
  isCore: boolean;
  is_core?: boolean;
};
type Plan = {
  id: string;
  code: string;
  name: string;
  plan_modules?: Array<{ module_id: string; enabled: boolean }>;
};

export default function PlatformModulesPage() {
  const { isMegaAdmin, loading: authLoading } = useAuth();
  const [loading, setLoading] = useState(true);
  const [modules, setModules] = useState<Module[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [saving, setSaving] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    const response = await fetch('/api/platform/modules', {
      cache: 'no-store',
    });
    if (response.ok) {
      const data = (await response.json()) as {
        modules?: Module[];
        plans?: Plan[];
      };
      setModules(
        (data.modules ?? []).map((item) => ({
          ...item,
          isCore: item.is_core === true || item.isCore === true,
        }))
      );
      setPlans(data.plans ?? []);
    }
    setLoading(false);
  }

  useEffect(() => {
    void load();
  }, []);

  const grouped = useMemo(
    () =>
      modules.reduce<Record<string, Module[]>>((acc, item) => {
        (acc[item.category] ??= []).push(item);
        return acc;
      }, {}),
    [modules]
  );

  async function toggle(plan: Plan, module: Module, enabled: boolean) {
    setSaving(`${plan.id}:${module.id}`);
    const response = await fetch(`/api/platform/plans/${plan.id}/modules`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ moduleId: module.id, enabled }),
    });
    if (response.ok) {
      setPlans((current) =>
        current.map((item) =>
          item.id !== plan.id
            ? item
            : {
                ...item,
                plan_modules: [
                  ...(item.plan_modules ?? []).filter(
                    (row) => row.module_id !== module.id
                  ),
                  { module_id: module.id, enabled },
                ],
              }
        )
      );
    }
    setSaving(null);
  }

  if (authLoading || loading)
    return (
      <div className="flex h-96 items-center justify-center">
        <Clock className="text-muted-foreground h-6 w-6 animate-spin" />
      </div>
    );
  if (!isMegaAdmin)
    return (
      <div className="mx-auto max-w-2xl py-16 text-center">
        <ShieldAlert className="text-destructive mx-auto mb-4 h-8 w-8" />
        <h1 className="text-2xl font-bold">Acesso Restrito ao Mega Admin</h1>
      </div>
    );

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <Link
            href="/platform/plans"
            className="text-muted-foreground mb-2 flex items-center gap-1 text-xs"
          >
            <ArrowLeft className="h-3 w-3" />
            Planos &amp; Cotas
          </Link>
          <h1 className="text-2xl font-bold">Módulos adicionais</h1>
          <p className="text-muted-foreground text-sm">
            Libere módulos complementares por plano para revendas e clientes finais.
          </p>
        </div>
        <Button variant="outline" onClick={() => void load()}>
          <Layers className="mr-2 h-4 w-4" />
          Atualizar
        </Button>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Catálogo de módulos complementares</CardTitle>
          <CardDescription>
            Cada plano libera apenas os recursos selecionados. O menu de cada cliente
            fica enxuto e mostra somente os módulos autorizados; módulos essenciais não
            podem ser desativados.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {Object.entries(grouped).map(([category, items]) => (
            <div key={category} className="space-y-3">
              <div className="flex items-center gap-2">
                <Badge variant="outline">{category}</Badge>
                <span className="text-muted-foreground text-xs">
                  {items.length} módulo(s)
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] text-sm">
                  <thead>
                    <tr className="text-muted-foreground border-b text-left text-xs">
                      <th className="p-3">Módulo</th>
                      {plans.map((plan) => (
                        <th className="p-3 text-center" key={plan.id}>
                          {plan.name}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((module) => (
                      <tr className="border-b last:border-0" key={module.id}>
                        <td className="p-3">
                          <div className="font-medium">
                            {module.name}{' '}
                            {module.isCore && (
                              <Badge className="ml-2" variant="secondary">
                                Essencial
                              </Badge>
                            )}
                          </div>
                          <div className="text-muted-foreground text-xs">
                            {module.description}
                          </div>
                        </td>
                        {plans.map((plan) => {
                          const row = plan.plan_modules?.find(
                            (item) => item.module_id === module.id
                          );
                          const enabled = row?.enabled ?? module.isCore;
                          const key = `${plan.id}:${module.id}`;
                          return (
                            <td className="p-3 text-center" key={key}>
                              <div className="flex items-center justify-center gap-2">
                                <Switch
                                  checked={enabled}
                                  disabled={module.isCore || saving === key}
                                  onCheckedChange={(value) =>
                                    void toggle(plan, module, Boolean(value))
                                  }
                                />
                                {enabled && (
                                  <Check className="h-4 w-4 text-emerald-500" />
                                )}
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
