'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { Building2, Loader2, Plus, Sparkles } from 'lucide-react';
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

interface CreateResellerDialogProps {
  onCreated?: () => void;
  trigger?: React.ReactNode;
}

export function CreateResellerDialog({ onCreated, trigger }: CreateResellerDialogProps) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [superAdminEmail, setSuperAdminEmail] = useState('');
  const [document, setDocument] = useState('');
  const [status, setStatus] = useState('active');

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
          document: document.trim() || undefined,
          status,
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
      setDocument('');
      setStatus('active');
      setOpen(false);
      onCreated?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Falha ao cadastrar revenda.');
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
            <Button className="gap-2 bg-primary text-primary-foreground hover:bg-primary/90">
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
              <Building2 className="h-5 w-5 text-primary" />
              Cadastrar Nova Revenda Parceira
            </DialogTitle>
            <DialogDescription>
              Crie uma organização parceira (White Label) com ambiente de gestão e limites independentes.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-4 py-4">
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
              <Label htmlFor="reseller-email">E-mail de Contato Comercial *</Label>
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
              <Label htmlFor="super-admin-email">E-mail do Super Admin Inicial</Label>
              <Input
                id="super-admin-email"
                type="email"
                placeholder="admin@parceiro.com.br"
                value={superAdminEmail}
                onChange={(e) => setSuperAdminEmail(e.target.value)}
                disabled={loading}
              />
              <p className="text-xs text-muted-foreground">
                Se este usuário já estiver registrado na plataforma, será vinculado imediatamente como Super Admin.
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
                <Select value={status} onValueChange={(val) => { if (val) setStatus(val) }} disabled={loading}>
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
