'use client';

import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import {
  Building2,
  CalendarDays,
  CreditCard,
  FileText,
  Loader2,
  Save,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { PlatformPlanItem, ResellerItem } from './types';

const NO_PLAN_VALUE = '__none__';

const STATUS_LABELS: Record<string, string> = {
  active: 'Ativo',
  trial: 'Trial / Avaliação',
  suspended: 'Suspenso',
};

const SUBSCRIPTION_STATUS_LABELS: Record<string, string> = {
  active: 'Ativa',
  trial: 'Trial',
  past_due: 'Em atraso',
  suspended: 'Suspensa',
  canceled: 'Cancelada',
};

function addDaysToTodayIso(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
}

interface EditResellerDialogProps {
  reseller: ResellerItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  plans: PlatformPlanItem[];
  onUpdated?: () => void;
}

export function EditResellerDialog({
  reseller,
  open,
  onOpenChange,
  plans,
  onUpdated,
}: EditResellerDialogProps) {
  const [loading, setLoading] = useState(false);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [document, setDocument] = useState('');
  const [status, setStatus] = useState<'active' | 'suspended' | 'trial'>('active');
  const [planId, setPlanId] = useState(NO_PLAN_VALUE);
  const [subscriptionStatus, setSubscriptionStatus] = useState('active');
  const [subscriptionEndsAt, setSubscriptionEndsAt] = useState('');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (reseller && open) {
      setName(reseller.name);
      setSlug(reseller.slug);
      setContactEmail(reseller.contactEmail);
      setDocument(reseller.document ?? '');
      setStatus(reseller.status);
      setPlanId(reseller.planId ?? reseller.plan?.id ?? NO_PLAN_VALUE);
      setSubscriptionStatus(reseller.subscriptionStatus || 'active');
      setSubscriptionEndsAt(
        reseller.subscriptionEndsAt ? reseller.subscriptionEndsAt.slice(0, 10) : ''
      );
      setNotes(reseller.notes ?? '');
    }
  }, [reseller, open]);

  const selectedPlan = plans.find((p) => p.id === planId);
  const selectedPlanLabel =
    planId === NO_PLAN_VALUE
      ? 'Sem plano definido'
      : selectedPlan
        ? `${selectedPlan.name}${selectedPlan.limits ? ` · ${selectedPlan.limits.maxUsers} usuários` : ''}`
        : reseller?.plan?.name || 'Plano vinculado';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reseller) return;

    if (!name.trim() || !slug.trim() || !contactEmail.trim()) {
      toast.error('Preencha os campos obrigatórios (nome, slug e e-mail).');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/platform/resellers', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          resellerId: reseller.id,
          name: name.trim(),
          slug: slug.trim().toLowerCase(),
          contactEmail: contactEmail.trim().toLowerCase(),
          document: document.trim() || null,
          status,
          planId: planId === NO_PLAN_VALUE ? null : planId,
          subscriptionStatus,
          subscriptionEndsAt: subscriptionEndsAt || null,
          notes: notes.trim() || null,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Erro ao atualizar revenda.');
      }

      toast.success(`Revenda "${name.trim()}" atualizada com sucesso!`);
      onOpenChange(false);
      onUpdated?.();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Falha ao atualizar revenda.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[520px]">
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Building2 className="text-primary h-5 w-5" />
              Editar Revenda &amp; Plano
            </DialogTitle>
            <DialogDescription>
              {reseller
                ? `Atualize os dados cadastrais, plano comercial e vigência de ${reseller.name}.`
                : 'Atualize os dados da revenda selecionada.'}
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-4 overflow-y-auto py-4 sm:max-h-[min(70vh,620px)]">
            <div className="grid gap-2">
              <Label htmlFor="edit-reseller-name">Nome da Revenda *</Label>
              <Input
                id="edit-reseller-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                disabled={loading}
              />
            </div>

            <div className="grid gap-2">
              <Label htmlFor="edit-reseller-slug">
                Identificador / Slug URL *
              </Label>
              <Input
                id="edit-reseller-slug"
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                required
                disabled={loading}
              />
            </div>

            <div className="grid gap-2">
              <Label htmlFor="edit-reseller-email">
                E-mail de Contato Comercial *
              </Label>
              <Input
                id="edit-reseller-email"
                type="email"
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                required
                disabled={loading}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="grid gap-2">
                <Label htmlFor="edit-reseller-doc">CNPJ / Documento</Label>
                <Input
                  id="edit-reseller-doc"
                  placeholder="00.000.000/0001-00"
                  value={document}
                  onChange={(e) => setDocument(e.target.value)}
                  disabled={loading}
                />
              </div>

              <div className="grid gap-2">
                <Label htmlFor="edit-reseller-status">
                  Status da Organização
                </Label>
                <Select
                  value={status}
                  onValueChange={(val) => {
                    if (val === 'active' || val === 'suspended' || val === 'trial') {
                      setStatus(val);
                    }
                  }}
                  disabled={loading}
                >
                  <SelectTrigger id="edit-reseller-status" className="w-full">
                    <SelectValue>{STATUS_LABELS[status] ?? status}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="active">Ativo</SelectItem>
                    <SelectItem value="trial">Trial / Avaliação</SelectItem>
                    <SelectItem value="suspended">Suspenso</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="border-border border-t pt-4">
              <div className="text-foreground mb-3 flex items-center gap-2 text-sm font-semibold">
                <CreditCard className="text-primary h-4 w-4" />
                Plano comercial da revenda
              </div>

              <div className="grid gap-4">
                <div className="grid gap-2">
                  <Label htmlFor="edit-reseller-plan">Plano contratado</Label>
                  <Select
                    value={planId}
                    onValueChange={(val) => val && setPlanId(val)}
                    disabled={loading}
                  >
                    <SelectTrigger id="edit-reseller-plan" className="w-full">
                      <SelectValue>{selectedPlanLabel}</SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NO_PLAN_VALUE}>
                        Sem plano definido
                      </SelectItem>
                      {plans.map((plan) => (
                        <SelectItem key={plan.id} value={plan.id}>
                          {plan.name}
                          {plan.limits
                            ? ` · ${plan.limits.maxUsers} usuários`
                            : ''}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="grid gap-2">
                    <Label htmlFor="edit-reseller-subscription-status">
                      Status da assinatura
                    </Label>
                    <Select
                      value={subscriptionStatus}
                      onValueChange={(val) => val && setSubscriptionStatus(val)}
                      disabled={loading}
                    >
                      <SelectTrigger
                        id="edit-reseller-subscription-status"
                        className="w-full"
                      >
                        <SelectValue>
                          {SUBSCRIPTION_STATUS_LABELS[subscriptionStatus] ??
                            subscriptionStatus}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="active">Ativa</SelectItem>
                        <SelectItem value="trial">Trial</SelectItem>
                        <SelectItem value="past_due">Em atraso</SelectItem>
                        <SelectItem value="suspended">Suspensa</SelectItem>
                        <SelectItem value="canceled">Cancelada</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="grid gap-2">
                    <Label htmlFor="edit-reseller-expiry">Vencimento</Label>
                    <div className="relative">
                      <CalendarDays className="text-muted-foreground pointer-events-none absolute top-2.5 left-2.5 h-4 w-4" />
                      <Input
                        id="edit-reseller-expiry"
                        type="date"
                        className="pl-9"
                        value={subscriptionEndsAt}
                        onChange={(e) => setSubscriptionEndsAt(e.target.value)}
                        disabled={loading}
                      />
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-muted-foreground mr-1 text-xs">
                    Vigência rápida:
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 px-2 text-xs"
                    disabled={loading}
                    onClick={() => setSubscriptionEndsAt(addDaysToTodayIso(30))}
                  >
                    +30d
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 px-2 text-xs"
                    disabled={loading}
                    onClick={() => setSubscriptionEndsAt(addDaysToTodayIso(90))}
                  >
                    +90d
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 px-2 text-xs"
                    disabled={loading}
                    onClick={() => setSubscriptionEndsAt(addDaysToTodayIso(365))}
                  >
                    +1 ano
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="text-muted-foreground h-7 px-2 text-xs"
                    disabled={loading}
                    onClick={() => setSubscriptionEndsAt('')}
                  >
                    Limpar
                  </Button>
                </div>

                <div className="grid gap-2">
                  <Label
                    htmlFor="edit-reseller-notes"
                    className="flex items-center gap-1.5"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    Observações comerciais
                  </Label>
                  <Textarea
                    id="edit-reseller-notes"
                    placeholder="Ex.: contrato anual, condição especial ou responsável comercial"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    disabled={loading}
                    rows={3}
                  />
                </div>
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
                  Salvar Alterações
                </>
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
