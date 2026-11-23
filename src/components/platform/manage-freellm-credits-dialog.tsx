'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { Zap, Loader2, Coins, ShieldCheck } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import type { AccountFreeLlmCreditRecord } from '@/lib/ai/freellm-platform';

interface ManageFreeLlmCreditsDialogProps {
  account: AccountFreeLlmCreditRecord | null;
  accounts?: AccountFreeLlmCreditRecord[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
}

export function ManageFreeLlmCreditsDialog({
  account,
  accounts = [],
  open,
  onOpenChange,
  onSuccess,
}: ManageFreeLlmCreditsDialogProps) {
  const [saving, setSaving] = useState(false);
  const selectedAccounts = accounts.length > 0 ? accounts : account ? [account] : [];
  const [isEnabled, setIsEnabled] = useState(account?.isEnabled ?? true);
  const [allocatedTokens, setAllocatedTokens] = useState(
    account?.allocatedTokens ? String(account.allocatedTokens) : '1000000',
  );
  const [allowAgents, setAllowAgents] = useState(account?.allowAgents ?? true);
  const [notes, setNotes] = useState(account?.notes ?? '');

  if (!account) return null;

  const handleSave = async () => {
    const tokens = parseInt(allocatedTokens, 10);
    if (isNaN(tokens) || tokens < 0) {
      toast.error('Informe uma quantidade válida de tokens.');
      return;
    }

    setSaving(true);
    try {
      const responses = await Promise.all(selectedAccounts.map((target) => fetch(`/api/platform/tenants/${target.accountId}/freellm`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isEnabled, allocatedTokens: tokens, allowAgents, notes: notes.trim() || null }),
      })));
      const errors = await Promise.all(responses.map(async (res) => res.ok ? null : ((await res.json().catch(() => ({}))).error || 'Falha ao salvar créditos FreeLLM.')));
      const firstError = errors.find(Boolean);
      if (firstError) throw new Error(firstError);

      toast.success(`Créditos FreeLLM atualizados para ${selectedAccounts.length} empresa(s)!`);
      onOpenChange(false);
      onSuccess();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleResetUsage = async () => {
    if (!confirm('Deseja zerar a contagem de tokens consumidos desta conta?')) return;
    setSaving(true);
    try {
      const responses = await Promise.all(selectedAccounts.map((target) => fetch(`/api/platform/tenants/${target.accountId}/freellm`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          usedTokens: 0,
        }),
      })));
      const firstError = responses.find((res) => !res.ok);
      if (firstError) throw new Error((await firstError.json().catch(() => ({}))).error || 'Falha ao zerar consumo.');

      toast.success('Contagem de consumo zerada com sucesso!');
      onOpenChange(false);
      onSuccess();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Zap className="h-5 w-5 text-primary" />
            Liberar Créditos FreeLLM — {selectedAccounts.length > 1 ? `${selectedAccounts.length} empresas selecionadas` : account.accountName}
          </DialogTitle>
          <DialogDescription>
            Permita que uma ou mais empresas consumam tokens da infraestrutura FreeLLM da plataforma em seus agentes e atendimentos.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          {/* Quick Info Box */}
          <div className="grid grid-cols-2 gap-3 p-3 rounded-xl bg-muted/40 border border-border/60 text-xs">
            <div>
              <span className="text-muted-foreground">Tokens já consumidos:</span>
              <p className="font-bold text-foreground text-sm">
                {account.usedTokens.toLocaleString('pt-BR')} tokens
              </p>
            </div>
            <div>
              <span className="text-muted-foreground">Saldo restante atual:</span>
              <p className="font-bold text-primary text-sm">
                {account.remainingTokens.toLocaleString('pt-BR')} tokens
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between rounded-lg border border-border p-3">
            <div>
              <p className="text-sm font-medium text-foreground">
                Créditos FreeLLM Habilitados
              </p>
              <p className="text-xs text-muted-foreground">
                Libera o uso do pool de IA para esta conta.
              </p>
            </div>
            <Switch
              checked={isEnabled}
              onCheckedChange={setIsEnabled}
              disabled={saving}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="allocated-tokens">Quantidade de Tokens Liberados</Label>
            <Input
              id="allocated-tokens"
              type="number"
              min="0"
              step="100000"
              value={allocatedTokens}
              onChange={(e) => setAllocatedTokens(e.target.value)}
              disabled={saving}
            />
            <div className="flex gap-2 pt-1">
              {[500000, 1000000, 2500000, 5000000].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setAllocatedTokens(String(preset))}
                  className="rounded-md border border-border bg-card px-2 py-1 text-[11px] text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  {(preset / 1000000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}M
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between rounded-lg border border-border p-3">
            <div>
              <p className="text-sm font-medium text-foreground">
                Permitir Agentes Autônomos (SDR & Auto-reply)
              </p>
              <p className="text-xs text-muted-foreground">
                Os agentes de IA do cliente poderão consumir tokens deste saldo.
              </p>
            </div>
            <Switch
              checked={allowAgents}
              onCheckedChange={setAllowAgents}
              disabled={saving}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="credit-notes">Observações Administrativas (Opcional)</Label>
            <Input
              id="credit-notes"
              placeholder="ex.: Cortesia comercial para homologação piloto"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              disabled={saving}
            />
          </div>

          {account.usedTokens > 0 && (
            <div className="pt-2 flex justify-end">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleResetUsage}
                disabled={saving}
                className="text-xs text-muted-foreground hover:text-destructive"
              >
                <Coins className="mr-1.5 h-3.5 w-3.5" /> Zerar Consumo Atual
              </Button>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancelar
          </Button>
          <Button onClick={handleSave} disabled={saving} className="bg-primary text-primary-foreground">
            {saving ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Salvando...
              </>
            ) : (
              'Salvar Créditos'
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
