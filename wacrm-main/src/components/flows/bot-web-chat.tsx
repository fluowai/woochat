'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import {
  Send,
  RotateCcw,
  Sparkles,
  Bot,
  User,
  Paperclip,
  CheckCircle2,
  Headphones,
  ExternalLink,
  ChevronDown,
  Smile,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { WooChatLogo, WooChatMark } from '@/components/brand/wootech-logo';
import type { BuilderNode, NodeType } from './shared';

export interface ChatMessage {
  id: string;
  sender: 'bot' | 'user';
  text?: string;
  mediaUrl?: string;
  mediaType?: string;
  buttons?: Array<{ id: string; title: string; nextNodeKey: string }>;
  list?: {
    buttonLabel: string;
    sections: Array<{
      title?: string;
      rows: Array<{ id: string; title: string; description?: string; nextNodeKey: string }>;
    }>;
  };
  isHandoff?: boolean;
  isEnd?: boolean;
  timestamp: string;
}

interface BotWebChatProps {
  flowName: string;
  nodes: Array<BuilderNode | any>;
  entryNodeId?: string | null;
  onLeadCaptured?: (lead: { name?: string; phone?: string; response?: string }) => void;
  isEmbedded?: boolean;
}

export function BotWebChat({
  flowName,
  nodes = [],
  entryNodeId,
  isEmbedded = false,
}: BotWebChatProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isTyping, setIsTyping] = useState(false);
  const [awaitingInput, setAwaitingInput] = useState(false);
  const [inputPlaceholder, setInputPlaceholder] = useState('Digite sua resposta...');
  const [inputText, setInputText] = useState('');
  const [currentNodeKey, setCurrentNodeKey] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isTyping]);

  const getTimeString = () => {
    const now = new Date();
    return now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  // Find start node or entry node
  const getInitialNodeKey = useCallback((): string | null => {
    if (entryNodeId && nodes.some((n) => n.node_key === entryNodeId)) {
      return entryNodeId;
    }
    const startNode = nodes.find((n) => n.node_type === 'start');
    if (startNode) return startNode.node_key;
    return nodes[0]?.node_key || null;
  }, [entryNodeId, nodes]);

  // Execute node logic
  const executeNode = useCallback(
    async (nodeKey: string | null) => {
      if (!nodeKey) {
        setIsTyping(false);
        return;
      }

      const node = nodes.find((n) => n.node_key === nodeKey);
      if (!node) {
        setIsTyping(false);
        return;
      }

      setCurrentNodeKey(nodeKey);
      const config = node.config || {};

      switch (node.node_type) {
        case 'start': {
          const next = config.next_node_key || '';
          if (next) {
            executeNode(next);
          }
          break;
        }

        case 'send_message': {
          setIsTyping(true);
          await new Promise((r) => setTimeout(r, 600));
          setIsTyping(false);

          setMessages((prev) => [
            ...prev,
            {
              id: `msg-${Date.now()}-${Math.random()}`,
              sender: 'bot',
              text: config.text || '',
              timestamp: getTimeString(),
            },
          ]);

          if (config.next_node_key) {
            await new Promise((r) => setTimeout(r, 400));
            executeNode(config.next_node_key);
          }
          break;
        }

        case 'send_media': {
          setIsTyping(true);
          await new Promise((r) => setTimeout(r, 700));
          setIsTyping(false);

          setMessages((prev) => [
            ...prev,
            {
              id: `media-${Date.now()}-${Math.random()}`,
              sender: 'bot',
              text: config.caption || '',
              mediaUrl: config.media_url || '',
              mediaType: config.media_type || 'image',
              timestamp: getTimeString(),
            },
          ]);

          if (config.next_node_key) {
            await new Promise((r) => setTimeout(r, 400));
            executeNode(config.next_node_key);
          }
          break;
        }

        case 'send_buttons': {
          setIsTyping(true);
          await new Promise((r) => setTimeout(r, 600));
          setIsTyping(false);

          const rawButtons = Array.isArray(config.buttons) ? config.buttons : [];
          setMessages((prev) => [
            ...prev,
            {
              id: `btns-${Date.now()}-${Math.random()}`,
              sender: 'bot',
              text: config.text || '',
              buttons: rawButtons.map((b: any) => ({
                id: b.reply_id || b.title,
                title: b.title || 'Opção',
                nextNodeKey: b.next_node_key || '',
              })),
              timestamp: getTimeString(),
            },
          ]);
          setAwaitingInput(false);
          break;
        }

        case 'send_list': {
          setIsTyping(true);
          await new Promise((r) => setTimeout(r, 600));
          setIsTyping(false);

          const sections = Array.isArray(config.sections) ? config.sections : [];
          setMessages((prev) => [
            ...prev,
            {
              id: `list-${Date.now()}-${Math.random()}`,
              sender: 'bot',
              text: config.text || '',
              list: {
                buttonLabel: config.button_label || 'Selecione uma opção',
                sections: sections.map((s: any) => ({
                  title: s.title || '',
                  rows: Array.isArray(s.rows)
                    ? s.rows.map((r: any) => ({
                        id: r.reply_id || r.title,
                        title: r.title || 'Item',
                        description: r.description || '',
                        nextNodeKey: r.next_node_key || '',
                      }))
                    : [],
                })),
              },
              timestamp: getTimeString(),
            },
          ]);
          setAwaitingInput(false);
          break;
        }

        case 'collect_input': {
          setIsTyping(true);
          await new Promise((r) => setTimeout(r, 600));
          setIsTyping(false);

          if (config.prompt_text) {
            setMessages((prev) => [
              ...prev,
              {
                id: `prompt-${Date.now()}-${Math.random()}`,
                sender: 'bot',
                text: config.prompt_text,
                timestamp: getTimeString(),
              },
            ]);
          }

          setAwaitingInput(true);
          setInputPlaceholder(config.placeholder || 'Digite sua resposta...');
          setTimeout(() => inputRef.current?.focus(), 200);
          break;
        }

        case 'condition': {
          // If condition has true_next_node_key or next_node_key
          const nextTrue = config.true_next_node_key || config.next_node_key;
          executeNode(nextTrue || null);
          break;
        }

        case 'set_tag': {
          // Silent tag assignment, advance
          if (config.next_node_key) {
            executeNode(config.next_node_key);
          }
          break;
        }

        case 'handoff': {
          setIsTyping(true);
          await new Promise((r) => setTimeout(r, 500));
          setIsTyping(false);

          setMessages((prev) => [
            ...prev,
            {
              id: `handoff-${Date.now()}`,
              sender: 'bot',
              text: 'Seu atendimento foi encaminhado para a nossa equipe. Em instantes um atendente entrará em contato!',
              isHandoff: true,
              timestamp: getTimeString(),
            },
          ]);
          setAwaitingInput(false);
          break;
        }

        case 'end': {
          setIsTyping(true);
          await new Promise((r) => setTimeout(r, 400));
          setIsTyping(false);

          setMessages((prev) => [
            ...prev,
            {
              id: `end-${Date.now()}`,
              sender: 'bot',
              text: 'Atendimento finalizado com sucesso. Obrigado!',
              isEnd: true,
              timestamp: getTimeString(),
            },
          ]);
          setAwaitingInput(false);
          break;
        }

        default: {
          setIsTyping(false);
          break;
        }
      }
    },
    [nodes]
  );

  // Initialize and start conversation
  const restartChat = useCallback(() => {
    setMessages([]);
    setIsTyping(false);
    setAwaitingInput(false);
    setInputText('');

    const initialKey = getInitialNodeKey();
    if (initialKey) {
      executeNode(initialKey);
    }
  }, [getInitialNodeKey, executeNode]);

  useEffect(() => {
    if (nodes && nodes.length > 0) {
      restartChat();
    }
  }, [nodes.length]);

  // Handle user clicks on button
  const handleButtonClick = (button: { id: string; title: string; nextNodeKey: string }) => {
    setMessages((prev) => [
      ...prev,
      {
        id: `user-btn-${Date.now()}`,
        sender: 'user',
        text: button.title,
        timestamp: getTimeString(),
      },
    ]);

    if (button.nextNodeKey) {
      executeNode(button.nextNodeKey);
    }
  };

  // Handle text submit from user
  const handleSendText = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!inputText.trim()) return;

    const userText = inputText.trim();
    setInputText('');
    setAwaitingInput(false);

    setMessages((prev) => [
      ...prev,
      {
        id: `user-msg-${Date.now()}`,
        sender: 'user',
        text: userText,
        timestamp: getTimeString(),
      },
    ]);

    const currentNode = nodes.find((n) => n.node_key === currentNodeKey);
    if (currentNode && currentNode.config?.next_node_key) {
      setTimeout(() => {
        executeNode(currentNode.config.next_node_key);
      }, 500);
    }
  };

  return (
    <div className={`flex flex-col h-full bg-background border border-border overflow-hidden ${isEmbedded ? 'rounded-2xl shadow-xl' : ''}`}>
      {/* Top Header Bar */}
      <div className="px-4 py-3 border-b border-border bg-card/90 backdrop-blur-md flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <div className="relative">
            <div className="size-10 rounded-full bg-primary/10 text-primary border border-primary/20 flex items-center justify-center font-bold">
              <Bot className="size-5" />
            </div>
            <span className="absolute bottom-0 right-0 size-3 rounded-full bg-emerald-500 ring-2 ring-background"></span>
          </div>
          <div>
            <h3 className="text-sm font-bold text-foreground leading-none">
              {flowName || 'Atendente Virtual'}
            </h3>
            <p className="text-[11px] text-emerald-400 font-medium flex items-center gap-1 mt-1">
              <span className="size-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
              Online agora
            </p>
          </div>
        </div>

        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={restartChat}
          className="text-xs gap-1.5 text-muted-foreground hover:text-foreground h-8 px-2.5 rounded-lg"
          title="Reiniciar conversa"
        >
          <RotateCcw className="size-3.5" />
          <span>Reiniciar</span>
        </Button>
      </div>

      {/* Messages Stream */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4 custom-scrollbar bg-radial from-muted/20 via-background to-background">
        {messages.map((msg) => {
          const isBot = msg.sender === 'bot';
          return (
            <div
              key={msg.id}
              className={`flex flex-col ${isBot ? 'items-start' : 'items-end'} animate-in fade-in-50 slide-in-from-bottom-2 duration-300`}
            >
              <div
                className={`max-w-[85%] sm:max-w-[75%] rounded-2xl px-4 py-3 text-xs leading-relaxed shadow-xs ${
                  isBot
                    ? 'bg-card border border-border/80 text-foreground rounded-tl-xs'
                    : 'bg-primary text-primary-foreground rounded-tr-xs shadow-md shadow-primary/10'
                }`}
              >
                {/* Media Image / Video */}
                {msg.mediaUrl && (
                  <div className="mb-2.5 rounded-xl overflow-hidden border border-border/50 max-h-60 bg-black/10">
                    <img
                      src={msg.mediaUrl}
                      alt="Mídia"
                      className="w-full h-auto object-cover max-h-60"
                      onError={(e) => {
                        (e.target as HTMLElement).style.display = 'none';
                      }}
                    />
                  </div>
                )}

                {/* Text Content */}
                {msg.text && (
                  <p className="whitespace-pre-wrap break-words">{msg.text}</p>
                )}

                {/* Status Badges for Handoff / End */}
                {msg.isHandoff && (
                  <div className="mt-2 pt-2 border-t border-border/50 flex items-center gap-1.5 text-[11px] text-amber-400 font-semibold">
                    <Headphones className="size-3.5" />
                    <span>Equipe notificada</span>
                  </div>
                )}
                {msg.isEnd && (
                  <div className="mt-2 pt-2 border-t border-border/50 flex items-center gap-1.5 text-[11px] text-emerald-400 font-semibold">
                    <CheckCircle2 className="size-3.5" />
                    <span>Fluxo concluído</span>
                  </div>
                )}

                {/* Timestamp */}
                <div
                  className={`text-[9px] mt-1.5 flex justify-end ${
                    isBot ? 'text-muted-foreground/60' : 'text-primary-foreground/70'
                  }`}
                >
                  {msg.timestamp}
                </div>
              </div>

              {/* Interactive Buttons (Option pills) */}
              {isBot && msg.buttons && msg.buttons.length > 0 && (
                <div className="mt-2.5 flex flex-wrap gap-2 max-w-[85%] sm:max-w-[75%]">
                  {msg.buttons.map((btn) => (
                    <button
                      key={btn.id}
                      type="button"
                      onClick={() => handleButtonClick(btn)}
                      className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-card hover:bg-primary hover:text-primary-foreground text-foreground border border-border/80 hover:border-primary/40 shadow-xs hover:shadow-md transition-all active:scale-95 text-left"
                    >
                      {btn.title}
                    </button>
                  ))}
                </div>
              )}

              {/* Interactive List Sections */}
              {isBot && msg.list && msg.list.sections.length > 0 && (
                <div className="mt-2.5 flex flex-col gap-1.5 w-full max-w-[85%] sm:max-w-[75%]">
                  {msg.list.sections.flatMap((s) => s.rows).map((row) => (
                    <button
                      key={row.id}
                      type="button"
                      onClick={() =>
                        handleButtonClick({
                          id: row.id,
                          title: row.title,
                          nextNodeKey: row.nextNodeKey,
                        })
                      }
                      className="p-2.5 rounded-xl text-xs bg-card hover:bg-primary hover:text-primary-foreground text-foreground border border-border/80 transition-all text-left shadow-xs flex flex-col"
                    >
                      <span className="font-semibold">{row.title}</span>
                      {row.description && (
                        <span className="text-[10px] text-muted-foreground line-clamp-1">
                          {row.description}
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}

        {/* Typing Indicator */}
        {isTyping && (
          <div className="flex items-center gap-1.5 p-3 rounded-2xl bg-card border border-border/80 w-fit text-muted-foreground text-xs shadow-xs animate-in fade-in">
            <span className="size-2 rounded-full bg-primary/60 animate-bounce [animation-delay:-0.3s]"></span>
            <span className="size-2 rounded-full bg-primary/60 animate-bounce [animation-delay:-0.15s]"></span>
            <span className="size-2 rounded-full bg-primary/60 animate-bounce"></span>
            <span className="text-[11px] ml-1 font-medium">Digitando...</span>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Input bar */}
      <div className="p-3 border-t border-border bg-card/80 backdrop-blur-md shrink-0">
        <form onSubmit={handleSendText} className="flex items-center gap-2">
          <Input
            ref={inputRef}
            type="text"
            disabled={!awaitingInput}
            placeholder={
              awaitingInput
                ? inputPlaceholder
                : 'Aguarde a interação ou escolha uma opção acima...'
            }
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            className="flex-1 text-xs bg-muted/40 h-10 rounded-xl"
          />

          <Button
            type="submit"
            disabled={!awaitingInput || !inputText.trim()}
            className="h-10 w-10 p-0 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground shrink-0 shadow-sm"
          >
            <Send className="size-4" />
          </Button>
        </form>

        {/* 100% White-Label Footer */}
        <div className="mt-2 text-center">
          <span className="text-[10px] text-muted-foreground/60 flex items-center justify-center gap-1">
            <span>Powered by</span>
            <span className="font-semibold text-foreground/80">WooChat</span>
          </span>
        </div>
      </div>
    </div>
  );
}
