'use client';

import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { MessageTemplate } from '@/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Loader2,
  FileText,
  ArrowRight,
  Sparkles,
  MessageSquareText,
  Plus,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { useTranslations } from 'next-intl';

const categoryColors: Record<string, string> = {
  Marketing: 'bg-purple-500/10 text-purple-400 border-purple-500/20',
  Utility: 'bg-blue-500/10 text-blue-400 border-blue-500/20',
  Authentication: 'bg-orange-500/10 text-orange-400 border-orange-500/20',
};

interface Step1Props {
  mode: 'custom_text' | 'template';
  onModeChange: (mode: 'custom_text' | 'template') => void;
  customMessages: string[];
  onCustomMessagesChange: (messages: string[]) => void;
  selectedTemplate: MessageTemplate | null;
  onSelect: (template: MessageTemplate | null) => void;
  onNext: () => void;
  onBack: () => void;
  productContext: CampaignProductContext;
  onProductContextChange: (context: CampaignProductContext) => void;
}

export interface CampaignProductContext {
  type: 'service' | 'infoproduct' | 'other';
  name: string;
  description: string;
  offer: string;
  audience: string;
}

export function Step1ChooseTemplate({
  mode,
  onModeChange,
  customMessages,
  onCustomMessagesChange,
  selectedTemplate,
  onSelect,
  onNext,
  onBack,
  productContext,
  onProductContextChange,
}: Step1Props) {
  const t = useTranslations('Broadcasts.wizard');
  const [templates, setTemplates] = useState<MessageTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // AI Copy Assistant state
  const [aiOpen, setAiOpen] = useState(true);
  const [aiObjective, setAiObjective] = useState('');
  const [aiNiche, setAiNiche] = useState('');
  const [aiTone, setAiTone] = useState('consultivo');
  const [aiLoading, setAiLoading] = useState(false);

  useEffect(() => {
    async function fetchTemplates() {
      try {
        const supabase = createClient();
        const { data, error: fetchError } = await supabase
          .from('message_templates')
          .select('*')
          .eq('status', 'APPROVED')
          .order('created_at', { ascending: false });

        if (fetchError) throw fetchError;
        setTemplates(data ?? []);
      } catch (err) {
        setError(err instanceof Error ? err.message : t('chooseTemplate.errorLoad'));
      } finally {
        setLoading(false);
      }
    }

    fetchTemplates();
  }, [t]);

  async function handleGenerateAiCopy() {
    if (!aiObjective.trim() && !aiNiche.trim()) {
      toast.error('Informe o objetivo ou nicho para a IA gerar a mensagem.');
      return;
    }
    setAiLoading(true);
    try {
      const res = await fetch('/api/broadcasts/ai-copy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          objective: aiObjective,
          niche: aiNiche,
          offer: productContext.description || productContext.offer,
          product: productContext.name,
          productType: productContext.type,
          tone: aiTone,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Falha ao gerar copy.');
      if (Array.isArray(data.variations) && data.variations.length > 0) {
        onCustomMessagesChange(data.variations);
        toast.success(
          data.usedAi
            ? 'Mensagens geradas com IA!'
            : 'Modelos inteligentes gerados com sucesso!'
        );
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao gerar mensagem.');
    } finally {
      setAiLoading(false);
    }
  }

  function updateVariation(idx: number, val: string) {
    const next = [...customMessages];
    next[idx] = val;
    onCustomMessagesChange(next);
  }

  function appendVariable(idx: number, variable: string) {
    const next = [...customMessages];
    next[idx] = `${next[idx] || ''}${next[idx] ? ' ' : ''}${variable}`;
    onCustomMessagesChange(next);
  }

  const canProceed =
    mode === 'custom_text'
      ? customMessages.some((m) => m.trim().length > 0)
      : !!selectedTemplate;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-foreground">
            Mensagem & Conteúdo da Campanha
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Crie mensagens personalizadas com ajuda de IA (com variações anti-bloqueio) ou escolha um modelo aprovado da Meta.
          </p>
        </div>
      </div>

      {/* Mode Switcher */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => onModeChange('custom_text')}
          className={`flex items-start gap-3 rounded-xl border p-4 text-left transition-all ${
            mode === 'custom_text'
              ? 'border-primary bg-primary/5 ring-1 ring-primary/30'
              : 'border-border bg-card/50 hover:border-border/80'
          }`}
        >
          <div
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
              mode === 'custom_text'
                ? 'bg-primary/15 text-primary'
                : 'bg-muted text-muted-foreground'
            }`}
          >
            <Sparkles className="h-4 w-4" />
          </div>
          <div>
            <p className="text-sm font-semibold text-foreground">
              Mensagem com IA (WhatsApp Conectado)
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Texto livre com variáveis automáticas e variações A/B. Não exige aprovação prévia da Meta.
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onModeChange('template')}
          className={`flex items-start gap-3 rounded-xl border p-4 text-left transition-all ${
            mode === 'template'
              ? 'border-primary bg-primary/5 ring-1 ring-primary/30'
              : 'border-border bg-card/50 hover:border-border/80'
          }`}
        >
          <div
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
              mode === 'template'
                ? 'bg-primary/15 text-primary'
                : 'bg-muted text-muted-foreground'
            }`}
          >
            <MessageSquareText className="h-4 w-4" />
          </div>
          <div>
            <p className="text-sm font-semibold text-foreground">
              Modelo Oficial Meta ({templates.length})
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Use templates aprovados na API oficial da Meta Cloud.
            </p>
          </div>
        </button>
      </div>

      {mode === 'custom_text' ? (
        <div className="space-y-5">
          <div className="rounded-xl border border-primary/25 bg-primary/5 p-4 space-y-3">
            <div><p className="text-sm font-semibold text-foreground">O que você quer vender nesta campanha?</p><p className="mt-1 text-xs text-muted-foreground">Essas informações orientam a copy e o agente que responderá aos interessados.</p></div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1"><Label className="text-xs text-muted-foreground">Tipo de oferta *</Label><select value={productContext.type} onChange={(e) => onProductContextChange({ ...productContext, type: e.target.value as CampaignProductContext['type'] })} className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm"><option value="service">Serviço</option><option value="infoproduct">Infoproduto / Curso</option><option value="other">Produto / Outra oferta</option></select></div>
              <div className="space-y-1 sm:col-span-2"><Label className="text-xs text-muted-foreground">Nome do produto, serviço ou curso *</Label><Input value={productContext.name} onChange={(e) => onProductContextChange({ ...productContext, name: e.target.value })} placeholder="Ex.: Consulta de tarô em Búzios ou curso de criação de sites" className="bg-background text-sm" /></div>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2"><div className="space-y-1"><Label className="text-xs text-muted-foreground">O que está sendo oferecido?</Label><Textarea rows={2} value={productContext.description} onChange={(e) => onProductContextChange({ ...productContext, description: e.target.value })} placeholder="Resultado, formato e principais diferenciais." className="bg-background text-sm" /></div><div className="space-y-1"><Label className="text-xs text-muted-foreground">Público ideal</Label><Textarea rows={2} value={productContext.audience} onChange={(e) => onProductContextChange({ ...productContext, audience: e.target.value })} placeholder="Quem tem maior chance de comprar?" className="bg-background text-sm" /></div></div>
            <div className="space-y-1"><Label className="text-xs text-muted-foreground">Oferta, condição ou próximo passo</Label><Input value={productContext.offer} onChange={(e) => onProductContextChange({ ...productContext, offer: e.target.value })} placeholder="Ex.: sessão de 60 minutos, aula experimental ou inscrição com bônus" className="bg-background text-sm" /></div>
          </div>
          {/* AI Copy Generator Box */}
          <div className="rounded-xl border border-primary/25 bg-primary/5 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-primary" />
                <span className="text-sm font-semibold text-foreground">
                  Assistente de IA para Copy da Campanha
                </span>
              </div>
              <button
                type="button"
                onClick={() => setAiOpen((v) => !v)}
                className="text-xs text-primary hover:underline"
              >
                {aiOpen ? 'Ocultar' : 'Abrir gerador'}
              </button>
            </div>

            {aiOpen && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                <div className="sm:col-span-2 space-y-1">
                  <Label className="text-xs text-muted-foreground">
                    Objetivo / Oferta da Campanha *
                  </Label>
                  <Input
                    value={aiObjective}
                    onChange={(e) => setAiObjective(e.target.value)}
                    placeholder="Ex: Apresentar automação de atendimento no WhatsApp que reduz faltas"
                    className="bg-background text-sm"
                  />
                </div>

                <div className="space-y-1">
                  <Label className="text-xs text-muted-foreground">Tom de Voz</Label>
                  <select
                    value={aiTone}
                    onChange={(e) => setAiTone(e.target.value)}
                    className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm"
                  >
                    <option value="consultivo">Consultivo & Humano</option>
                    <option value="direto">Direto & Objetivo</option>
                    <option value="amigável">Amigável & Próximo</option>
                  </select>
                </div>

                <div className="sm:col-span-2 space-y-1">
                  <Label className="text-xs text-muted-foreground">
                    Nicho / Segmento do Público
                  </Label>
                  <Input
                    value={aiNiche}
                    onChange={(e) => setAiNiche(e.target.value)}
                    placeholder="Ex: Clínicas odontológicas, Padarias, Imobiliárias"
                    className="bg-background text-sm"
                  />
                </div>

                <div className="flex items-end">
                  <Button
                    type="button"
                    onClick={handleGenerateAiCopy}
                    disabled={aiLoading}
                    className="w-full bg-primary text-primary-foreground"
                  >
                    {aiLoading ? (
                      <Loader2 className="h-4 w-4 animate-spin mr-1.5" />
                    ) : (
                      <Sparkles className="h-4 w-4 mr-1.5" />
                    )}
                    Gerar Variações com IA
                  </Button>
                </div>
              </div>
            )}
          </div>

          {/* Variations Editor */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <Label className="text-sm font-medium text-foreground">
                Mensagens da Campanha ({customMessages.length} {customMessages.length === 1 ? 'variação' : 'variações — rodízio automático'})
              </Label>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onCustomMessagesChange([...customMessages, ''])}
                className="text-xs h-8"
              >
                <Plus className="h-3.5 w-3.5 mr-1" /> Adicionar Variação
              </Button>
            </div>

            {customMessages.map((msg, idx) => (
              <div key={idx} className="rounded-xl border border-border bg-card/60 p-3.5 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-foreground">
                    Variação {idx + 1}
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-muted-foreground">Variáveis:</span>
                    {['{{nome}}', '{{empresa}}', '{{cidade}}'].map((v) => (
                      <button
                        key={v}
                        type="button"
                        onClick={() => appendVariable(idx, v)}
                        className="rounded bg-primary/10 px-1.5 py-0.5 font-mono text-[11px] text-primary hover:bg-primary/20"
                      >
                        {v}
                      </button>
                    ))}
                    {customMessages.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          onCustomMessagesChange(customMessages.filter((_, i) => i !== idx))
                        }
                        className="ml-2 text-muted-foreground hover:text-destructive"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <Textarea
                  rows={4}
                  value={msg}
                  onChange={(e) => updateVariation(idx, e.target.value)}
                  placeholder="Olá {{nome}}, tudo bem? Notei a {{empresa}} em {{cidade}} e gostaria de apresentar uma solução..."
                  className="bg-background text-sm"
                />
              </div>
            ))}
          </div>
        </div>
      ) : loading ? (
        <div className="flex h-48 items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-primary" />
        </div>
      ) : error ? (
        <div className="flex h-48 flex-col items-center justify-center gap-2">
          <p className="text-sm text-red-400">{error}</p>
        </div>
      ) : templates.length === 0 ? (
        <div className="flex h-48 flex-col items-center justify-center rounded-xl border border-border bg-card/50 text-center p-4">
          <FileText className="mb-2 h-8 w-8 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">{t('chooseTemplate.noTemplates')}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Use a opção &ldquo;Mensagem com IA (WhatsApp Conectado)&rdquo; acima para enviar sem precisar de modelo Meta.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {templates.map((template) => {
            const isSelected = selectedTemplate?.id === template.id;
            const catColor = categoryColors[template.category] ?? categoryColors.Utility;

            return (
              <button
                key={template.id}
                onClick={() => onSelect(template)}
                className={`flex flex-col gap-3 rounded-xl border p-4 text-left transition-all ${
                  isSelected
                    ? 'border-primary bg-primary/5 ring-1 ring-primary/30'
                    : 'border-border bg-card/50 hover:border-border hover:bg-card'
                }`}
              >
                <div className="flex items-start justify-between">
                  <h3 className="text-sm font-medium text-foreground">{template.name}</h3>
                  <span
                    className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-medium ${catColor}`}
                  >
                    {template.category}
                  </span>
                </div>
                <p className="line-clamp-3 text-xs text-muted-foreground">{template.body_text}</p>
                <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
                  <span>{template.language ?? 'en_US'}</span>
                </div>
              </button>
            );
          })}
        </div>
      )}

      <div className="flex items-center justify-between border-t border-border pt-4">
        <Button variant="outline" onClick={onBack} className="border-border text-muted-foreground">
          {t('back')}
        </Button>
        <Button
          onClick={onNext}
          disabled={!canProceed}
          className="bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
        >
          {t('next')}
          <ArrowRight className="h-4 w-4 ml-1" />
        </Button>
      </div>
    </div>
  );
}
