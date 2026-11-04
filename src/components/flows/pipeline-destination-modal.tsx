'use client';

import { useState, useEffect } from 'react';
import { createClient } from '@/lib/supabase/client';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { GitBranch, Layers, CheckCircle2, Loader2, Sparkles, AlertCircle } from 'lucide-react';
import { toast } from 'sonner';

interface Pipeline {
  id: string;
  name: string;
}

interface PipelineStage {
  id: string;
  name: string;
  color: string;
  position: number;
  pipeline_id: string;
}

interface PipelineDestinationModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  flowId: string;
  initialPipelineId?: string;
  initialStageId?: string;
  onSave?: (pipelineId: string, stageId: string) => void;
}

export function PipelineDestinationModal({
  open,
  onOpenChange,
  flowId,
  initialPipelineId,
  initialStageId,
  onSave,
}: PipelineDestinationModalProps) {
  const supabase = createClient();
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [pipelines, setPipelines] = useState<Pipeline[]>([]);
  const [stages, setStages] = useState<PipelineStage[]>([]);
  const [selectedPipelineId, setSelectedPipelineId] = useState<string>(initialPipelineId || '');
  const [selectedStageId, setSelectedStageId] = useState<string>(initialStageId || '');

  // Load pipelines on modal open
  useEffect(() => {
    if (!open) return;
    let active = true;

    async function loadData() {
      setLoading(true);
      try {
        const { data: pList, error: pErr } = await supabase
          .from('pipelines')
          .select('id, name')
          .order('created_at', { ascending: true });

        if (pErr) throw pErr;
        if (!active) return;

        const fetchedPipelines = (pList as Pipeline[]) || [];
        setPipelines(fetchedPipelines);

        // Pick initial pipeline if none is selected
        const currentPipelineId = initialPipelineId && fetchedPipelines.some((p) => p.id === initialPipelineId)
          ? initialPipelineId
          : fetchedPipelines[0]?.id || '';

        setSelectedPipelineId(currentPipelineId);

        if (currentPipelineId) {
          const { data: sList, error: sErr } = await supabase
            .from('pipeline_stages')
            .select('id, name, color, position, pipeline_id')
            .eq('pipeline_id', currentPipelineId)
            .order('position', { ascending: true });

          if (sErr) throw sErr;
          if (!active) return;

          const fetchedStages = (sList as PipelineStage[]) || [];
          setStages(fetchedStages);

          const currentStageId = initialStageId && fetchedStages.some((s) => s.id === initialStageId)
            ? initialStageId
            : fetchedStages[0]?.id || '';

          setSelectedStageId(currentStageId);
        }
      } catch (err: any) {
        console.error('Erro ao carregar funis do pipeline:', err);
        toast.error('Não foi possível carregar os pipelines disponíveis.');
      } finally {
        if (active) setLoading(false);
      }
    }

    loadData();
    return () => {
      active = false;
    };
  }, [open, initialPipelineId, initialStageId, supabase]);

  // When pipeline selection changes, load its stages
  const handlePipelineChange = async (pipelineId: string) => {
    setSelectedPipelineId(pipelineId);
    try {
      const { data: sList, error: sErr } = await supabase
        .from('pipeline_stages')
        .select('id, name, color, position, pipeline_id')
        .eq('pipeline_id', pipelineId)
        .order('position', { ascending: true });

      if (sErr) throw sErr;
      const fetchedStages = (sList as PipelineStage[]) || [];
      setStages(fetchedStages);
      setSelectedStageId(fetchedStages[0]?.id || '');
    } catch (err) {
      console.error('Erro ao carregar etapas do pipeline:', err);
      toast.error('Erro ao carregar etapas do pipeline selecionado.');
    }
  };

  const handleConfirm = async () => {
    if (!selectedPipelineId) {
      toast.error('Selecione um funil do pipeline.');
      return;
    }

    setSaving(true);
    try {
      // 1. Fetch current trigger_config from flows
      const { data: flowData, error: fErr } = await supabase
        .from('flows')
        .select('trigger_config')
        .eq('id', flowId)
        .single();

      if (fErr) throw fErr;

      const currentTriggerConfig = (flowData?.trigger_config as Record<string, unknown>) || {};
      const updatedTriggerConfig = {
        ...currentTriggerConfig,
        pipeline_id: selectedPipelineId,
        stage_id: selectedStageId || null,
      };

      // 2. Persist to Supabase
      const { error: updateErr } = await supabase
        .from('flows')
        .update({ trigger_config: updatedTriggerConfig })
        .eq('id', flowId);

      if (updateErr) throw updateErr;

      toast.success('Destino do funil no pipeline configurado com sucesso!');
      onSave?.(selectedPipelineId, selectedStageId);
      onOpenChange(false);
    } catch (err: any) {
      console.error('Erro ao salvar destino do pipeline:', err);
      toast.error(err?.message || 'Erro ao vincular funil ao pipeline.');
    } finally {
      setSaving(false);
    }
  };

  const selectedPipeline = pipelines.find((p) => p.id === selectedPipelineId);
  const selectedStage = stages.find((s) => s.id === selectedStageId);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md bg-card border-border shadow-2xl p-6">
        <DialogHeader className="pb-3 border-b border-border/60">
          <div className="flex items-center gap-2.5">
            <div className="size-9 rounded-xl bg-primary/10 text-primary border border-primary/20 flex items-center justify-center">
              <GitBranch className="size-4" />
            </div>
            <div>
              <DialogTitle className="text-base font-bold text-foreground flex items-center gap-2">
                <span>Destino no Pipeline (Funil de Vendas)</span>
                <Badge variant="outline" className="text-[10px] border-primary/30 text-primary bg-primary/10">
                  CRM
                </Badge>
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground mt-0.5">
                Escolha em qual funil do pipeline os leads capturados neste fluxo serão inseridos.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {loading ? (
          <div className="py-10 flex flex-col items-center justify-center gap-2">
            <Loader2 className="size-6 animate-spin text-primary" />
            <span className="text-xs text-muted-foreground">Carregando funis do pipeline...</span>
          </div>
        ) : pipelines.length === 0 ? (
          <div className="py-8 text-center space-y-3">
            <AlertCircle className="size-8 text-amber-400 mx-auto" />
            <p className="text-xs text-muted-foreground">
              Nenhum pipeline encontrado. Crie um pipeline primeiro na aba <strong>Pipelines</strong>.
            </p>
          </div>
        ) : (
          <div className="space-y-4 py-2">
            {/* Pipeline Selector */}
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                <GitBranch className="size-3.5 text-primary" />
                <span>Funil do Pipeline de Destino</span>
              </Label>
              <Select value={selectedPipelineId} onValueChange={(v) => handlePipelineChange(v as string)}>
                <SelectTrigger className="bg-muted/50 border-border text-foreground text-xs h-10">
                  <SelectValue placeholder="Selecione o pipeline..." />
                </SelectTrigger>
                <SelectContent className="bg-popover border-border text-popover-foreground">
                  {pipelines.map((p) => (
                    <SelectItem key={p.id} value={p.id} className="text-xs">
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Stage Selector */}
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                <Layers className="size-3.5 text-primary" />
                <span>Etapa Inicial do Negócio</span>
              </Label>
              <Select value={selectedStageId} onValueChange={(v) => setSelectedStageId(v as string)}>
                <SelectTrigger className="bg-muted/50 border-border text-foreground text-xs h-10">
                  <SelectValue placeholder="Selecione a etapa inicial..." />
                </SelectTrigger>
                <SelectContent className="bg-popover border-border text-popover-foreground">
                  {stages.map((s) => (
                    <SelectItem key={s.id} value={s.id} className="text-xs">
                      <div className="flex items-center gap-2">
                        <span
                          className="size-2 rounded-full"
                          style={{ backgroundColor: s.color || '#3b82f6' }}
                        />
                        <span>{s.name}</span>
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Info Card */}
            <div className="p-3.5 rounded-xl border border-primary/20 bg-primary/5 text-xs text-muted-foreground space-y-1.5">
              <div className="flex items-center gap-1.5 font-semibold text-primary">
                <Sparkles className="size-3.5" />
                <span>Automação Ativa de Leads</span>
              </div>
              <p className="text-[11px] leading-relaxed">
                Cada contato que responder a este funil terá seus dados (Nome, WhatsApp, E-mail e respostas) salvos automaticamente no CRM, e um novo negócio será criado em:{' '}
                <strong className="text-foreground">
                  {selectedPipeline?.name || 'Pipeline Padrão'}
                </strong>{' '}
                →{' '}
                <strong className="text-foreground">
                  {selectedStage?.name || 'Etapa Inicial'}
                </strong>
                .
              </p>
            </div>
          </div>
        )}

        <DialogFooter className="pt-3 border-t border-border/60 flex items-center justify-between sm:justify-between">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
            className="text-xs"
          >
            Cancelar
          </Button>

          <Button
            type="button"
            size="sm"
            onClick={handleConfirm}
            disabled={saving || loading || pipelines.length === 0}
            className="text-xs bg-primary hover:bg-primary/90 text-primary-foreground gap-1.5 shadow-xs"
          >
            {saving ? <Loader2 className="size-3.5 animate-spin" /> : <CheckCircle2 className="size-3.5" />}
            <span>Salvar Destino</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
