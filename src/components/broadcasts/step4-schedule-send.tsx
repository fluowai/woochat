'use client';

import { useEffect, useState } from 'react';
import { countAudience, type AudienceConfig } from '@/lib/broadcast-audience';
import type { CampaignIntervals, CampaignReplyAgentRef } from '@/hooks/use-broadcast-sending';
import type { CampaignProductContext } from './step1-choose-template';
import { createClient } from '@/lib/supabase/client';
import { MessageTemplate } from '@/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { ArrowLeft, Send, Loader2, Users, Save, Clock, Bot, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { useTranslations } from 'next-intl';

interface Step4Props {
  name: string;
  onNameChange: (name: string) => void;
  mode: 'custom_text' | 'template';
  customMessagesCount: number;
  template: MessageTemplate | null;
  audience: AudienceConfig;
  intervals: CampaignIntervals;
  onIntervalsChange: (intervals: CampaignIntervals) => void;
  replyAgent: CampaignReplyAgentRef | null;
  onReplyAgentChange: (agent: CampaignReplyAgentRef | null) => void;
  onSend: () => void;
  onSaveDraft?: () => void;
  onBack: () => void;
  isProcessing: boolean;
  progress: number;
  productContext: CampaignProductContext;
}

export function Step4ScheduleSend({
  name,
  onNameChange,
  mode,
  customMessagesCount,
  template,
  audience,
  intervals,
  onIntervalsChange,
  replyAgent,
  onReplyAgentChange,
  onSend,
  onSaveDraft,
  onBack,
  isProcessing,
  progress,
  productContext,
}: Step4Props) {
  const t = useTranslations('Broadcasts.wizard');
  const [showConfirm, setShowConfirm] = useState(false);
  const [estimatedReach, setEstimatedReach] = useState<number>(0);
  const [loadingReach, setLoadingReach] = useState(true);

  // Campaign Reply Agents
  const [agents, setAgents] = useState<CampaignReplyAgentRef[]>([]);
  const [loadingAgents, setLoadingAgents] = useState(false);
  const [agentModalOpen, setAgentModalOpen] = useState(false);
  const [savingAgent, setSavingAgent] = useState(false);
  const [newAgentName, setNewAgentName] = useState('');
  const [newAgentRole, setNewAgentRole] = useState('Atendimento e Qualificação de Leads');
  const [newAgentTone, setNewAgentTone] = useState('Consultivo e acolhedor');
  const [newAgentPrompt, setNewAgentPrompt] = useState('');
  const [newAgentHandoff, setNewAgentHandoff] = useState(
    'Transferir para vendedor humano assim que o lead pedir orçamento ou agendar reunião.'
  );
  const [newAgentBookingUrl, setNewAgentBookingUrl] = useState('');
  const [generatingAgent, setGeneratingAgent] = useState(false);

  async function handleGenerateAgent() {
    if (!productContext.name.trim()) {
      toast.error('Informe o nome do produto ou serviço na etapa de conteúdo.');
      return;
    }
    setGeneratingAgent(true);
    try {
      const res = await fetch('/api/ai/generate-agent', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
        niche: productContext.audience || productContext.name,
        businessName: productContext.name,
        tone: newAgentTone.toLowerCase().includes('direto') ? 'direct' : 'consultive',
        goal: productContext.type === 'infoproduct' ? 'direct_sale' : 'qualify',
        customDetails: [productContext.description, productContext.offer].filter(Boolean).join(' Oferta: '),
      }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Não foi possível gerar o agente.');
      const agent = data.agent;
      setNewAgentName(agent.agent_name || `Consultor de ${productContext.name}`);
      setNewAgentRole(productContext.type === 'infoproduct' ? 'Especialista em vendas e matrícula' : 'Consultor de atendimento e qualificação');
      setNewAgentPrompt(agent.system_prompt || agent.company_pitch || 'Atenda o interessado com clareza e conduza para o próximo passo.');
      setNewAgentHandoff('Transferir para humano quando o cliente pedir uma condição personalizada, suporte ou demonstrar intenção de compra.');
      toast.success('Configuração do agente criada pela IA. Revise e salve abaixo.');
    } catch (err) { toast.error(err instanceof Error ? err.message : 'Falha ao gerar agente.'); }
    finally { setGeneratingAgent(false); }
  }

  async function loadAgents() {
    setLoadingAgents(true);
    try {
      const res = await fetch('/api/campaigns/agents');
      if (res.ok) {
        const data = await res.json();
        setAgents(data.agents || []);
      }
    } finally {
      setLoadingAgents(false);
    }
  }

  useEffect(() => {
    loadAgents();
  }, []);

  useEffect(() => {
    async function calculateReach() {
      setLoadingReach(true);
      try {
        setEstimatedReach((await countAudience(createClient(), audience)) ?? 0);
      } catch {
        setEstimatedReach(0);
      } finally {
        setLoadingReach(false);
      }
    }

    calculateReach();
  }, [audience]);

  async function handleCreateAgent() {
    if (!newAgentName.trim() || !newAgentPrompt.trim()) {
      toast.error('Informe o nome e as instruções (prompt) do agente.');
      return;
    }

    setSavingAgent(true);
    try {
      const res = await fetch('/api/campaigns/agents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newAgentName,
          role: newAgentRole,
          tone: newAgentTone,
          prompt: newAgentPrompt,
          handoffRule: newAgentHandoff,
          bookingUrl: newAgentBookingUrl,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Erro ao cadastrar agente.');

      toast.success(`Agente "${json.agent.name}" cadastrado e vinculado à campanha!`);
      setAgents((prev) => [json.agent, ...prev]);
      onReplyAgentChange(json.agent);
      setAgentModalOpen(false);
      setNewAgentName('');
      setNewAgentPrompt('');
      setNewAgentBookingUrl('');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Falha ao cadastrar agente.');
    } finally {
      setSavingAgent(false);
    }
  }

  const audienceLabel =
    audience.type === 'prospecting'
      ? 'Lista Prospectada (Maps / CNPJ)'
      : audience.type === 'all'
        ? t('scheduleSend.audienceAll')
        : audience.type === 'tags'
          ? t('scheduleSend.audienceTags')
          : audience.type === 'csv'
            ? t('scheduleSend.audienceCsv')
            : t('scheduleSend.audienceField');

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-foreground">
          Intervalos, Agente de Resposta & Envio
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Defina o nome da campanha, intervalos anti-bloqueio entre envios e o agente de IA que atenderá quando o lead responder.
        </p>
      </div>

      {/* Broadcast Name */}
      <div>
        <label className="mb-1.5 block text-sm font-medium text-foreground">
          Nome da Campanha *
        </label>
        <Input
          value={name}
          onChange={(e) => onNameChange(e.target.value)}
          placeholder="Ex: Campanha Padarias SC - Novembro"
          className="border-border bg-background text-foreground placeholder:text-muted-foreground"
        />
      </div>

      {/* Intervals & Anti-Block Cadence */}
      <div className="rounded-xl border border-border bg-muted/20 p-4 space-y-4">
        <div className="flex items-center gap-2">
          <Clock className="h-4 w-4 text-primary" />
          <h3 className="text-sm font-semibold text-foreground">
            Intervalos & Cadência de Disparo
          </h3>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="space-y-1">
            <Label className="text-xs text-muted-foreground">Intervalo Mín. (seg)</Label>
            <Input
              type="number"
              min={0}
              value={intervals.minDelaySec}
              onChange={(e) =>
                onIntervalsChange({ ...intervals, minDelaySec: Math.max(0, Number(e.target.value) || 0) })
              }
              className="bg-background text-sm"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs text-muted-foreground">Intervalo Máx. (seg)</Label>
            <Input
              type="number"
              min={0}
              value={intervals.maxDelaySec}
              onChange={(e) =>
                onIntervalsChange({ ...intervals, maxDelaySec: Math.max(0, Number(e.target.value) || 0) })
              }
              className="bg-background text-sm"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs text-muted-foreground">Pausar a cada (msgs)</Label>
            <Input
              type="number"
              min={1}
              value={intervals.batchSize}
              onChange={(e) =>
                onIntervalsChange({ ...intervals, batchSize: Math.max(1, Number(e.target.value) || 10) })
              }
              className="bg-background text-sm"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs text-muted-foreground">Duração da Pausa (seg)</Label>
            <Input
              type="number"
              min={0}
              value={intervals.batchPauseSec}
              onChange={(e) =>
                onIntervalsChange({ ...intervals, batchPauseSec: Math.max(0, Number(e.target.value) || 0) })
              }
              className="bg-background text-sm"
            />
          </div>
        </div>
      </div>

      {/* AI Reply Agent Selection + Inline Creation */}
      <div className="rounded-xl border border-border bg-muted/20 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Bot className="h-4 w-4 text-primary" />
            <div>
              <h3 className="text-sm font-semibold text-foreground">
                Agente de IA para Atendimento das Respostas
              </h3>
              <p className="text-xs text-muted-foreground">
                Quando o lead responder à campanha, este agente assume a conversa automaticamente.
              </p>
            </div>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setAgentModalOpen(true)}
            className="text-xs h-8"
          >
            <Plus className="h-3.5 w-3.5 mr-1 text-primary" />
            Cadastrar Novo Agente
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => { setAgentModalOpen(true); void handleGenerateAgent(); }} disabled={generatingAgent} className="text-xs h-8">
            {generatingAgent ? <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> : <Bot className="h-3.5 w-3.5 mr-1 text-primary" />}
            Criar com IA
          </Button>
        </div>

        <select
          value={replyAgent?.id || ''}
          onChange={(e) => {
            const found = agents.find((a) => a.id === e.target.value) || null;
            onReplyAgentChange(found);
          }}
          disabled={loadingAgents}
          className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground"
        >
          <option value="">Sem agente específico (usar padrão da conta / atendimento humano)</option>
          {agents.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name} — {a.role || 'Atendimento'}
            </option>
          ))}
        </select>

        {replyAgent && (
          <div className="rounded-lg border border-primary/20 bg-primary/5 p-3 text-xs space-y-1">
            <p className="font-semibold text-foreground">
              {replyAgent.name} ({replyAgent.tone || 'Consultivo'})
            </p>
            <p className="text-muted-foreground line-clamp-2">{replyAgent.prompt}</p>
            {replyAgent.handoffRule && (
              <p className="text-[11px] text-primary">Handoff: {replyAgent.handoffRule}</p>
            )}
          </div>
        )}
      </div>

      {/* Create Agent Centered Popup */}
      <Dialog open={agentModalOpen} onOpenChange={setAgentModalOpen}>
        <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto p-6">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg">
              <Bot className="h-5 w-5 text-primary" />
              Cadastrar Agente de Atendimento da Campanha
            </DialogTitle>
            <DialogDescription>
              Configure como a IA deverá responder quando os leads desta campanha interagirem no WhatsApp.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs">Nome do Agente *</Label>
                <Input
                  value={newAgentName}
                  onChange={(e) => setNewAgentName(e.target.value)}
                  placeholder="Ex: Clara - SDR Padarias"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Tom de Voz</Label>
                <select
                  value={newAgentTone}
                  onChange={(e) => setNewAgentTone(e.target.value)}
                  className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm"
                >
                  <option value="Consultivo e acolhedor">Consultivo e acolhedor</option>
                  <option value="Direto e comercial">Direto e comercial</option>
                  <option value="Técnico e especialista">Técnico e especialista</option>
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Papel / Objetivo do Agente</Label>
              <Input
                value={newAgentRole}
                onChange={(e) => setNewAgentRole(e.target.value)}
                placeholder="Ex: Qualificar interesse e agendar demonstração"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Instruções / Prompt de Atendimento *</Label>
              <Textarea
                rows={4}
                value={newAgentPrompt}
                onChange={(e) => setNewAgentPrompt(e.target.value)}
                placeholder="Ex: Você é Clara, consultora da Wootech. Quando o cliente responder, pergunte quantos atendentes trabalham no WhatsApp hoje, apresente os planos a partir de R$ 197/mês e convide para uma demo de 15 minutos."
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs">Regra de Transferência (Handoff)</Label>
                <Input
                  value={newAgentHandoff}
                  onChange={(e) => setNewAgentHandoff(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Link de Agendamento (opcional)</Label>
                <Input
                  value={newAgentBookingUrl}
                  onChange={(e) => setNewAgentBookingUrl(e.target.value)}
                  placeholder="https://cal.com/sua-empresa"
                />
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setAgentModalOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={handleCreateAgent} disabled={savingAgent}>
              {savingAgent && <Loader2 className="h-4 w-4 animate-spin mr-1.5" />}
              Salvar e Vincular Agente
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Summary Card */}
      <div className="rounded-xl border border-border bg-card/50 p-4 space-y-3">
        <p className="text-sm font-medium text-foreground">{t('scheduleSend.summary')}</p>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
          <div>
            <p className="text-xs text-muted-foreground">Conteúdo</p>
            <p className="text-foreground font-medium">
              {mode === 'custom_text'
                ? `IA / Texto (${customMessagesCount} var.)`
                : template?.name || '-'}
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">{t('scheduleSend.audience')}</p>
            <p className="text-foreground font-medium">{audienceLabel}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">{t('scheduleSend.estimatedReach')}</p>
            <div className="flex items-center gap-1.5">
              {loadingReach ? (
                <Loader2 className="h-3 w-3 animate-spin text-primary" />
              ) : (
                <>
                  <Users className="h-3.5 w-3.5 text-primary" />
                  <p className="font-medium text-foreground">{estimatedReach.toLocaleString()}</p>
                </>
              )}
            </div>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Cadência</p>
            <p className="text-foreground font-medium">
              {intervals.minDelaySec}–{intervals.maxDelaySec}s
            </p>
          </div>
        </div>
      </div>

      {/* Processing overlay */}
      {isProcessing && (
        <div className="rounded-xl border border-primary/20 bg-primary/5 p-4">
          <div className="mb-2 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin text-primary" />
              <p className="text-sm font-medium text-foreground">{t('scheduleSend.sending')}</p>
            </div>
            <span className="text-xs font-medium text-primary">{progress}%</span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-muted">
            <div
              className="h-1.5 rounded-full bg-primary transition-all duration-300"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
        <Button
          variant="outline"
          onClick={onBack}
          disabled={isProcessing}
          className="border-border text-muted-foreground"
        >
          <ArrowLeft className="h-4 w-4 mr-1" />
          {t('back')}
        </Button>

        <div className="flex items-center gap-2">
          {onSaveDraft && (
            <Button
              variant="outline"
              onClick={onSaveDraft}
              disabled={!name.trim() || isProcessing}
              className="border-border text-muted-foreground hover:bg-muted disabled:opacity-50"
            >
              <Save className="h-4 w-4 mr-1" />
              {t('scheduleSend.saveDraft')}
            </Button>
          )}

          <Dialog open={showConfirm} onOpenChange={setShowConfirm}>
            <DialogTrigger
              render={
                <Button
                  disabled={!name.trim() || isProcessing}
                  className="bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
                />
              }
            >
              <Send className="h-4 w-4 mr-1.5" />
              Iniciar Campanha
            </DialogTrigger>
            <DialogContent className="border-border bg-popover sm:max-w-md p-6">
              <DialogHeader>
                <DialogTitle className="text-popover-foreground">
                  Confirmar início da campanha?
                </DialogTitle>
                <DialogDescription className="text-muted-foreground">
                  A campanha <strong>{name}</strong> será enviada para aproximadamente{' '}
                  <strong>{estimatedReach.toLocaleString()}</strong> contatos com intervalo de{' '}
                  {intervals.minDelaySec}s a {intervals.maxDelaySec}s
                  {replyAgent ? ` e atendimento por ${replyAgent.name}` : ''}.
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <Button
                  variant="outline"
                  onClick={() => setShowConfirm(false)}
                  className="border-border text-muted-foreground"
                >
                  {t('cancel')}
                </Button>
                <Button
                  onClick={() => {
                    setShowConfirm(false);
                    onSend();
                  }}
                  className="bg-primary text-primary-foreground hover:bg-primary/90"
                >
                  <Send className="h-4 w-4 mr-1.5" />
                  Confirmar & Disparar
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </div>
    </div>
  );
}
