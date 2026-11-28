'use client';

import { useState } from 'react';
import {
  Sparkles,
  Loader2,
  Wand2,
  Lightbulb,
  Download,
  CheckCircle2,
  ArrowLeft,
  Workflow,
  FileCode,
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import type { BuilderNode } from './shared';

interface AiGenerateModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onFlowGenerated: (data: {
    name: string;
    trigger_config?: any;
    nodes: BuilderNode[];
  }) => void;
}

interface GeneratedResult {
  name: string;
  trigger_config?: any;
  nodes: BuilderNode[];
  typebot_json?: any;
  strategy?: FunnelStrategy;
  commercial_review?: { score: number; issues: string[]; passed: string[] };
}

interface FunnelStrategy {
  segment: string;
  audience: string;
  objective: string;
  architecture: string;
  offer: string;
  qualificationCriteria: string[];
  primaryCta: string;
  leadRouting: string;
}

const EXAMPLE_PROMPTS = [
  'Crie um funil no Typebot para vender e entregar consultas de tarô por IA: abertura com planos (3 ou 5 cartas), checkout Pix, sorteio sem repetição de 78 cartas, interpretação com IA e entrega de imagem do tabuleiro.',
  'Funil de vendas para Imobiliária: pergunta se quer comprar ou alugar, faixa de valor, nome e telefone para corretor.',
  'Atendimento e agendamento para Clínica Médica: triagem de sintomas, horários preferidos e convênio.',
  'Qualificação B2B: tamanho da empresa, faturamento atual, principal desafio e agendamento de demonstração.',
];

