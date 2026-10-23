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
  CheckCheck,
  Search,
  Phone,
  MoreVertical,
  SlidersHorizontal,
  Smartphone,
  Monitor,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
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
  flowId?: string;
  flowName: string;
  nodes: Array<BuilderNode | any>;
  entryNodeId?: string | null;
  initialViewMode?: 'whatsapp' | 'clean';
  onLeadCaptured?: (lead: { name?: string; phone?: string; response?: string; variables?: Record<string, string> }) => void;
  isEmbedded?: boolean;
}

/**
 * Replace {{vars.name}}, {{name}}, {{vars.nome}}, etc. with captured values.
 */
function interpolateVariables(template: string | undefined, vars: Record<string, string>): string {
  if (!template) return '';
  return template.replace(/\{\{\s*(?:vars?\.)?([a-zA-Z0-9_.-]+)\s*\}\}/gi, (match, rawKey) => {
    const key = rawKey.trim();
    if (vars[key] !== undefined && vars[key] !== '') return vars[key];
    const lower = key.toLowerCase();
    if (vars[lower] !== undefined && vars[lower] !== '') return vars[lower];
    if (lower === 'name' && vars['nome']) return vars['nome'];
    if (lower === 'nome' && vars['name']) return vars['name'];
    if (lower === 'email' && vars['e-mail']) return vars['e-mail'];
    if (lower === 'e-mail' && vars['email']) return vars['email'];
    if (lower === 'company' && vars['empresa']) return vars['empresa'];
    if (lower === 'empresa' && vars['company']) return vars['company'];
    if (lower === 'phone' && vars['telefone']) return vars['telefone'];
    if (lower === 'telefone' && vars['phone']) return vars['phone'];
    return '';
  });
}

