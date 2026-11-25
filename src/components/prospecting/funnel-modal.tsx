'use client';

import { Loader2, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { PipelineOption } from './types';

interface FunnelModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  totalCount: number;
  pipelines: PipelineOption[];
  destPipelineId: string;
  destStageId: string;
  onPipelineChange: (pipelineId: string) => void;
  onStageChange: (stageId: string) => void;
  onConfirm: () => void;
  loading: boolean;
}

export function FunnelModal({
  open,
  onOpenChange,
  totalCount,
  pipelines,
  destPipelineId,
  destStageId,
  onPipelineChange,
  onStageChange,
  onConfirm,
  loading,
}: FunnelModalProps) {
  const currentPipeline = pipelines.find((p) => p.id === destPipelineId);
  const stages = [...(currentPipeline?.pipeline_stages || [])].sort((a, b) => a.position - b.position);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Send className="h-5 w-5 text-emerald-600" />
            Enviar Leads para o Funil de Vendas
          </DialogTitle>
          <DialogDescription>
            Selecione o pipeline e a etapa de destino. O WooChat criará o contato com os dados do decisor e uma oportunidade comercial pronta para atendimento.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          {pipelines.length === 0 ? (
            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-700 dark:text-amber-300">
              Nenhum pipeline encontrado. Crie um pipeline na aba Pipelines antes de converter leads em oportunidades.
            </div>
          ) : (
            <>
              <div className="space-y-1">
                <Label htmlFor="destPipeline" className="text-xs font-medium">
                  Pipeline de Vendas
                </Label>
                <select
                  id="destPipeline"
                  value={destPipelineId}
                  onChange={(e) => onPipelineChange(e.target.value)}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                >
                  {pipelines.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <Label htmlFor="destStage" className="text-xs font-medium">
                  Etapa Inicial do Lead
                </Label>
                <select
                  id="destStage"
                  value={destStageId}
                  onChange={(e) => onStageChange(e.target.value)}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                >
                  {stages.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
            </>
          )}

          <div className="p-3 rounded-xl bg-muted/40 border border-border/50 text-xs space-y-1">
            <span className="font-semibold text-foreground">
              Total a converter: {totalCount} {totalCount === 1 ? 'empresa' : 'empresas'}
            </span>
            <p className="text-muted-foreground text-[11px]">
              Telefones serão normalizados e sócios administradores serão vinculados automaticamente ao contato.
            </p>
          </div>
        </div>

        <DialogFooter className="gap-2 sm:gap-0">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={loading}
          >
            Cancelar
          </Button>
          <Button
            type="button"
            onClick={onConfirm}
            disabled={loading || totalCount === 0}
            className="bg-emerald-600 hover:bg-emerald-700 text-white"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                Convertendo...
              </>
            ) : (
              'Confirmar Envio ao Funil'
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
