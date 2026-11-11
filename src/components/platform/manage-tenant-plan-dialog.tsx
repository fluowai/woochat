'use client';

import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { CreditCard, Loader2, Save } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { PlatformPlanItem, TenantItem } from './types';

interface ManageTenantPlanDialogProps {
  tenant: TenantItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  plans: PlatformPlanItem[];
  onUpdated?: () => void;
}

export function ManageTenantPlanDialog({
  tenant,
  open,
  onOpenChange,
  plans,
  onUpdated,
}: ManageTenantPlanDialogProps) {
  const [loading, setLoading] = useState(false);
  const [planCode, setPlanCode] = useState(plans[0]?.code ?? 'pro');
  const [status, setStatus] = useState('active');
  const [periodDays, setPeriodDays] = useState('30');

  useEffect(() => {
    if (tenant) {
      setPlanCode(tenant.subscription?.planCode || plans[0]?.code || 'pro');
      setStatus(tenant.subscription?.status || 'active');
      setPeriodDays('30');
    }
  }, [tenant, plans]);

  const selectedPlan = plans.find((p) => p.code === planCode) ?? plans[0];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant) return;

    const activePlanCode = selectedPlan?.code || planCode;
    if (!activePlanCode) {
      toast.error('Selecione um plano.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/platform/tenants', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          accountId: tenant.id,
          planCode: activePlanCode,
          status,
          periodDays: Number(periodDays) || 30,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Erro ao atualizar plano do cliente.');
      }

      toast.success(
        `Plano "${selectedPlan?.name ?? activePlanCode}" atualizado para ${tenant.ownerName || tenant.name}!`
      );
      onOpenChange(false);
      onUpdated?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao atualizar assinatura.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[460px]">
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CreditCard className="h-5 w-5 text-primary" />
              Vender / Alterar Plano do Cliente
            </DialogTitle>
            <DialogDescription>
              {tenant
                ? `Gerenciar assinatura de ${tenant.ownerName}${tenant.ownerEmail ? ` (${tenant.ownerEmail})` : ''} — ${tenant.name}.`
                : 'Selecione o plano e a vigência para a conta.'}
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label htmlFor="manage-plan-code">Plano</Label>
              <Select
                value={selectedPlan?.code ?? planCode}
                onValueChange={(val) => {
                  if (val) setPlanCode(val);
                }}
                disabled={loading}
              >
                <SelectTrigger id="manage-plan-code" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {plans.map((p) => (
                    <SelectItem key={p.code} value={p.code}>
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {selectedPlan?.limits && (
                <p className="text-muted-foreground text-xs">
                  Limites: {selectedPlan.limits.maxUsers} usuários • {selectedPlan.limits.maxChannels} canais •{' '}
                  {selectedPlan.limits.maxContacts.toLocaleString('pt-BR')} contatos
                </p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="grid gap-2">
                <Label htmlFor="manage-plan-status">Status</Label>
                <Select
                  value={status}
                  onValueChange={(val) => {
                    if (val) setStatus(val);
                  }}
                  disabled={loading}
                >
                  <SelectTrigger id="manage-plan-status" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="active">Ativo</SelectItem>
                    <SelectItem value="trial">Trial</SelectItem>
                    <SelectItem value="past_due">Em atraso</SelectItem>
                    <SelectItem value="suspended">Suspenso</SelectItem>
                    <SelectItem value="canceled">Cancelado</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="grid gap-2">
                <Label htmlFor="manage-plan-period">Renovar Vigência</Label>
                <Select
                  value={periodDays}
                  onValueChange={(val) => {
                    if (val) setPeriodDays(val);
                  }}
                  disabled={loading}
                >
                  <SelectTrigger id="manage-plan-period" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="7">7 dias</SelectItem>
                    <SelectItem value="14">14 dias</SelectItem>
                    <SelectItem value="30">30 dias (Mensal)</SelectItem>
                    <SelectItem value="90">90 dias (Trimestral)</SelectItem>
                    <SelectItem value="180">180 dias (Semestral)</SelectItem>
                    <SelectItem value="365">365 dias (Anual)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={loading}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={loading} className="gap-2">
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Salvando...
                </>
              ) : (
                <>
                  <Save className="h-4 w-4" />
                  Salvar Plano
                </>
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