export function BotWebChat({
  flowId,
  flowName,
  nodes = [],
  entryNodeId,
  initialViewMode = 'whatsapp',
  onLeadCaptured,
  isEmbedded = false,
}: BotWebChatProps) {
  const [viewMode, setViewMode] = useState<'whatsapp' | 'clean'>(initialViewMode);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isTyping, setIsTyping] = useState(false);
  const [awaitingInput, setAwaitingInput] = useState(false);
  const [inputPlaceholder, setInputPlaceholder] = useState('Digite sua resposta...');
  const [inputText, setInputText] = useState('');
  const [currentNodeKey, setCurrentNodeKey] = useState<string | null>(null);

  // Variables captured from lead (e.g. name, email, company, phone)
  const [variables, setVariables] = useState<Record<string, string>>({});
  const varsRef = useRef<Record<string, string>>({});

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const leadSyncedRef = useRef(false);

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

  // Sync captured lead data to CRM Pipeline via POST /api/bot/[id]
  const syncLeadToCrm = useCallback(
    async (currentVars: Record<string, string>) => {
      if (!flowId) return;
      try {
        await fetch(`/api/bot/${flowId}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: currentVars.name || currentVars.nome || undefined,
            email: currentVars.email || currentVars['e-mail'] || undefined,
            company: currentVars.company || currentVars.empresa || undefined,
            phone: currentVars.phone || currentVars.telefone || undefined,
            variables: currentVars,
          }),
        });
        leadSyncedRef.current = true;
      } catch (err) {
        console.warn('[BotWebChat] Non-fatal error syncing lead to CRM pipeline:', err);
      }
    },
    [flowId]
  );

  // Find start node or entry node
  const getInitialNodeKey = useCallback((): string | null => {
    if (entryNodeId && nodes.some((n) => n.node_key === entryNodeId)) {
      return entryNodeId;
    }
    const startNode = nodes.find((n) => n.node_type === 'start');
    if (startNode) return startNode.node_key;
    return nodes[0]?.node_key || null;
  }, [entryNodeId, nodes]);

  // Execute node logic with variable interpolation
  const executeNode = useCallback(
    async (nodeKey: string | null, activeVars?: Record<string, string>) => {
      if (!nodeKey) {
        setIsTyping(false);
        return;
      }

      const node = nodes.find((n) => n.node_key === nodeKey);
      if (!node) {
        setIsTyping(false);
        return;
      }

      const currentVars = activeVars || varsRef.current;
      setCurrentNodeKey(nodeKey);
      const config = node.config || {};

      switch (node.node_type) {
        case 'start': {
          const next = config.next_node_key || '';
          if (next) {
            executeNode(next, currentVars);
          }
          break;
        }

        case 'send_message': {
          setIsTyping(true);
          await new Promise((r) => setTimeout(r, 600));
          setIsTyping(false);

          const renderedText = interpolateVariables(config.text, currentVars);

          setMessages((prev) => [
            ...prev,
            {
              id: `msg-${Date.now()}-${Math.random()}`,
              sender: 'bot',
              text: renderedText,
              timestamp: getTimeString(),
            },
          ]);

          if (config.next_node_key) {
            await new Promise((r) => setTimeout(r, 400));
            executeNode(config.next_node_key, currentVars);
          }
          break;
        }

        case 'send_media': {
          setIsTyping(true);
          await new Promise((r) => setTimeout(r, 700));
          setIsTyping(false);

          const renderedCaption = interpolateVariables(config.caption, currentVars);

          setMessages((prev) => [
            ...prev,
            {
              id: `media-${Date.now()}-${Math.random()}`,
              sender: 'bot',
              text: renderedCaption,
              mediaUrl: config.media_url || '',
              mediaType: config.media_type || 'image',
              timestamp: getTimeString(),
            },
          ]);

          if (config.next_node_key) {
            await new Promise((r) => setTimeout(r, 400));
            executeNode(config.next_node_key, currentVars);
          }
          break;
        }

        case 'send_buttons': {
          setIsTyping(true);
          await new Promise((r) => setTimeout(r, 600));
          setIsTyping(false);

          const rawButtons = Array.isArray(config.buttons) ? config.buttons : [];
          const renderedText = interpolateVariables(config.text, currentVars);

          setMessages((prev) => [
            ...prev,
            {
              id: `btns-${Date.now()}-${Math.random()}`,
              sender: 'bot',
              text: renderedText,
              buttons: rawButtons.map((b: any) => ({
                id: b.reply_id || b.title,
                title: interpolateVariables(b.title || 'Opção', currentVars),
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
          const renderedText = interpolateVariables(config.text, currentVars);

          setMessages((prev) => [
            ...prev,
            {
              id: `list-${Date.now()}-${Math.random()}`,
              sender: 'bot',
              text: renderedText,
              list: {
                buttonLabel: interpolateVariables(config.button_label || 'Selecione uma opção', currentVars),
                sections: sections.map((s: any) => ({
                  title: interpolateVariables(s.title || '', currentVars),
                  rows: Array.isArray(s.rows)
                    ? s.rows.map((r: any) => ({
                        id: r.reply_id || r.title,
                        title: interpolateVariables(r.title || 'Item', currentVars),
                        description: interpolateVariables(r.description || '', currentVars),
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
            const renderedPrompt = interpolateVariables(config.prompt_text, currentVars);
            setMessages((prev) => [
              ...prev,
              {
                id: `prompt-${Date.now()}-${Math.random()}`,
                sender: 'bot',
                text: renderedPrompt,
                timestamp: getTimeString(),
              },
            ]);
          }

          setAwaitingInput(true);
          const rawPlaceholder = config.placeholder || 'Digite sua resposta...';
          setInputPlaceholder(interpolateVariables(rawPlaceholder, currentVars));
          setTimeout(() => inputRef.current?.focus(), 200);
          break;
        }

        case 'condition': {
          const nextTrue = config.true_next_node_key || config.next_node_key;
          executeNode(nextTrue || null, currentVars);
          break;
        }

        case 'set_tag': {
          if (config.next_node_key) {
            executeNode(config.next_node_key, currentVars);
          }
          break;
        }

        case 'handoff': {
          setIsTyping(true);
          await new Promise((r) => setTimeout(r, 500));
          setIsTyping(false);

          const note = interpolateVariables(
            config.note || 'Seu atendimento foi encaminhado para a nossa equipe. Em instantes um atendente entrará em contato!',
            currentVars
          );

          setMessages((prev) => [
            ...prev,
            {
              id: `handoff-${Date.now()}`,
              sender: 'bot',
              text: note,
              isHandoff: true,
              timestamp: getTimeString(),
            },
          ]);
          setAwaitingInput(false);

          // Lead reached handoff — sync with pipeline
          syncLeadToCrm(currentVars);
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

          // Flow reached end — sync with pipeline
          syncLeadToCrm(currentVars);
          break;
        }

        default: {
          setIsTyping(false);
          break;
        }
      }
    },
    [nodes, syncLeadToCrm]
  );

  // Initialize and start conversation
  const restartChat = useCallback(() => {
    setMessages([]);
    setIsTyping(false);
    setAwaitingInput(false);
    setInputText('');
    setVariables({});
    varsRef.current = {};
    leadSyncedRef.current = false;

    const initialKey = getInitialNodeKey();
    if (initialKey) {
      executeNode(initialKey, {});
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
      executeNode(button.nextNodeKey, varsRef.current);
    }
  };

  // Handle text submit from user
  const handleSendText = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!inputText.trim()) return;

    const userText = inputText.trim();
    setInputText('');
    setAwaitingInput(false);

    // 1. Determine key under which to capture user input
    const currentNode = nodes.find((n) => n.node_key === currentNodeKey);
    let targetVarKey = currentNode?.config?.var_key?.trim();

    if (!targetVarKey) {
      const promptLower = (currentNode?.config?.prompt_text || '').toLowerCase();
      const nodeKeyLower = (currentNodeKey || '').toLowerCase();
      if (promptLower.includes('nome') || promptLower.includes('name') || nodeKeyLower.includes('name') || nodeKeyLower.includes('nome')) {
        targetVarKey = 'name';
      } else if (promptLower.includes('email') || promptLower.includes('e-mail') || nodeKeyLower.includes('email')) {
        targetVarKey = 'email';
      } else if (promptLower.includes('empresa') || promptLower.includes('company') || nodeKeyLower.includes('company')) {
        targetVarKey = 'company';
      } else if (promptLower.includes('telefone') || promptLower.includes('whatsapp') || promptLower.includes('celular') || nodeKeyLower.includes('phone')) {
        targetVarKey = 'phone';
      } else {
        targetVarKey = 'answer';
      }
    }

    // 2. Normalize and save variables (support {{vars.name}}, {{name}}, {{vars.nome}}, etc.)
    const updatedVars: Record<string, string> = {
      ...varsRef.current,
      [targetVarKey]: userText,
      [`vars.${targetVarKey}`]: userText,
    };

    // Canonical alias mappings
    const targetLower = targetVarKey.toLowerCase();
    if (targetLower === 'name' || targetLower === 'nome') {
      updatedVars['name'] = userText;
      updatedVars['nome'] = userText;
      updatedVars['vars.name'] = userText;
      updatedVars['vars.nome'] = userText;
    } else if (targetLower === 'email' || targetLower === 'e-mail') {
      updatedVars['email'] = userText;
      updatedVars['e-mail'] = userText;
      updatedVars['vars.email'] = userText;
    } else if (targetLower === 'company' || targetLower === 'empresa') {
      updatedVars['company'] = userText;
      updatedVars['empresa'] = userText;
      updatedVars['vars.company'] = userText;
    } else if (targetLower === 'phone' || targetLower === 'telefone' || targetLower === 'whatsapp') {
      updatedVars['phone'] = userText;
      updatedVars['telefone'] = userText;
      updatedVars['vars.phone'] = userText;
    }

    varsRef.current = updatedVars;
    setVariables(updatedVars);

    // Notify listener and sync with CRM pipeline
    onLeadCaptured?.({
      name: updatedVars.name,
      phone: updatedVars.phone,
      response: userText,
      variables: updatedVars,
    });
    syncLeadToCrm(updatedVars);

    // 3. Append user message bubble
    setMessages((prev) => [
      ...prev,
      {
        id: `user-msg-${Date.now()}`,
        sender: 'user',
        text: userText,
        timestamp: getTimeString(),
      },
    ]);

    // 4. Advance flow to next node with updated variables
    if (currentNode && currentNode.config?.next_node_key) {
      setTimeout(() => {
        executeNode(currentNode.config.next_node_key, updatedVars);
      }, 500);
    }
  };

  const isWhatsApp = viewMode === 'whatsapp';

  return (
    <div
      className={`flex flex-col h-full w-full select-text transition-colors duration-200 overflow-hidden ${
        isWhatsApp
          ? 'bg-[#0b141a] text-[#e9edef]'
          : 'bg-background text-foreground'
      } ${isEmbedded ? 'rounded-2xl shadow-2xl' : ''}`}
    >
      {/* ======================================================== */}
      {/* HEADER BAR                                                */}
      {/* ======================================================== */}
      <div
        className={`px-4 py-3 flex items-center justify-between shrink-0 border-b select-none ${
          isWhatsApp
            ? 'bg-[#202c33] border-[#2a3942] text-[#e9edef]'
            : 'bg-card/95 backdrop-blur-md border-border'
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="relative shrink-0">
            <div
              className={`size-10 sm:size-11 rounded-full flex items-center justify-center font-bold overflow-hidden shadow-xs ${
                isWhatsApp
                  ? 'bg-[#00a884]/20 text-[#00a884] ring-1 ring-[#00a884]/40'
                  : 'bg-primary/10 text-primary border border-primary/20'
              }`}
            >
              <Bot className="size-5 sm:size-6" />
            </div>
            <span className="absolute bottom-0 right-0 size-3 rounded-full bg-emerald-500 ring-2 ring-[#202c33]"></span>
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h3 className="text-sm sm:text-base font-semibold truncate leading-none">
                {flowName || 'Atendente Virtual'}
              </h3>
              {isWhatsApp && (
                <span className="hidden sm:inline-block px-1.5 py-0.5 text-[9px] font-bold rounded bg-[#00a884]/20 text-[#00a884] uppercase tracking-wider">
                  Oficial
                </span>
              )}
            </div>
            <p className="text-[11px] text-emerald-400 font-medium flex items-center gap-1 mt-1">
              <span className="size-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
              Online agora
            </p>
          </div>
        </div>

        {/* Right Action Tools: Model Switcher & Restart */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          {/* Switcher Toggle (WhatsApp Web vs Clean Expandido) */}
          <div
            className={`flex items-center rounded-xl p-0.5 border text-xs ${
              isWhatsApp
                ? 'bg-[#111b21] border-[#2a3942]'
                : 'bg-muted/60 border-border'
            }`}
          >
            <button
              type="button"
              onClick={() => setViewMode('whatsapp')}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-lg font-medium transition-all text-[11px] ${
                viewMode === 'whatsapp'
                  ? 'bg-[#00a884] text-white shadow-xs font-semibold'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
              title="Visualização estilo WhatsApp Web"
            >
              <span>WhatsApp Web</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('clean')}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-lg font-medium transition-all text-[11px] ${
                viewMode === 'clean'
                  ? 'bg-primary text-primary-foreground shadow-xs font-semibold'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
              title="Visualização moderna WooChat / Typebot"
            >
              <span>Clean</span>
            </button>
          </div>

          {isWhatsApp && (
            <div className="hidden md:flex items-center text-[#aebac1] gap-1 px-1">
              <button
                type="button"
                className="p-1.5 rounded-full hover:bg-[#374248] transition-colors"
                title="Pesquisar"
              >
                <Search className="size-4" />
              </button>
              <button
                type="button"
                className="p-1.5 rounded-full hover:bg-[#374248] transition-colors"
                title="Mais opções"
              >
                <MoreVertical className="size-4" />
              </button>
            </div>
          )}

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={restartChat}
            className={`text-xs gap-1.5 h-8 px-2.5 rounded-lg ${
              isWhatsApp
                ? 'text-[#aebac1] hover:text-[#e9edef] hover:bg-[#374248]'
                : 'text-muted-foreground hover:text-foreground'
            }`}
            title="Reiniciar conversa"
          >
            <RotateCcw className="size-3.5" />
            <span className="hidden sm:inline">Reiniciar</span>
          </Button>
        </div>
      </div>

      {/* ======================================================== */}
      {/* MESSAGES STREAM                                           */}
      {/* ======================================================== */}
      <div
        className={`flex-1 overflow-y-auto p-4 sm:p-6 space-y-3.5 custom-scrollbar relative ${
          isWhatsApp
            ? 'bg-[#0b141a]'
            : 'bg-radial from-muted/20 via-background to-background'
        }`}
        style={
          isWhatsApp
            ? {
                backgroundImage: `radial-gradient(circle at 50% 50%, rgba(32, 44, 51, 0.4) 0%, rgba(11, 20, 26, 0.95) 100%), repeating-linear-gradient(45deg, rgba(255, 255, 255, 0.015) 0px, rgba(255, 255, 255, 0.015) 2px, transparent 2px, transparent 16px)`,
              }
            : undefined
        }
      >
        {/* WhatsApp Date Stamp Separator */}
        {isWhatsApp && (
          <div className="flex justify-center my-2">
            <span className="px-3 py-1 rounded-lg bg-[#182229] border border-[#222d34] text-[11px] font-medium text-[#8696a0] shadow-xs">
              HOJE
            </span>
          </div>
        )}

        {messages.map((msg) => {
          const isBot = msg.sender === 'bot';

          // WHATSAPP WEB STYLE
          if (isWhatsApp) {
            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isBot ? 'items-start' : 'items-end'} animate-in fade-in-50 slide-in-from-bottom-2 duration-200`}
              >
                <div
                  className={`max-w-[85%] sm:max-w-[65%] rounded-lg px-3.5 py-2.5 text-[13.5px] leading-relaxed shadow-[0_1px_0.5px_rgba(11,20,26,0.25)] relative ${
                    isBot
                      ? 'bg-[#202c33] text-[#e9edef] rounded-tl-none'
                      : 'bg-[#005c4b] text-[#e9edef] rounded-tr-none'
                  }`}
                >
                  {/* Media Content */}
                  {msg.mediaUrl && (
                    <div className="mb-2 rounded-lg overflow-hidden border border-[#2a3942] max-h-72 bg-black/20">
                      <img
                        src={msg.mediaUrl}
                        alt="Mídia"
                        className="w-full h-auto object-cover max-h-72"
                        onError={(e) => {
                          (e.target as HTMLElement).style.display = 'none';
                        }}
                      />
                    </div>
                  )}

                  {/* Text Content with natural word breaks */}
                  {msg.text && (
                    <p className="whitespace-pre-wrap break-words">{msg.text}</p>
                  )}

                  {/* Status Badges for Handoff / End */}
                  {msg.isHandoff && (
                    <div className="mt-2 pt-2 border-t border-[#2a3942] flex items-center gap-1.5 text-xs text-amber-400 font-medium">
                      <Headphones className="size-3.5" />
                      <span>Equipe notificada no WhatsApp</span>
                    </div>
                  )}
                  {msg.isEnd && (
                    <div className="mt-2 pt-2 border-t border-[#2a3942] flex items-center gap-1.5 text-xs text-emerald-400 font-medium">
                      <CheckCircle2 className="size-3.5" />
                      <span>Atendimento concluído</span>
                    </div>
                  )}

                  {/* WhatsApp Timestamp & Blue Double Checkmarks */}
                  <div className="text-[10.5px] mt-1 float-right flex items-center gap-1 text-[#8696a0] select-none ml-3">
                    <span>{msg.timestamp}</span>
                    {!isBot && (
                      <CheckCheck className="size-3.5 text-[#53bdeb]" />
                    )}
                  </div>
                </div>

                {/* WhatsApp Interactive Option Buttons */}
                {isBot && msg.buttons && msg.buttons.length > 0 && (
                  <div className="mt-2 flex flex-col gap-1.5 w-full max-w-[85%] sm:max-w-[65%]">
                    {msg.buttons.map((btn) => (
                      <button
                        key={btn.id}
                        type="button"
                        onClick={() => handleButtonClick(btn)}
                        className="w-full py-2.5 px-4 rounded-lg text-xs font-semibold bg-[#202c33] hover:bg-[#00a884] text-[#00a884] hover:text-white border border-[#2a3942] hover:border-[#00a884] shadow-xs transition-all active:scale-[0.99] text-center"
                      >
                        {btn.title}
                      </button>
                    ))}
                  </div>
                )}

                {/* WhatsApp Interactive List */}
                {isBot && msg.list && msg.list.sections.length > 0 && (
                  <div className="mt-2 flex flex-col gap-1.5 w-full max-w-[85%] sm:max-w-[65%]">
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
                        className="p-3 rounded-lg text-xs bg-[#202c33] hover:bg-[#00a884] text-[#e9edef] hover:text-white border border-[#2a3942] transition-all text-left shadow-xs flex flex-col"
                      >
                        <span className="font-semibold">{row.title}</span>
                        {row.description && (
                          <span className="text-[10px] text-[#8696a0] hover:text-white/80 line-clamp-1 mt-0.5">
                            {row.description}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          }

          // CLEAN TYPEBOT / WOOCHAT MODERN STYLE
          return (
            <div
              key={msg.id}
              className={`flex flex-col ${isBot ? 'items-start' : 'items-end'} animate-in fade-in-50 slide-in-from-bottom-2 duration-300`}
            >
              <div
                className={`max-w-[85%] sm:max-w-[65%] rounded-2xl px-4 py-3 text-xs leading-relaxed shadow-xs ${
                  isBot
                    ? 'bg-card border border-border/80 text-foreground rounded-tl-xs'
                    : 'bg-primary text-primary-foreground rounded-tr-xs shadow-md shadow-primary/10'
                }`}
              >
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

                {msg.text && (
                  <p className="whitespace-pre-wrap break-words">{msg.text}</p>
                )}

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

                <div
                  className={`text-[9px] mt-1.5 flex justify-end ${
                    isBot ? 'text-muted-foreground/60' : 'text-primary-foreground/70'
                  }`}
                >
                  {msg.timestamp}
                </div>
              </div>

              {/* Interactive Buttons */}
              {isBot && msg.buttons && msg.buttons.length > 0 && (
                <div className="mt-2.5 flex flex-wrap gap-2 max-w-[85%] sm:max-w-[65%]">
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

              {/* Interactive List */}
              {isBot && msg.list && msg.list.sections.length > 0 && (
                <div className="mt-2.5 flex flex-col gap-1.5 w-full max-w-[85%] sm:max-w-[65%]">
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
          <div
            className={`flex items-center gap-1.5 p-3 rounded-2xl w-fit text-xs shadow-xs animate-in fade-in ${
              isWhatsApp
                ? 'bg-[#202c33] text-[#8696a0] border border-[#2a3942]'
                : 'bg-card border border-border/80 text-muted-foreground'
            }`}
          >
            <span className="size-2 rounded-full bg-[#00a884] animate-bounce [animation-delay:-0.3s]"></span>
            <span className="size-2 rounded-full bg-[#00a884] animate-bounce [animation-delay:-0.15s]"></span>
            <span className="size-2 rounded-full bg-[#00a884] animate-bounce"></span>
            <span className="text-[11px] ml-1 font-medium text-[#8696a0]">
              Digitando...
            </span>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* ======================================================== */}
      {/* INPUT BAR                                                 */}
      {/* ======================================================== */}
      <div
        className={`p-3 border-t shrink-0 ${
          isWhatsApp
            ? 'bg-[#202c33] border-[#2a3942]'
            : 'bg-card/90 backdrop-blur-md border-border'
        }`}
      >
        <form onSubmit={handleSendText} className="flex items-center gap-2">
          {isWhatsApp && (
            <div className="flex items-center text-[#8696a0] gap-0.5 shrink-0">
              <button
                type="button"
                className="p-2 rounded-full hover:bg-[#374248] hover:text-[#e9edef] transition-colors"
                title="Emojis"
              >
                <Smile className="size-5" />
              </button>
              <button
                type="button"
                className="p-2 rounded-full hover:bg-[#374248] hover:text-[#e9edef] transition-colors"
                title="Anexar arquivo"
              >
                <Paperclip className="size-5" />
              </button>
            </div>
          )}

          <Input
            ref={inputRef}
            type="text"
            disabled={!awaitingInput}
            placeholder={
              awaitingInput
                ? inputPlaceholder
                : isWhatsApp
                ? 'Aguarde a interação ou escolha uma opção acima...'
                : 'Aguarde a interação ou escolha uma opção acima...'
            }
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            className={`flex-1 text-sm h-11 transition-all ${
              isWhatsApp
                ? 'bg-[#2a3942] border-none text-[#e9edef] placeholder-[#8696a0] rounded-lg focus-visible:ring-1 focus-visible:ring-[#00a884]'
                : 'bg-muted/40 border-border text-foreground rounded-xl'
            }`}
          />

          <Button
            type="submit"
            disabled={!awaitingInput || !inputText.trim()}
            className={`h-11 w-11 p-0 rounded-xl shrink-0 transition-all ${
              isWhatsApp
                ? 'bg-[#00a884] hover:bg-[#008f72] text-white shadow-xs rounded-full'
                : 'bg-primary hover:bg-primary/90 text-primary-foreground shadow-sm'
            }`}
          >
            <Send className="size-4" />
          </Button>
        </form>

        {/* 100% White-Label Footer */}
        <div className="mt-2 text-center">
          <span
            className={`text-[10px] flex items-center justify-center gap-1 ${
              isWhatsApp ? 'text-[#8696a0]' : 'text-muted-foreground/60'
            }`}
          >
            <span>Powered by</span>
            <span className="font-semibold">WooChat</span>
          </span>
        </div>
      </div>
    </div>
  );
}
