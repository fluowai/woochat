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
import { GitBranch, Layers, CheckCircle2, Loader2, Sparkles, AlertCircle, Smartphone } from 'lucide-react';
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

interface WhatsAppChannel {
  id: string;
  name: string;
  phone_number_id: string | null;
  provider: string;
  connection_state: string;
}

interface PipelineDestinationModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  flowId: string;
  initialPipelineId?: string;
  initialStageId?: string;
  initialChannelId?: string;
  initialAutoCreateDeal?: boolean;
  onSave?: (settings: {
    pipelineId: string;
    stageId: string;
    channelId: string | null;
    autoCreateDeal: boolean;
  }) => void;
}

export function PipelineDestinationModal({
  open,
  onOpenChange,
  flowId,
  initialPipelineId,
  initialStageId,
  initialChannelId,
  initialAutoCreateDeal = true,
  onSave,
}: PipelineDestinationModalProps) {
  const supabase = createClient();
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [pipelines, setPipelines] = useState<Pipeline[]>([]);
  const [stages, setStages] = useState<PipelineStage[]>([]);
  const [channels, setChannels] = useState<WhatsAppChannel[]>([]);
  const [selectedPipelineId, setSelectedPipelineId] = useState<string>(initialPipelineId || '');
  const [selectedStageId, setSelectedStageId] = useState<string>(initialStageId || '');
  const [selectedChannelId, setSelectedChannelId] = useState<string>(initialChannelId || 'all');
  const [autoCreateDeal, setAutoCreateDeal] = useState<boolean>(initialAutoCreateDeal);

  // Load pipelines and channels on modal open
  useEffect(() => {
    if (!open) return;
    let active = true;

    async function loadData() {
      setLoading(true);
      try {
        const [pRes, chRes] = await Promise.all([
          supabase.from('pipelines').select('id, name').order('created_at', { ascending: true }),
          supabase
            .from('whatsapp_channels')
            .select('id, name, phone_number_id, provider, connection_state')
            .order('created_at', { ascending: true }),
        ]);

        if (pErr(pRes.error)) throw pRes.error;
        if (!active) return;

        const fetchedPipelines = (pRes.data as Pipeline[]) || [];
        const fetchedChannels = (chRes.data as WhatsAppChannel[]) || [];

        setPipelines(fetchedPipelines);
        setChannels(fetchedChannels);

        // Pick initial pipeline if none is selected
        const currentPipelineId =
          initialPipelineId && fetchedPipelines.some((p) => p.id === initialPipelineId)
            ? initialPipelineId
            : fetchedPipelines[0]?.id || '';

        setSelectedPipelineId(currentPipelineId);

        // Pick initial channel
        if (initialChannelId && fetchedChannels.some((c) => c.id === initialChannelId)) {
          setSelectedChannelId(initialChannelId);
        } else {
          setSelectedChannelId('all');
        }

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

          const currentStageId =
            initialStageId && fetchedStages.some((s) => s.id === initialStageId)
              ? initialStageId
              : fetchedStages[0]?.id || '';

          setSelectedStageId(currentStageId);
        }
      } catch (err: any) {
        console.error('Erro ao carregar configurações de pipeline e canais:', err);
        toast.error('Não foi possível carregar os pipelines e canais disponíveis.');
      } finally {
        if (active) setLoading(false);
      }
    }

    function pErr(err: any) {
      return err;
    }

    loadData();
    return () => {
      active = false;
    };
  }, [open, initialPipelineId, initialStageId, initialChannelId, supabase]);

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
    if (!selectedPipelineId && pipelines.length > 0) {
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
      const updatedChannelId = selectedChannelId === 'all' ? null : selectedChannelId || null;

      const updatedTriggerConfig = {
        ...currentTriggerConfig,
        pipeline_id: selectedPipelineId || null,
        stage_id: selectedStageId || null,
        channel_id: updatedChannelId,
        auto_create_deal: autoCreateDeal,
      };

      // 2. Persist to Supabase
      const { error: updateErr } = await supabase
        .from('flows')
        .update({ trigger_config: updatedTriggerConfig })
        .eq('id', flowId);

      if (updateErr) throw updateErr;

      toast.success('Conexões e destino no CRM configurados com sucesso!');
      onSave?.({
        pipelineId: selectedPipelineId,
        stageId: selectedStageId,
        channelId: updatedChannelId,
        autoCreateDeal,
      });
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
  const selectedChannel = channels.find((c) => c.id === selectedChannelId);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg bg-card border-border shadow-2xl p-6">
        <DialogHeader className="pb-3 border-b border-border/60">
          <div className="flex items-center gap-2.5">
            <div className="size-9 rounded-xl bg-primary/10 text-primary border border-primary/20 flex items-center justify-center">
              <GitBranch className="size-4" />
            </div>
            <div>
              <DialogTitle className="text-base font-bold text-foreground flex items-center gap-2">
                <span>Conexão WhatsApp & Destino no CRM</span>
                <Badge variant="outline" className="text-[10px] border-primary/30 text-primary bg-primary/10">
                  Integração Total
                </Badge>
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground mt-0.5">
                Vincule qual WhatsApp responderá por este funil e em qual pipeline os cards/negócios serão gerados.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {loading ? (
          <div className="py-10 flex flex-col items-center justify-center gap-2">
            <Loader2 className="size-6 animate-spin text-primary" />
            <span className="text-xs text-muted-foreground">Carregando configurações de canais e pipeline...</span>
          </div>
        ) : (
          <div className="space-y-4 py-2">
            {/* 1. WhatsApp Instance Selector */}
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-foreground flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <Smartphone className="size-3.5 text-emerald-500" />
                  <span>Instância do WhatsApp Vinculada</span>
                </span>
                <span className="text-[10px] text-muted-foreground font-normal">
                  {selectedChannelId === 'all' ? 'Dispara em qualquer número' : 'Exclusivo da instância'}
                </span>
              </Label>
              <Select value={selectedChannelId} onValueChange={(v) => setSelectedChannelId(v as string)}>
                <SelectTrigger className="bg-muted/50 border-border text-foreground text-xs h-10">
                  <SelectValue placeholder="Selecione a instância do WhatsApp..." />
                </SelectTrigger>
                <SelectContent className="bg-popover border-border text-popover-foreground">
                  <SelectItem value="all" className="text-xs font-medium">
                    <div className="flex items-center gap-2">
                      <span className="size-2 rounded-full bg-emerald-500" />
                      <span>Todas as instâncias conectadas (Global)</span>
                    </div>
                  </SelectItem>
                  {channels.map((ch) => (
                    <SelectItem key={ch.id} value={ch.id} className="text-xs">
                      <div className="flex items-center gap-2">
                        <span
                          className={`size-2 rounded-full ${ch.connection_state === 'connected' ? 'bg-emerald-500' : 'bg-muted-foreground'
                            }`}
                        />
                        <span className="font-semibold text-foreground">{ch.name}</span>
                        {ch.phone_number_id && (
                          <span className="text-[10px] text-muted-foreground">({ch.phone_number_id})</span>
                        )}
                        <span className="text-[9px] px-1 py-0.5 rounded bg-muted uppercase tracking-wider text-muted-foreground">
                          {ch.provider}
                        </span>
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* 2. Pipeline Selector */}
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                <GitBranch className="size-3.5 text-primary" />
                <span>Funil do Pipeline de Destino (CRM)</span>
              </Label>
              {pipelines.length === 0 ? (
                <div className="p-2.5 rounded-lg border border-amber-500/20 bg-amber-500/10 text-xs text-amber-300">
                  Nenhum pipeline encontrado. Crie um pipeline primeiro na aba <strong>Pipelines</strong>.
                </div>
              ) : (
                <Select value={selectedPipelineId} onValueChange={(v) => handlePipelineChange(v as string)}>
                  <SelectTrigger className="bg-muted/50 border-border text-foreground text-xs h-10">
                    <SelectValue placeholder="Selecione o pipeline..." />
                  </SelectTrigger>
                  <SelectContent className="bg-popover border-border text-popover-foreground">
                    {pipelines.map((p) => (
                      <SelectItem key={p.id} value={p.id} className="text-xs font-medium">
                        {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>

            {/* 3. Stage Selector */}
            {pipelines.length > 0 && stages.length > 0 && (
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                  <Layers className="size-3.5 text-primary" />
                  <span>Etapa Inicial do Negócio (Card)</span>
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
            )}

            {/* 4. Auto-create Deal Checkbox */}
            <div className="flex items-start gap-3 p-3 rounded-xl border border-border bg-muted/40">
              <input
                id="autoCreateDeal"
                type="checkbox"
                checked={autoCreateDeal}
                onChange={(e) => setAutoCreateDeal(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-primary rounded cursor-pointer"
              />
              <label htmlFor="autoCreateDeal" className="space-y-0.5 cursor-pointer">
                <div className="text-xs font-semibold text-foreground">
                  Criar Card (Negócio) no Pipeline Automaticamente
                </div>
                <p className="text-[11px] text-muted-foreground leading-relaxed">
                  Quando o cliente informar E-mail ou Nome, ou ao concluir o atendimento, seus dados serão salvos no CRM e o card será posicionado no pipeline.
                </p>
              </label>
            </div>

            {/* Info Summary */}
            <div className="p-3 rounded-xl border border-primary/20 bg-primary/5 text-xs text-muted-foreground space-y-1">
              <div className="flex items-center gap-1.5 font-semibold text-primary">
                <Sparkles className="size-3.5" />
                <span>Resumo da Configuração</span>
              </div>
              <p className="text-[11px] leading-relaxed">
                WhatsApp:{' '}
                <strong className="text-foreground">
                  {selectedChannel ? `${selectedChannel.name} (${selectedChannel.provider.toUpperCase()})` : 'Todas as instâncias conectadas'}
                </strong>
                {selectedPipeline && (
                  <>
                    {' '}• Destino:{' '}
                    <strong className="text-foreground">{selectedPipeline.name}</strong>
                    {selectedStage && (
                      <>
                        {' '}→ <strong className="text-foreground">{selectedStage.name}</strong>
                      </>
                    )}
                  </>
                )}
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
            disabled={saving || loading}
            className="text-xs bg-primary hover:bg-primary/90 text-primary-foreground gap-1.5 shadow-xs"
          >
            {saving ? <Loader2 className="size-3.5 animate-spin" /> : <CheckCircle2 className="size-3.5" />}
            <span>Salvar Configuração</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
