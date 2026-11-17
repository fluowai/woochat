'use client';

import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import {
  Building2,
  CalendarDays,
  CreditCard,
  FileText,
  Loader2,
  Plus,
  Sparkles,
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
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { FALLBACK_PLANS, type PlatformPlanItem } from './types';

interface CreateResellerDialogProps {
  onCreated?: () => void;
  trigger?: React.ReactNode;
}

export function CreateResellerDialog({
  onCreated,
  trigger,
}: CreateResellerDialogProps) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [superAdminEmail, setSuperAdminEmail] = useState('');
  const [superAdminPassword, setSuperAdminPassword] = useState('');
  const [document, setDocument] = useState('');
  const [status, setStatus] = useState('active');
  const [plans, setPlans] = useState<PlatformPlanItem[]>(FALLBACK_PLANS);
  const [planId, setPlanId] = useState('');
  const [subscriptionStatus, setSubscriptionStatus] = useState('active');
  const [subscriptionEndsAt, setSubscriptionEndsAt] = useState('');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    fetch('/api/platform/plans')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (Array.isArray(data?.plans) && data.plans.length > 0)
          setPlans(data.plans);
      })
      .catch(() => undefined);
  }, []);

  const defaultExpiry = () => {
    const date = new Date();
    date.setDate(date.getDate() + 30);
    return date.toISOString().slice(0, 10);
  };

  const handleNameChange = (val: string) => {
    setName(val);
    if (!slug || slug === name.toLowerCase().replace(/[^a-z0-9]/g, '-')) {
      setSlug(
        val
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '')
      );
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !slug.trim() || !contactEmail.trim()) {
      toast.error('Preencha os campos obrigatórios (nome, slug e e-mail).');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/platform/resellers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          slug: slug.trim().toLowerCase(),
          contactEmail: contactEmail.trim().toLowerCase(),
          superAdminEmail: superAdminEmail.trim().toLowerCase() || undefined,
          superAdminPassword: superAdminPassword || undefined,
          document: document.trim() || undefined,
          status,
          planId: planId || undefined,
          subscriptionStatus,
          subscriptionEndsAt: subscriptionEndsAt || defaultExpiry(),
          notes: notes.trim() || undefined,
        }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(data.error || 'Erro ao cadastrar revenda parceira.');
      }

      toast.success(`Revenda parceira "${name}" criada com sucesso!`);
      setName('');
      setSlug('');
      setContactEmail('');
      setSuperAdminEmail('');
      setSuperAdminPassword('');
      setDocument('');
      setStatus('active');
      setPlanId('');
      setSubscriptionStatus('active');
      setSubscriptionEndsAt('');
      setNotes('');
      setOpen(false);
      onCreated?.();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Falha ao cadastrar revenda.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {trigger ? (
        <DialogTrigger render={trigger as React.ReactElement} />
      ) : (
        <DialogTrigger
          render={
            <Button className="bg-primary text-primary-foreground hover:bg-primary/90 gap-2">
              <Plus className="h-4 w-4" />
              Nova Revenda
            </Button>
          }
        />
      )}

      <DialogContent className="sm:max-w-[500px]">
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Building2 className="text-primary h-5 w-5" />
              Cadastrar Nova Revenda Parceira
            </DialogTitle>
            <DialogDescription>
              Crie uma organização parceira (White Label) com ambiente de gestão
              e limites independentes.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-4 overflow-y-auto py-4 sm:max-h-[min(70vh,620px)]">
            <div className="grid gap-2">
              <Label htmlFor="reseller-name">Nome da Revenda *</Label>
              <Input
                id="reseller-name"
                placeholder="Ex: Wootech Parceiro Alpha"
                value={name}
                onChange={(e) => handleNameChange(e.target.value)}
                required
                disabled={loading}
              />
            </div>

            <div className="grid gap-2">
              <Label htmlFor="reseller-slug">Identificador / Slug URL *</Label>
              <Input
                id="reseller-slug"
                placeholder="wootech-alpha"
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                required
                disabled={loading}
              />
            </div>

            <div className="grid gap-2">
              <Label htmlFor="reseller-email">
                E-mail de Contato Comercial *
              </Label>
              <Input
                id="reseller-email"
                type="email"
                placeholder="contato@parceiro.com.br"
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                required
                disabled={loading}
              />
            </div>

            <div className="grid gap-2">
              <Label htmlFor="super-admin-email">
                E-mail do Super Admin Inicial
              </Label>
              <Input
                id="super-admin-email"
                type="email"
                placeholder="admin@parceiro.com.br"
                value={superAdminEmail}
                onChange={(e) => setSuperAdminEmail(e.target.value)}
                disabled={loading}
              />
              <p className="text-muted-foreground text-xs">
                Se já estiver registrado, será vinculado imediatamente. Com uma
                senha abaixo, o acesso será criado agora.
              </p>
            </div>

            <div className="grid gap-2">
              <Label htmlFor="super-admin-password">
                Senha inicial do sistema
              </Label>
              <Input
                id="super-admin-password"
                type="password"
                autoComplete="new-password"
                minLength={6}
                placeholder="Mínimo de 6 caracteres"
                value={superAdminPassword}
                onChange={(e) => setSuperAdminPassword(e.target.value)}
                disabled={loading}
              />
              <p className="text-muted-foreground text-xs">
                Informe o e-mail acima para criar um novo usuário de acesso.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="grid gap-2">
                <Label htmlFor="reseller-doc">CNPJ / Documento</Label>
                <Input
                  id="reseller-doc"
                  placeholder="00.000.000/0001-00"
                  value={document}
                  onChange={(e) => setDocument(e.target.value)}
                  disabled={loading}
                />
              </div>

              <div className="grid gap-2">
                <Label htmlFor="reseller-status">Status Inicial</Label>
                <Select
                  value={status}
                  onValueChange={(val) => {
                    if (val) setStatus(val);
                  }}
                  disabled={loading}
                >
                  <SelectTrigger id="reseller-status">
                    <SelectValue />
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
                  <Label htmlFor="reseller-plan">Plano contratado</Label>
                  <Select
                    value={planId}
                    onValueChange={(val) => val && setPlanId(val)}
                    disabled={loading}
                  >
                    <SelectTrigger id="reseller-plan" className="w-full">
                      <SelectValue placeholder="Selecione um plano" />
                    </SelectTrigger>
                    <SelectContent>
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
                  <p className="text-muted-foreground text-xs">
                    Define os limites comerciais e operacionais da parceria.
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="grid gap-2">
                    <Label htmlFor="reseller-subscription-status">
                      Status da assinatura
                    </Label>
                    <Select
                      value={subscriptionStatus}
                      onValueChange={(val) => val && setSubscriptionStatus(val)}
                      disabled={loading}
                    >
                      <SelectTrigger
                        id="reseller-subscription-status"
                        className="w-full"
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="active">Ativa</SelectItem>
                        <SelectItem value="trial">Trial</SelectItem>
                        <SelectItem value="past_due">Em atraso</SelectItem>
                        <SelectItem value="suspended">Suspensa</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="reseller-expiry">Vencimento</Label>
                    <div className="relative">
                      <CalendarDays className="text-muted-foreground pointer-events-none absolute top-2.5 left-2.5 h-4 w-4" />
                      <Input
                        id="reseller-expiry"
                        type="date"
                        className="pl-9"
                        value={subscriptionEndsAt || defaultExpiry()}
                        onChange={(e) => setSubscriptionEndsAt(e.target.value)}
                        disabled={loading}
                      />
                    </div>
                  </div>
                </div>

                <div className="grid gap-2">
                  <Label
                    htmlFor="reseller-notes"
                    className="flex items-center gap-1.5"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    Observações comerciais
                  </Label>
                  <Textarea
                    id="reseller-notes"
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
              onClick={() => setOpen(false)}
              disabled={loading}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={loading} className="gap-2">
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Cadastrando...
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  Cadastrar Revenda
                </>
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
