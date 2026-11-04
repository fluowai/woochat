'use client';

import { useState } from 'react';
import {
  MessageSquare,
  Image as ImageIcon,
  Type,
  ListFilter,
  Menu,
  Play,
  GitFork,
  Tag,
  Headphones,
  Flag,
  GripVertical,
  ChevronLeft,
  ChevronRight,
  Layers,
  Sparkles,
} from 'lucide-react';
import { type NodeType } from './shared';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';

export interface SidebarBlockItem {
  type: NodeType;
  label: string;
  description: string;
  icon: typeof MessageSquare;
  colorClass: string;
  bgClass: string;
  borderClass: string;
}

export const SIDEBAR_SECTIONS: {
  title: string;
  description: string;
  blocks: SidebarBlockItem[];
}[] = [
  {
    title: 'Mensagens (Bubbles)',
    description: 'Balões enviados pelo bot ao visitante',
    blocks: [
      {
        type: 'send_message',
        label: 'Texto',
        description: 'Envia mensagem de texto com formatação e emojis',
        icon: MessageSquare,
        colorClass: 'text-sky-400',
        bgClass: 'bg-sky-500/10',
        borderClass: 'hover:border-sky-500/50',
      },
      {
        type: 'send_media',
        label: 'Mídia / Arquivo',
        description: 'Envia imagem, vídeo ou documento em anexo',
        icon: ImageIcon,
        colorClass: 'text-violet-400',
        bgClass: 'bg-violet-500/10',
        borderClass: 'hover:border-violet-500/50',
      },
    ],
  },
  {
    title: 'Entradas (Inputs)',
    description: 'Perguntas e interações que coletam respostas',
    blocks: [
      {
        type: 'collect_input',
        label: 'Resposta em Texto',
        description: 'Pergunta aberta aguardando texto do lead',
        icon: Type,
        colorClass: 'text-teal-400',
        bgClass: 'bg-teal-500/10',
        borderClass: 'hover:border-teal-500/50',
      },
      {
        type: 'send_buttons',
        label: 'Botões de Opção',
        description: 'Até 3 botões rápidos para escolha direta',
        icon: ListFilter,
        colorClass: 'text-amber-400',
        bgClass: 'bg-amber-500/10',
        borderClass: 'hover:border-amber-500/50',
      },
      {
        type: 'send_list',
        label: 'Menu de Lista',
        description: 'Menu expansível com seções e itens',
        icon: Menu,
        colorClass: 'text-indigo-400',
        bgClass: 'bg-indigo-500/10',
        borderClass: 'hover:border-indigo-500/50',
      },
    ],
  },
  {
    title: 'Lógica & Ações',
    description: 'Regras, desvios e finalizações do funil',
    blocks: [
      {
        type: 'start',
        label: 'Início',
        description: 'Ponto inicial de entrada do fluxo',
        icon: Play,
        colorClass: 'text-emerald-400',
        bgClass: 'bg-emerald-500/10',
        borderClass: 'hover:border-emerald-500/50',
      },
      {
        type: 'condition',
        label: 'Condição (Se / Senão)',
        description: 'Ramifica o funil por regras de texto ou resposta',
        icon: GitFork,
        colorClass: 'text-fuchsia-400',
        bgClass: 'bg-fuchsia-500/10',
        borderClass: 'hover:border-fuchsia-500/50',
      },
      {
        type: 'set_tag',
        label: 'Aplicar Tag',
        description: 'Adiciona ou remove etiqueta no contato',
        icon: Tag,
        colorClass: 'text-yellow-400',
        bgClass: 'bg-yellow-500/10',
        borderClass: 'hover:border-yellow-500/50',
      },
      {
        type: 'handoff',
        label: 'Transbordo Humano',
        description: 'Transfere o atendimento para atendente da equipe',
        icon: Headphones,
        colorClass: 'text-orange-400',
        bgClass: 'bg-orange-500/10',
        borderClass: 'hover:border-orange-500/50',
      },
      {
        type: 'end',
        label: 'Encerrar Funil',
        description: 'Finaliza o atendimento e a conversa do fluxo',
        icon: Flag,
        colorClass: 'text-rose-400',
        bgClass: 'bg-rose-500/10',
        borderClass: 'hover:border-rose-500/50',
      },
    ],
  },
];

interface FlowSidebarProps {
  onAddNode: (type: NodeType) => void;
}

