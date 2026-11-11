'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import {
  Eye,
  EyeOff,
  Loader2,
  RefreshCw,
  Sparkles,
  UserPlus,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { PlatformPlanItem } from './types';

interface CreateDirectUserDialogProps {
  plans: PlatformPlanItem[];
  onCreated?: () => void;
  trigger?: React.ReactNode;
}

function generatePassword(length = 12): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$';
  let out = '';
  for (let i = 0; i < length; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export function CreateDirectUserDialog({
  plans,
  onCreated,
  trigger,
}: CreateDirectUserDialogProps) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [segment, setSegment] = useState('generico');
  const [planCode, setPlanCode] = useState(() => plans[0]?.code ?? 'pro');
  const [subscriptionStatus, setSubscriptionStatus] = useState<'active' | 'trial'>('active');
  const [periodDays, setPeriodDays] = useState('30');

  const selectedPlan = plans.find((p) => p.code === planCode) ?? plans[0];

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (nextOpen && !plans.some((p) => p.code === planCode) && plans[0]) {
      setPlanCode(plans[0].code);
    }
  };

  const resetForm = () => {
    setFullName('');
    setEmail('');
    setPassword('');
    setCompanyName('');
    setSegment('generico');
    setPlanCode(plans[0]?.code ?? 'pro');
    setSubscriptionStatus('active');
    setPeriodDays('30');
    setShowPassword(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !email.trim() || !password) {
      toast.error('Preencha nome completo, e-mail e senha inicial.');
      return;
    }
    if (password.length < 6) {
      toast.error('A senha inicial deve ter no mínimo 6 caracteres.');
      return;
    }

    const activePlanCode = selectedPlan?.code || planCode;
    if (!activePlanCode) {
      toast.error('Selecione um plano para o usuário.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/platform/tenants', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: fullName.trim(),
          email: email.trim().toLowerCase(),
          password,
          companyName: companyName.trim() || undefined,
          segment,
          planCode: activePlanCode,
          subscriptionStatus,
          periodDays: Number(periodDays) || 30,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Erro ao criar usuário direto.');
      }

      toast.success(
        `Usuário "${fullName.trim()}" criado com plano ${selectedPlan?.name ?? activePlanCode.toUpperCase()}!`
      );
      resetForm();
      setOpen(false);
      onCreated?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Falha ao cadastrar usuário.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      {trigger ? (
        <DialogTrigger render={trigger as React.ReactElement} />
      ) : (
        <DialogTrigger
          render={
            <Button className="gap-2 bg-primary text-primary-foreground hover:bg-primary/90">
              <UserPlus className="h-4 w-4" />
              Novo Usuário (Sem Revenda)
            </Button>
          }
        />
      )}

      <DialogContent className="sm:max-w-[540px]">
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <UserPlus className="h-5 w-5 text-primary" />
              Criar Usuário Normal & Vender Plano
            </DialogTitle>
            <DialogDescription>
              Cadastre um cliente direto (SaaS, sem vínculo com revenda) e atribua o plano comercializado com vigência imediata.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-4 py-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="grid gap-2">
                <Label htmlFor="direct-user-name">Nome do Usuário *</Label>
                <Input
                  id="direct-user-name"
                  placeholder="Ex: João Silva"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                  disabled={loading}
                />
              </div>

              <div className="grid gap-2">
                <Label htmlFor="direct-user-email">E-mail de Acesso *</Label>
                <Input
                  id="direct-user-email"
                  type="email"
                  placeholder="cliente@empresa.com.br"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  disabled={loading}
                />
              </div>
            </div>

            <div className="grid gap-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="direct-user-password">Senha Inicial *</Label>
                <button
                  type="button"
                  onClick={() => {
                    setPassword(generatePassword());
                    setShowPassword(true);
                  }}
                  disabled={loading}
                  className="text-primary hover:underline inline-flex items-center gap-1 text-xs font-medium cursor-pointer"
                >
                  <RefreshCw className="h-3 w-3" />
                  Gerar senha
                </button>
              </div>
              <div className="relative">
                <Input
                  id="direct-user-password"
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Mínimo 6 caracteres"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={6}
                  disabled={loading}
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="text-muted-foreground hover:text-foreground absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer"
                  tabIndex={-1}
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="grid gap-2">
                <Label htmlFor="direct-user-company">Nome da Empresa / Conta</Label>
                <Input
                  id="direct-user-company"
                  placeholder="Opcional (usa o nome do usuário)"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  disabled={loading}
                />
              </div>

              <div className="grid gap-2">
                <Label htmlFor="direct-user-segment">Segmento de Funil</Label>
                <Select
                  value={segment}
                  onValueChange={(val) => {
                    if (val) setSegment(val);
                  }}
                  disabled={loading}
                >
                  <SelectTrigger id="direct-user-segment" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="generico">Geral / Comercial Padrão</SelectItem>
                    <SelectItem value="imobiliarias">Imobiliária & Corretores</SelectItem>
                    <SelectItem value="servicos">Prestadores de Serviços & B2B</SelectItem>
                    <SelectItem value="home_care">Saúde & Home Care</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="border-border bg-muted/30 space-y-3 rounded-lg border p-3.5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="grid gap-1.5 sm:col-span-1">
                  <Label htmlFor="direct-user-plan">Plano Vendido *</Label>
                  <Select
                    value={selectedPlan?.code ?? planCode}
                    onValueChange={(val) => {
                      if (val) setPlanCode(val);
                    }}
                    disabled={loading}
                  >
                    <SelectTrigger id="direct-user-plan" className="w-full">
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
                </div>

                <div className="grid gap-1.5">
                  <Label htmlFor="direct-user-status">Status Inicial</Label>
                  <Select
                    value={subscriptionStatus}
                    onValueChange={(val) => {
                      if (val === 'active' || val === 'trial') {
                        setSubscriptionStatus(val);
                      }
                    }}
                    disabled={loading}
                  >
                    <SelectTrigger id="direct-user-status" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="active">Ativo (Pago)</SelectItem>
                      <SelectItem value="trial">Trial (Avaliação)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="grid gap-1.5">
                  <Label htmlFor="direct-user-period">Vigência</Label>
                  <Select
                    value={periodDays}
                    onValueChange={(val) => {
                      if (val) setPeriodDays(val);
                    }}
                    disabled={loading}
                  >
                    <SelectTrigger id="direct-user-period" className="w-full">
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

              {selectedPlan?.limits && (
                <p className="text-muted-foreground text-xs">
                  Limites do plano: <strong className="text-foreground">{selectedPlan.limits.maxUsers}</strong> usuários •{' '}
                  <strong className="text-foreground">{selectedPlan.limits.maxChannels}</strong> canais •{' '}
                  <strong className="text-foreground">{selectedPlan.limits.maxContacts.toLocaleString('pt-BR')}</strong> contatos •{' '}
                  <strong className="text-foreground">{selectedPlan.limits.maxAutomations}</strong> automações
                </p>
              )}
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
              disabled={loading}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={loading} className="gap-2">
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Criando usuário...
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  Criar Usuário & Ativar Plano
                </>
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

