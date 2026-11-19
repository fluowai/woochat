'use client';

import { useState } from 'react';
import { Sparkles, Loader2, Wand2, Lightbulb } from 'lucide-react';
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

const EXAMPLE_PROMPTS = [
  'Funil de vendas para Imobiliária: pergunta se quer comprar ou alugar, faixa de valor, nome e telefone para corretor.',
  'Atendimento e agendamento para Clínica Médica: triagem de sintomas, horários preferidos e convênio.',
  'Qualificação B2B: tamanho da empresa, faturamento atual, principal desafio e agendamento de demonstração.',
  'Pesquisa de satisfação e NPS pós-venda com cupom de desconto para próxima compra.',
];

export function AiGenerateModal({
  open,
  onOpenChange,
  onFlowGenerated,
}: AiGenerateModalProps) {
  const [prompt, setPrompt] = useState('');
  const [loading, setLoading] = useState(false);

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
        body: JSON.stringify({ prompt }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Falha ao gerar funil com IA');
      }

      const data = await res.json();
      if (!data.nodes || !Array.isArray(data.nodes) || data.nodes.length === 0) {
        throw new Error('A IA não retornou blocos válidos para o funil.');
      }

      onFlowGenerated(data);
      toast.success('Funil gerado com sucesso!');
      onOpenChange(false);
      setPrompt('');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao gerar funil');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[580px] border-primary/20 bg-background/95 backdrop-blur-md">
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
            placeholder="Ex: Crie um funil de qualificação de leads para curso online de inglês. Pergunte o nível atual, tempo disponível e envie o link de matrícula com bônus..."
            className="min-h-[130px] resize-none border-muted-foreground/20 focus-visible:border-primary focus-visible:ring-primary/20 text-sm leading-relaxed"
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
                  className="rounded-lg border border-border/40 bg-muted/30 px-3 py-1.5 text-left text-xs text-muted-foreground transition hover:border-primary/40 hover:bg-primary/5 hover:text-foreground"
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
            onClick={() => onOpenChange(false)}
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
      </DialogContent>
    </Dialog>
  );
}