export function FlowSidebar({ onAddNode }: FlowSidebarProps) {
  const [collapsed, setCollapsed] = useState(false);

  const handleDragStart = (e: React.DragEvent, type: NodeType) => {
    e.dataTransfer.setData('application/woodesk-node-type', type);
    e.dataTransfer.effectAllowed = 'copy';
  };

  return (
    <aside
      className={cn(
        "shrink-0 h-full border-r border-border/80 bg-card/80 backdrop-blur-md flex flex-col z-10 select-none overflow-hidden transition-[width] duration-300 ease-in-out shadow-sm",
        collapsed ? "w-14" : "w-64"
      )}
    >
      {/* Header da Sidebar */}
      <div
        className={cn(
          "border-b border-border/60 flex items-center transition-all",
          collapsed ? "p-2 justify-center" : "p-3.5 justify-between"
        )}
      >
        {!collapsed ? (
          <>
            <div className="flex items-center gap-2">
              <div className="size-7 rounded-lg bg-primary/10 text-primary border border-primary/20 flex items-center justify-center">
                <Layers className="size-4" />
              </div>
              <div>
                <h3 className="text-xs font-bold text-foreground tracking-tight">
                  Blocos de Construção
                </h3>
                <p className="text-[10px] text-muted-foreground">
                  Arraste e solte no canvas
                </p>
              </div>
            </div>

            <Button
              variant="ghost"
              size="icon"
              onClick={() => setCollapsed(true)}
              className="h-7 w-7 text-muted-foreground hover:text-foreground rounded-lg"
              title="Recolher barra lateral (estilo sanfona)"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </Button>
          </>
        ) : (
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setCollapsed(false)}
            className="h-8 w-8 text-muted-foreground hover:text-foreground"
            title="Expandir barra de blocos (estilo sanfona)"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        )}
      </div>

      {/* Modo recolhido: trilho de ícones rápidos */}
      {collapsed ? (
        <div className="flex-1 overflow-y-auto py-3 px-1.5 flex flex-col items-center gap-2 custom-scrollbar">
          {SIDEBAR_SECTIONS.flatMap((s) => s.blocks).map((b) => {
            const Icon = b.icon;
            return (
              <div
                key={b.type}
                draggable
                onDragStart={(e) => handleDragStart(e, b.type)}
                onClick={() => onAddNode(b.type)}
                className={`size-8 rounded-lg flex items-center justify-center cursor-grab active:cursor-grabbing border border-border/50 ${b.bgClass} ${b.colorClass} hover:scale-110 active:scale-95 transition-all shadow-2xs`}
                title={`${b.label}: Arraste ou clique para adicionar`}
              >
                <Icon className="size-4" />
              </div>
            );
          })}
        </div>
      ) : (
        /* Lista de Blocos Categorizados */
        <div className="flex-1 overflow-y-auto p-3 space-y-4 custom-scrollbar">
          {SIDEBAR_SECTIONS.map((section) => (
            <div key={section.title} className="space-y-1.5">
              <div className="flex items-center justify-between px-1">
                <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
                  {section.title}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-1.5">
                {section.blocks.map((block) => {
                  const Icon = block.icon;
                  return (
                    <div
                      key={block.type}
                      draggable
                      onDragStart={(e) => handleDragStart(e, block.type)}
                      onClick={() => onAddNode(block.type)}
                      className={`group relative flex items-center gap-2.5 p-2 rounded-xl border border-border/60 bg-muted/30 hover:bg-muted/70 hover:shadow-xs transition-all cursor-grab active:cursor-grabbing ${block.borderClass}`}
                    >
                      <div
                        className={`size-8 rounded-lg flex items-center justify-center shrink-0 border border-border/40 ${block.bgClass} ${block.colorClass} group-hover:scale-105 transition-transform`}
                      >
                        <Icon className="size-4" />
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-foreground truncate">
                            {block.label}
                          </span>
                          <GripVertical className="size-3 text-muted-foreground/40 group-hover:text-muted-foreground transition-colors" />
                        </div>
                        <p className="text-[10px] text-muted-foreground truncate">
                          {block.description}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Rodapé informativo */}
      {!collapsed && (
        <div className="p-2.5 border-t border-border/50 bg-muted/20 text-center">
          <span className="text-[10px] text-muted-foreground flex items-center justify-center gap-1 font-medium">
            <Sparkles className="size-3 text-primary" />
            Solte em qualquer lugar do fluxo
          </span>
        </div>
      )}
    </aside>
  );
}