export function AiGenerateModal({
  open,
  onOpenChange,
  onFlowGenerated,
}: AiGenerateModalProps) {
  const [prompt, setPrompt] = useState('');
  const [loading, setLoading] = useState(false);
  const [generatedResult, setGeneratedResult] = useState<GeneratedResult | null>(null);
  const [strategyReview, setStrategyReview] = useState<FunnelStrategy | null>(null);

  const handleGenerate = async () => {
    if (!prompt.trim()) {
      toast.error('Descreva o funil desejado antes de gerar.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/flows/ai-generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, mode: 'strategy' }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Falha ao gerar funil com IA');
      }

      const data = (await res.json()) as { strategy: FunnelStrategy };
      setStrategyReview(data.strategy);
      toast.success('Estratégia identificada. Revise antes de gerar os blocos.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao gerar funil');
    } finally {
      setLoading(false);
    }
  };

  const handleGenerateFlow = async () => {
    if (!strategyReview) return;
    setLoading(true);
    try {
      const res = await fetch('/api/flows/ai-generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, strategy: strategyReview, mode: 'generate' }),
      });
      const data = (await res.json()) as GeneratedResult & { error?: string };
      if (!res.ok || !Array.isArray(data.nodes) || data.nodes.length === 0) throw new Error(data.error || 'A IA não retornou blocos válidos para o funil.');
      setGeneratedResult(data);
      setStrategyReview(null);
      toast.success('Funil estratégico gerado com sucesso!');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao gerar funil');
    } finally {
      setLoading(false);
    }
  };

  const handleDownloadTypebot = () => {
    if (!generatedResult?.typebot_json) {
      toast.error('Nenhum arquivo Typebot disponível para download.');
      return;
    }
    const blob = new Blob([JSON.stringify(generatedResult.typebot_json, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const cleanName = (generatedResult.name || 'funil')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    a.download = `${cleanName}-typebot.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Arquivo Typebot (.json) baixado com sucesso!');
  };

  const handleApply = () => {
    if (!generatedResult) return;
    onFlowGenerated({
      name: generatedResult.name,
      trigger_config: generatedResult.trigger_config,
      nodes: generatedResult.nodes,
    });
    toast.success('Funil aplicado com sucesso no construtor!');
    onOpenChange(false);
    setGeneratedResult(null);
    setPrompt('');
  };

  const handleClose = (newOpen: boolean) => {
    if (!loading) {
      onOpenChange(newOpen);
      if (!newOpen) {
        setGeneratedResult(null);
      }
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-[620px] border-primary/20 bg-background/95 backdrop-blur-md">
        {strategyReview ? (
          <div className="flex flex-col gap-4 py-2">
            <DialogHeader>
              <DialogTitle className="text-xl font-bold">Revise a estratégia do funil</DialogTitle>
              <DialogDescription>A IA identificou esta estratégia. Confirme para gerar os blocos e ramificações.</DialogDescription>
            </DialogHeader>
            <div className="grid gap-3 rounded-xl border border-primary/20 bg-primary/5 p-4 text-sm">
              <div><strong>Segmento:</strong> {strategyReview.segment}</div>
              <div><strong>Público:</strong> {strategyReview.audience}</div>
              <div><strong>Objetivo:</strong> {strategyReview.objective}</div>
              <div><strong>Arquitetura:</strong> {strategyReview.architecture}</div>
              <div><strong>Oferta:</strong> {strategyReview.offer}</div>
              <div><strong>Qualificação:</strong> {strategyReview.qualificationCriteria.join(' • ')}</div>
              <div><strong>CTA principal:</strong> {strategyReview.primaryCta}</div>
              <div><strong>Roteamento:</strong> {strategyReview.leadRouting}</div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setStrategyReview(null)} disabled={loading}>Editar prompt</Button>
              <Button type="button" onClick={handleGenerateFlow} disabled={loading} className="gap-2 bg-primary text-primary-foreground">
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wand2 className="h-4 w-4" />} Gerar funil estratégico
              </Button>
            </DialogFooter>
          </div>
        ) : generatedResult ? (
          // ---- Tela de Confirmação & Exportação Typebot ----
          <div className="flex flex-col gap-4 py-2">
            <DialogHeader>
              <div className="flex items-center gap-2 text-emerald-400">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/10">
                  <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                </span>
                <DialogTitle className="text-xl font-bold text-foreground">
                  Funil Gerado com Sucesso!
                </DialogTitle>
              </div>
              <DialogDescription className="text-muted-foreground pt-1">
                A IA estruturou todos os blocos, botões, variáveis e integrações.
                Você pode baixar o arquivo do Typebot ou aplicá-lo diretamente no WACRM.
              </DialogDescription>
            </DialogHeader>

            <div className="rounded-xl border border-border/60 bg-muted/30 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Workflow className="h-4 w-4 text-primary" />
                  <span className="font-semibold text-foreground text-sm">
                    {generatedResult.name}
                  </span>
                </div>
                {generatedResult.commercial_review && (
                  <div className="text-xs text-muted-foreground">
                    Qualidade comercial: <span className="font-semibold text-foreground">{generatedResult.commercial_review.score}/100</span>
                    {generatedResult.commercial_review.issues.length > 0 && <div className="mt-1 text-amber-300">{generatedResult.commercial_review.issues.join(' ')}</div>}
                  </div>
                )}
                <Badge variant="outline" className="border-primary/40 text-primary bg-primary/5 text-xs">
                  {generatedResult.nodes.length} blocos
                </Badge>
              </div>

              {generatedResult.trigger_config?.keywords && (
                <div className="text-xs text-muted-foreground flex flex-wrap items-center gap-1.5">
                  <span className="font-medium text-foreground/80">Palavras-chave:</span>
                  {(generatedResult.trigger_config.keywords as string[]).map((kw, i) => (
                    <span key={i} className="rounded bg-muted px-1.5 py-0.5 text-foreground/70 font-mono text-[11px]">
                      {kw}
                    </span>
                  ))}
                </div>
              )}

              <div className="rounded-lg bg-background/70 border border-border/40 p-2.5 text-xs text-muted-foreground flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <FileCode className="h-4 w-4 text-blue-400" />
                  <span>Compatível com Typebot oficial v2/v3 e WACRM</span>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleDownloadTypebot}
                  className="h-7 gap-1.5 text-xs border-blue-500/30 text-blue-400 hover:bg-blue-500/10"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Baixar .json</span>
                </Button>
              </div>
            </div>

            <DialogFooter className="flex flex-col-reverse sm:flex-row sm:justify-between gap-2 pt-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setGeneratedResult(null)}
                className="gap-1.5 text-xs text-muted-foreground hover:text-foreground"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Editar Prompt</span>
              </Button>

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleDownloadTypebot}
                  className="gap-1.5 border-border text-foreground hover:bg-muted"
                >
                  <Download className="h-4 w-4" />
                  <span>Baixar Typebot</span>
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={handleApply}
                  className="gap-1.5 bg-primary text-primary-foreground hover:bg-primary/90 font-medium"
                >
                  <Sparkles className="h-4 w-4" />
                  <span>Aplicar no Construtor</span>
                </Button>
              </div>
            </DialogFooter>
          </div>
        ) : (
          // ---- Tela de Entrada de Prompt ----
          <>
            <DialogHeader>
              <div className="flex items-center gap-2 text-primary">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10">
                  <Sparkles className="h-5 w-5 text-primary" />
                </span>
                <DialogTitle className="text-xl font-bold">
                  Criar Funil com Inteligência Artificial
                </DialogTitle>
              </div>
              <DialogDescription className="text-muted-foreground pt-1">
                Descreva seu objetivo em linguagem natural. A IA criará todos os blocos,
                perguntas, botões interativos e ramificações prontas para uso.
              </DialogDescription>
            </DialogHeader>

            <div className="flex flex-col gap-4 py-3">
              <Textarea
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Ex: Crie um funil no Typebot para vender e entregar consultas de tarô por IA com abertura, temas, pagamento Pix, sorteio sem repetição e interpretação de cartas..."
                className="min-h-[140px] resize-none border-muted-foreground/20 focus-visible:border-primary focus-visible:ring-primary/20 text-sm leading-relaxed"
                disabled={loading}
              />

              <div className="flex flex-col gap-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                  <Lightbulb className="h-3.5 w-3.5 text-amber-400" />
                  <span>Exemplos prontos para testar:</span>
                </div>
                <div className="flex flex-col gap-1.5">
                  {EXAMPLE_PROMPTS.map((item, idx) => (
                    <button
                      key={idx}
                      type="button"
                      disabled={loading}
                      onClick={() => setPrompt(item)}
                      className="rounded-lg border border-border/40 bg-muted/30 px-3 py-1.5 text-left text-xs text-muted-foreground transition hover:border-primary/40 hover:bg-primary/5 hover:text-foreground line-clamp-2"
                    >
                      {item}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <DialogFooter className="gap-2 sm:gap-0">
              <Button
                type="button"
                variant="outline"
                onClick={() => handleClose(false)}
                disabled={loading}
              >
                Cancelar
              </Button>
              <Button
                type="button"
                onClick={handleGenerate}
                disabled={loading || !prompt.trim()}
                className="gap-2 bg-primary text-primary-foreground hover:bg-primary/90 font-medium"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Gerando arquitetura do funil...</span>
                  </>
                ) : (
                  <>
                    <Wand2 className="h-4 w-4" />
                    <span>Gerar Funil</span>
                  </>
                )}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
