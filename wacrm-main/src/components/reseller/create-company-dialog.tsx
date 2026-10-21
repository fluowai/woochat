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

interface CreateCompanyDialogProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  onCreated?: () => void;
  trigger?: React.ReactNode;
}

export function CreateCompanyDialog({
  open: controlledOpen,
  onOpenChange: setControlledOpen,
  onCreated,
  trigger,
}: CreateCompanyDialogProps) {
  const [internalOpen, setInternalOpen] = useState(false);
  const isControlled = controlledOpen !== undefined;
  const open = isControlled ? controlledOpen : internalOpen;
  const setOpen = isControlled ? setControlledOpen! : setInternalOpen;

  const [loading, setLoading] = useState(false);
  const [name, setName] = useState('');
  const [segment, setSegment] = useState('generico');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminName, setAdminName] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error('Informe o nome da empresa.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/reseller/companies', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          segment,
          adminEmail: adminEmail.trim() || undefined,
          adminName: adminName.trim() || undefined,
        }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(data.error || 'Erro ao criar a empresa cliente.');
      }

      toast.success(`Empresa "${name}" criada com sucesso!`);
      setName('');
      setAdminEmail('');
      setAdminName('');
      setSegment('generico');
      setOpen(false);
      onCreated?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao cadastrar empresa.');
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
              Nova Empresa Cliente
            </Button>
          }
        />
      )}

      <DialogContent className="sm:max-w-[480px]">
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Building2 className="h-5 w-5 text-primary" />
              Provisionar Nova Empresa Cliente
            </DialogTitle>
            <DialogDescription>
              Cadastre uma nova organização vinculada diretamente à sua revenda. Ela receberá um ambiente isolado com pipelines e configurações automáticas.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label htmlFor="company-name">Nome da Empresa / Cliente *</Label>
              <Input
                id="company-name"
                placeholder="Ex: Imobiliária Prime, Clínica Sorriso"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                disabled={loading}
              />
            </div>

            <div className="grid gap-2">
              <Label htmlFor="company-segment">Segmento de Mercado</Label>
              <Select value={segment} onValueChange={(val) => { if (val) setSegment(val) }} disabled={loading}>
                <SelectTrigger id="company-segment">
                  <SelectValue placeholder="Selecione o segmento" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="generico">Geral / Comercial Padrão</SelectItem>
                  <SelectItem value="imobiliarias">Imobiliária & Corretores</SelectItem>
                  <SelectItem value="servicos">Prestadores de Serviços & B2B</SelectItem>
                  <SelectItem value="home_care">Saúde & Home Care</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="grid gap-2">
              <Label htmlFor="admin-email">E-mail do Administrador da Empresa</Label>
              <Input
                id="admin-email"
                type="email"
                placeholder="admin@empresa.com.br"
                value={adminEmail}
                onChange={(e) => setAdminEmail(e.target.value)}
                disabled={loading}
              />
              <p className="text-xs text-muted-foreground">
                Um convite com papel de Administrador da Empresa será gerado para este e-mail.
              </p>
            </div>

            <div className="grid gap-2">
              <Label htmlFor="admin-name">Nome do Contato Principal</Label>
              <Input
                id="admin-name"
                placeholder="Ex: Marcelo Siqueira"
                value={adminName}
                onChange={(e) => setAdminName(e.target.value)}
                disabled={loading}
              />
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
                  Provisionando...
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  Criar Empresa
                </>
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
