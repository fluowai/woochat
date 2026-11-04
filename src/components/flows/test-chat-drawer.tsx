'use client';

import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from '@/components/ui/sheet';
import { BotWebChat } from './bot-web-chat';
import { Badge } from '@/components/ui/badge';
import { Play, Sparkles } from 'lucide-react';
import type { BuilderNode } from './shared';

interface TestChatDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  flowName: string;
  nodes: BuilderNode[];
  entryNodeId?: string | null;
}

export function TestChatDrawer({
  open,
  onOpenChange,
  flowName,
  nodes,
  entryNodeId,
}: TestChatDrawerProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="w-full sm:max-w-md p-0 flex flex-col border-l border-border bg-background shadow-2xl"
      >
        <SheetHeader className="px-4 py-3 border-b border-border/60 bg-muted/30">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="size-7 rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center justify-center">
                <Play className="size-3.5 fill-emerald-500/20" />
              </div>
              <SheetTitle className="text-xs font-bold text-foreground flex items-center gap-2">
                <span>Simulador de Teste ao Vivo</span>
                <Badge variant="outline" className="border-emerald-500/30 bg-emerald-500/10 text-emerald-400 text-[9px]">
                  Prévia Real
                </Badge>
              </SheetTitle>
            </div>
          </div>
          <SheetDescription className="text-[11px] text-muted-foreground text-left">
            Interaja com o funil como um visitante real para validar cada bloco e resposta.
          </SheetDescription>
        </SheetHeader>

        <div className="flex-1 min-h-0">
          <BotWebChat
            flowName={flowName}
            nodes={nodes}
            entryNodeId={entryNodeId}
            isEmbedded={false}
          />
        </div>
      </SheetContent>
    </Sheet>
  );
}
