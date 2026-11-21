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
  Globe,
  Hash,
  AtSign,
  Phone,
  Calendar,
  Star,
  Upload,
  CreditCard,
  Clock,
  ArrowUpRight,
  Code,
  Radio,
  Briefcase,
  Mail,
  FileSpreadsheet,
  Smartphone,
  Split,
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
        description: 'Envia imagem, vídeo, áudio ou documento em anexo',
        icon: ImageIcon,
        colorClass: 'text-cyan-400',
        bgClass: 'bg-cyan-500/10',
        borderClass: 'hover:border-cyan-500/50',
      },
      {
        type: 'send_voice',
        label: 'Resposta por voz',
        description: 'Converte texto em nota de voz WooChat pelo Voicebox',
        icon: Headphones,
        colorClass: 'text-orange-400',
        bgClass: 'bg-orange-500/10',
        borderClass: 'hover:border-orange-500/50',
      },
      {
        type: 'embed',
        label: 'Incorporar Web',
        description: 'Incorpora iFrame, página web ou player interativo',
        icon: Globe,
        colorClass: 'text-blue-400',
        bgClass: 'bg-blue-500/10',
        borderClass: 'hover:border-blue-500/50',
      },
      {
        type: 'meta_flow',
        label: 'WhatsApp Flow (Meta)',
        description: 'Abre formulário interativo nativo do WhatsApp',
        icon: Smartphone,
        colorClass: 'text-primary',
        bgClass: 'bg-primary/10',
        borderClass: 'hover:border-primary/50',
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
        type: 'collect_number',
        label: 'Número',
        description: 'Coleta valor numérico com limites mínimo e máximo',
        icon: Hash,
        colorClass: 'text-teal-500',
        bgClass: 'bg-teal-500/10',
        borderClass: 'hover:border-teal-500/50',
      },
      {
        type: 'collect_email',
        label: 'E-mail',
        description: 'Validação automática de formato de e-mail do lead',
        icon: AtSign,
        colorClass: 'text-teal-400',
        bgClass: 'bg-teal-500/10',
        borderClass: 'hover:border-teal-500/50',
      },
      {
        type: 'collect_phone',
        label: 'Telefone',
        description: 'Captura número de telefone com DDI e DDD WhatsApp',
        icon: Phone,
        colorClass: 'text-emerald-400',
        bgClass: 'bg-emerald-500/10',
        borderClass: 'hover:border-emerald-500/50',
      },
      {
        type: 'collect_date',
        label: 'Data / Horário',
        description: 'Seletor de agendamento de data e horário',
        icon: Calendar,
        colorClass: 'text-amber-400',
        bgClass: 'bg-amber-500/10',
        borderClass: 'hover:border-amber-500/50',
      },
      {
        type: 'send_buttons',
        label: 'Botões de Opção',
        description: 'Botões rápidos na cor da marca para escolha direta',
        icon: ListFilter,
        colorClass: 'text-primary',
        bgClass: 'bg-primary/10',
        borderClass: 'hover:border-primary/50',
      },
      {
        type: 'send_list',
        label: 'Menu de Lista',
        description: 'Menu expansível com seções e opções detalhadas',
        icon: Menu,
        colorClass: 'text-indigo-400',
        bgClass: 'bg-indigo-500/10',
        borderClass: 'hover:border-indigo-500/50',
      },
      {
        type: 'rating',
        label: 'Avaliação / NPS',
        description: 'Escala de notas ou estrelas (1-5 ou 1-10)',
        icon: Star,
        colorClass: 'text-yellow-400',
        bgClass: 'bg-yellow-500/10',
        borderClass: 'hover:border-yellow-500/50',
      },
      {
        type: 'collect_file',
        label: 'Upload de Arquivo',
        description: 'Permite que o lead envie comprovantes, fotos ou docs',
        icon: Upload,
        colorClass: 'text-violet-400',
        bgClass: 'bg-violet-500/10',
        borderClass: 'hover:border-violet-500/50',
      },
      {
        type: 'payment',
        label: 'Pagamento / Pix',
        description: 'Gera link de pagamento e chave Pix para conversão direta',
        icon: CreditCard,
        colorClass: 'text-emerald-500',
        bgClass: 'bg-emerald-500/10',
        borderClass: 'hover:border-emerald-500/50',
      },
    ],
  },
  {
    title: 'Lógica & Controle',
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
        description: 'Ramifica o funil por regras de texto, tags ou respostas',
        icon: GitFork,
        colorClass: 'text-fuchsia-400',
        bgClass: 'bg-fuchsia-500/10',
        borderClass: 'hover:border-fuchsia-500/50',
      },
      {
        type: 'set_variable',
        label: 'Definir Variável',
        description: 'Grava valor fixo, cálculo ou dado em uma variável',
        icon: Layers,
        colorClass: 'text-indigo-400',
        bgClass: 'bg-indigo-500/10',
        borderClass: 'hover:border-indigo-500/50',
      },
      {
        type: 'wait_delay',
        label: 'Aguardar (Delay)',
        description: 'Pausa a execução por X segundos com digitação',
        icon: Clock,
        colorClass: 'text-amber-400',
        bgClass: 'bg-amber-500/10',
        borderClass: 'hover:border-amber-500/50',
      },
      {
        type: 'redirect',
        label: 'Redirecionar URL',
        description: 'Encaminha o lead para site, checkout ou página externa',
        icon: ArrowUpRight,
        colorClass: 'text-sky-400',
        bgClass: 'bg-sky-500/10',
        borderClass: 'hover:border-sky-500/50',
      },
      {
        type: 'code_script',
        label: 'Executar Código JS',
        description: 'Executa lógica JavaScript personalizada no navegador',
        icon: Code,
        colorClass: 'text-purple-400',
        bgClass: 'bg-purple-500/10',
        borderClass: 'hover:border-purple-500/50',
      },
      {
        type: 'ab_split',
        label: 'Teste A/B',
        description: 'Distribui tráfego entre ramos A e B com porcentagem',
        icon: Split,
        colorClass: 'text-primary',
        bgClass: 'bg-primary/10',
        borderClass: 'hover:border-primary/50',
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
  {
    title: 'Integrações & Ações',
    description: 'Conexões nativas e IA com nossa identidade visual',
    blocks: [
      {
        type: 'webhook',
        label: 'Webhook HTTP',
        description: 'Requisição HTTP (GET/POST/PUT) com headers e body JSON',
        icon: Radio,
        colorClass: 'text-primary',
        bgClass: 'bg-primary/10',
        borderClass: 'hover:border-primary/50',
      },
      {
        type: 'ai_chat',
        label: 'Inteligência Artificial',
        description: 'Respostas inteligentes via ChatGPT, Gemini ou Claude',
        icon: Sparkles,
        colorClass: 'text-primary',
        bgClass: 'bg-primary/10',
        borderClass: 'hover:border-primary/50',
      },
      {
        type: 'crm_lead',
        label: 'Criar Lead no CRM',
        description: 'Salva negócio automaticamente no Pipeline de Vendas',
        icon: Briefcase,
        colorClass: 'text-primary',
        bgClass: 'bg-primary/10',
        borderClass: 'hover:border-primary/50',
      },
      {
        type: 'send_email',
        label: 'Enviar E-mail',
        description: 'Dispara e-mail de alerta ou notificação para equipe',
        icon: Mail,
        colorClass: 'text-sky-400',
        bgClass: 'bg-sky-500/10',
        borderClass: 'hover:border-sky-500/50',
      },
      {
        type: 'google_sheets',
        label: 'Google Planilhas',
        description: 'Adiciona ou atualiza linha no Google Sheets em tempo real',
        icon: FileSpreadsheet,
        colorClass: 'text-emerald-500',
        bgClass: 'bg-emerald-500/10',
        borderClass: 'hover:border-emerald-500/50',
      },
      {
        type: 'set_tag',
        label: 'Aplicar Tag',
        description: 'Adiciona ou remove etiqueta no contato do CRM',
        icon: Tag,
        colorClass: 'text-pink-400',
        bgClass: 'bg-pink-500/10',
        borderClass: 'hover:border-pink-500/50',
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
