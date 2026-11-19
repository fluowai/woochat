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
  Video,
  MoreVertical,
  SlidersHorizontal,
  Smartphone,
  Monitor,
  Sun,
  Moon,
  PanelLeftClose,
  PanelLeft,
  Mic,
  ShieldCheck,
  Check,
  MessageSquarePlus,
  Users,
  Radio,
  Disc,
  Database,
  Braces,
  Copy,
  Plus,
  Layers,
  Split,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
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
  embedUrl?: string;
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
  metaFlow?: {
    flowId: string;
    cta: string;
    screenId?: string;
  };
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
  fullScreen?: boolean;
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
  fullScreen = false,
}: BotWebChatProps) {
  const [viewMode, setViewMode] = useState<'whatsapp' | 'clean'>(initialViewMode);
  const [waTheme, setWaTheme] = useState<'dark' | 'light'>('dark');
  const [showSidebar, setShowSidebar] = useState<boolean>(true);
  const [searchSidebar, setSearchSidebar] = useState<string>('');

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isTyping, setIsTyping] = useState(false);
  const [awaitingInput, setAwaitingInput] = useState(false);
  const [inputPlaceholder, setInputPlaceholder] = useState('Mensagem');
  const [inputText, setInputText] = useState('');
  const [currentNodeKey, setCurrentNodeKey] = useState<string | null>(null);

  // Variables captured from lead (e.g. name, email, company, phone)
  const [variables, setVariables] = useState<Record<string, string>>({});
  const varsRef = useRef<Record<string, string>>({});
  const [showInspector, setShowInspector] = useState(false);
  const [newVarKey, setNewVarKey] = useState('');
  const [newVarVal, setNewVarVal] = useState('');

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
      const hasLeadInfo = !!(
        currentVars.name ||
        currentVars.nome ||
        currentVars.email ||
        currentVars['e-mail'] ||
        currentVars.phone ||
        currentVars.telefone
      );
      if (!hasLeadInfo) return;

      try {
        await fetch(`/api/bot/${flowId}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'lead',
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
          const rawPlaceholder = config.placeholder || 'Mensagem';
          setInputPlaceholder(interpolateVariables(rawPlaceholder, currentVars));
          setTimeout(() => inputRef.current?.focus(), 200);
          break;
        }

        case 'condition': {
          const nextTrue = config.true_next_node_key || config.true_next || config.next_node_key;
          executeNode(nextTrue || null, currentVars);
          break;
        }

        case 'embed': {
          setIsTyping(true);
          await new Promise((r) => setTimeout(r, 500));
          setIsTyping(false);
          const renderedCaption = interpolateVariables(config.caption, currentVars);
          setMessages((prev) => [
            ...prev,
            {
              id: `embed-${Date.now()}-${Math.random()}`,
              sender: 'bot',
              text: renderedCaption || config.url,
              embedUrl: config.url,
              timestamp: getTimeString(),
            },
          ]);
          if (config.next_node_key) {
            await new Promise((r) => setTimeout(r, 400));
            executeNode(config.next_node_key, currentVars);
          }
          break;
        }

        case 'collect_number':
        case 'collect_email':
        case 'collect_phone':
        case 'collect_date':
        case 'collect_file': {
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
          const placeholders: Record<string, string> = {
            collect_number: 'Digite um número...',
            collect_email: 'Digite seu e-mail...',
            collect_phone: 'Digite seu WhatsApp com DDD...',
            collect_date: 'Informe uma data e horário...',
            collect_file: 'Envie o link ou anexo...',
          };
          setInputPlaceholder(placeholders[node.node_type] || 'Mensagem');
          setTimeout(() => inputRef.current?.focus(), 200);
          break;
        }

        case 'rating': {
          setIsTyping(true);
          await new Promise((r) => setTimeout(r, 600));
          setIsTyping(false);

          const renderedPrompt = interpolateVariables(
            config.prompt_text || 'Como você avalia nosso atendimento?',
            currentVars
          );
          const scale = config.scale || '1-5';
          const max = scale === '1-10' ? 10 : 5;
          const ratingButtons = Array.from({ length: max }, (_, i) => ({
            id: `rate-${i + 1}`,
            title: scale === '1-5' ? `${'★'.repeat(i + 1)} (${i + 1})` : `${i + 1}`,
            nextNodeKey: config.next_node_key || '',
          }));

          setMessages((prev) => [
            ...prev,
            {
              id: `rating-${Date.now()}-${Math.random()}`,
              sender: 'bot',
              text: renderedPrompt,
              buttons: ratingButtons,
              timestamp: getTimeString(),
            },
          ]);
          break;
        }

        case 'payment': {
          setIsTyping(true);
          await new Promise((r) => setTimeout(r, 600));
          setIsTyping(false);

          const renderedText = interpolateVariables(config.text || 'Cobrança gerada', currentVars);
          const amount = config.amount ?? 100;
          setMessages((prev) => [
            ...prev,
            {
              id: `pay-${Date.now()}-${Math.random()}`,
              sender: 'bot',
              text: `${renderedText}\n\n💳 Valor: R$ ${amount.toFixed(2)}`,
              buttons: config.payment_link_url
                ? [
                    {
                      id: 'pay-btn',
                      title: '🔗 Efetuar Pagamento / Abrir Link',
                      nextNodeKey: config.next_node_key || '',
                    },
                  ]
                : undefined,
              timestamp: getTimeString(),
            },
          ]);

          if (!config.payment_link_url && config.next_node_key) {
            await new Promise((r) => setTimeout(r, 800));
            executeNode(config.next_node_key, currentVars);
          }
          break;
        }

        case 'set_variable': {
          if (config.var_key) {
            const val = interpolateVariables(config.value ?? '', currentVars);
            const updated = { ...currentVars, [config.var_key]: val };
            varsRef.current = updated;
            setVariables(updated);
          }
          if (config.next_node_key) {
            executeNode(config.next_node_key, varsRef.current);
          }
          break;
        }

        case 'wait_delay': {
          const sec = typeof config.delay_seconds === 'number' ? config.delay_seconds : 2;
          if (config.show_typing ?? true) {
            setIsTyping(true);
          }
          await new Promise((r) => setTimeout(r, Math.max(sec, 1) * 1000));
          setIsTyping(false);
          if (config.next_node_key) {
            executeNode(config.next_node_key, currentVars);
          }
          break;
        }

        case 'redirect': {
          if (config.url) {
            const url = interpolateVariables(config.url, currentVars);
            setMessages((prev) => [
              ...prev,
              {
                id: `redir-${Date.now()}-${Math.random()}`,
                sender: 'bot',
                text: `Redirecionando para: ${url}`,
                timestamp: getTimeString(),
              },
            ]);
            if (typeof window !== 'undefined' && !isEmbedded) {
              setTimeout(() => {
                window.open(url, config.open_in_new_tab ?? true ? '_blank' : '_self');
              }, 1200);
            }
          }
          if (config.next_node_key) {
            executeNode(config.next_node_key, currentVars);
          }
          break;
        }

        case 'ab_split': {
          const split = typeof config.split_percentage === 'number' ? config.split_percentage : 50;
          const roll = Math.random() * 100;
          const branch = roll < split ? 'A' : 'B';
          const nextKey = branch === 'A' ? config.branch_a_next_node_key : config.branch_b_next_node_key;
          const label = branch === 'A' ? config.branch_a_label || 'Ramo A' : config.branch_b_label || 'Ramo B';

          const updated = {
            ...currentVars,
            _teste_ab_ramo: `Ramo ${branch} (${label})`,
          };
          varsRef.current = updated;
          setVariables(updated);

          setMessages((prev) => [
            ...prev,
            {
              id: `ab-${Date.now()}`,
              sender: 'bot',
              text: `🔀 [Teste A/B]: Direcionado para ${label} (${branch === 'A' ? split : 100 - split}%)`,
              timestamp: getTimeString(),
            },
          ]);

          if (nextKey) {
            await new Promise((r) => setTimeout(r, 600));
            executeNode(nextKey, updated);
          }
          break;
        }

        case 'meta_flow': {
          const body = interpolateVariables(
            config.body_text || 'Por favor, preencha o formulário interativo abaixo:',
            currentVars,
          );
          setMessages((prev) => [
            ...prev,
            {
              id: `flow-${Date.now()}`,
              sender: 'bot',
              text: body,
              metaFlow: {
                flowId: config.flow_id || 'meta_flow_id',
                cta: config.flow_cta || 'Abrir Formulário',
                screenId: config.screen_id,
              },
              timestamp: getTimeString(),
            },
          ]);
          if (config.next_node_key) {
            await new Promise((r) => setTimeout(r, 800));
            executeNode(config.next_node_key, currentVars);
          }
          break;
        }

        case 'code_script': {
          if (config.output_var) {
            const updated = { ...currentVars, [config.output_var]: 'executado' };
            varsRef.current = updated;
            setVariables(updated);
          }
          if (config.next_node_key) {
            executeNode(config.next_node_key, currentVars);
          }
          break;
        }

        case 'webhook':
        case 'http_fetch': {
          setIsTyping(true);
          await new Promise((r) => setTimeout(r, 600));
          setIsTyping(false);
          if (config.next_node_key) {
            executeNode(config.next_node_key, currentVars);
          }
          break;
        }

        case 'ai_chat': {
          setIsTyping(true);
          await new Promise((r) => setTimeout(r, 800));
          setIsTyping(false);
          const aiReply =
            (typeof config.initial_message === 'string' && config.initial_message) ||
            'Olá! Entendido perfeitamente. Sou o assistente inteligente da equipe e estou pronto para te ajudar. Como podemos prosseguir?';
          const saveVar = config.save_to_var || 'resposta_ia';
          const updated = { ...currentVars, [saveVar]: aiReply, resposta_ia: aiReply };
          varsRef.current = updated;
          setVariables(updated);
          setMessages((prev) => [
            ...prev,
            {
              id: `ai-${Date.now()}-${Math.random()}`,
              sender: 'bot',
              text: aiReply,
              timestamp: getTimeString(),
            },
          ]);
          if (config.next_node_key) {
            await new Promise((r) => setTimeout(r, 600));
            executeNode(config.next_node_key, updated);
          } else {
            setAwaitingInput(true);
            setInputPlaceholder('Digite sua resposta para a IA...');
            setTimeout(() => inputRef.current?.focus(), 200);
          }
          break;
        }

        case 'crm_lead': {
          syncLeadToCrm(currentVars);
          if (config.next_node_key) {
            executeNode(config.next_node_key, currentVars);
          }
          break;
        }

        case 'send_email':
        case 'google_sheets': {
          if (config.next_node_key) {
            executeNode(config.next_node_key, currentVars);
          }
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
  const handleSendText = async (e?: React.FormEvent) => {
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

    // 2. Normalize and save variables
    const updatedVars: Record<string, string> = {
      ...varsRef.current,
      [targetVarKey]: userText,
      [`vars.${targetVarKey}`]: userText,
    };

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

    // 4. Special handling for AI chat node: interactive response from LLM
    if (currentNode?.node_type === 'ai_chat') {
      setIsTyping(true);
      try {
        const conversationHistory = [
          ...messages.map((m) => ({
            role: m.sender === 'user' ? 'user' : 'assistant',
            content: m.text,
          })),
          { role: 'user', content: userText },
        ];

        const targetEndpoint = flowId ? `/api/bot/${flowId}` : '/api/ai/playground';
        const res = await fetch(targetEndpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'ai_chat',
            messages: conversationHistory,
            system_prompt: currentNode.config?.system_prompt,
            model: currentNode.config?.model,
          }),
        });

        const data = await res.json().catch(() => ({}));
        const replyText = data.text || data.reply?.text;
        const finalReply =
          replyText ||
          `Entendido perfeitamente! Como assistente de IA, registrei suas informações. O que mais você gostaria de saber?`;

        const saveVar = currentNode.config?.save_to_var || 'resposta_ia';
        const nextVars = {
          ...updatedVars,
          [saveVar]: finalReply,
          [`vars.${saveVar}`]: finalReply,
        };
        varsRef.current = nextVars;
        setVariables(nextVars);

        setMessages((prev) => [
          ...prev,
          {
            id: `ai-${Date.now()}-${Math.random()}`,
            sender: 'bot',
            text: finalReply,
            timestamp: getTimeString(),
          },
        ]);

        if (currentNode.config?.next_node_key) {
          setTimeout(() => {
            executeNode(currentNode.config.next_node_key, nextVars);
          }, 600);
        } else {
          setAwaitingInput(true);
          setInputPlaceholder('Digite sua resposta para a IA...');
          setTimeout(() => inputRef.current?.focus(), 200);
        }
      } catch {
        const fallbackText = `Recebi sua mensagem: "${userText}". Como posso te ajudar a prosseguir?`;
        setMessages((prev) => [
          ...prev,
          {
            id: `ai-${Date.now()}-${Math.random()}`,
            sender: 'bot',
            text: fallbackText,
            timestamp: getTimeString(),
          },
        ]);
        if (currentNode.config?.next_node_key) {
          setTimeout(() => {
            executeNode(currentNode.config.next_node_key, updatedVars);
          }, 600);
        } else {
          setAwaitingInput(true);
          setInputPlaceholder('Digite sua resposta para a IA...');
          setTimeout(() => inputRef.current?.focus(), 200);
        }
      } finally {
        setIsTyping(false);
      }
      return;
    }

    // 5. Button text matching if user typed a button title
    if (currentNode?.node_type === 'send_buttons') {
      const buttons = Array.isArray(currentNode.config?.buttons) ? currentNode.config.buttons : [];
      const match = buttons.find((b: any) =>
        b.title?.trim().toLowerCase() === userText.toLowerCase() ||
        b.reply_id?.trim().toLowerCase() === userText.toLowerCase()
      );
      if (match && match.next_node_key) {
        setTimeout(() => {
          executeNode(match.next_node_key, updatedVars);
        }, 500);
        return;
      }
    }

    // 6. Advance flow to next node with updated variables
    if (currentNode && currentNode.config?.next_node_key) {
      setTimeout(() => {
        executeNode(currentNode.config.next_node_key, updatedVars);
      }, 500);
    } else {
      setAwaitingInput(true);
      setInputPlaceholder('Mensagem');
    }
  };

  const isWhatsApp = viewMode === 'whatsapp';
  const isDark = waTheme === 'dark';
  const lastBotMessage = messages.filter((m) => m.sender === 'bot').slice(-1)[0]?.text || 'Online agora';

  return (
    <div
      className={`flex h-full w-full select-text transition-colors duration-150 overflow-hidden ${
        isWhatsApp
          ? isDark
            ? 'bg-[#111b21] text-[#e9edef]'
            : 'bg-[#f0f2f5] text-[#111b21]'
          : 'bg-background text-foreground'
      } ${isEmbedded ? 'rounded-2xl shadow-2xl' : ''}`}
    >
      {/* ======================================================== */}
      {/* WHATSAPP WEB DESKTOP SIDEBAR (Simulação WhatsApp Web)    */}
      {/* ======================================================== */}
      {isWhatsApp && fullScreen && showSidebar && (
        <aside
          className={`hidden md:flex flex-col w-80 lg:w-96 shrink-0 border-r select-none transition-all duration-200 z-10 ${
            isDark
              ? 'bg-[#111b21] border-[#222d34] text-[#e9edef]'
              : 'bg-[#ffffff] border-[#e9edef] text-[#111b21]'
          }`}
        >
          {/* Sidebar Top Header */}
          <div
            className={`px-4 py-3 flex items-center justify-between border-b ${
              isDark ? 'bg-[#202c33] border-[#222d34]' : 'bg-[#f0f2f5] border-[#d1d7db]'
            }`}
          >
            <div className="flex items-center gap-3">
              <div
                className={`size-10 rounded-full flex items-center justify-center font-bold overflow-hidden shadow-xs ${
                  isDark ? 'bg-[#00a884]/25 text-[#00a884]' : 'bg-[#00a884]/20 text-[#00a884]'
                }`}
                title="Meu Perfil WhatsApp Web"
              >
                <User className="size-5" />
              </div>
              <span className="text-xs font-semibold tracking-wide">WhatsApp Web</span>
            </div>

            <div className="flex items-center gap-1 text-[#8696a0]">
              <button
                type="button"
                className="p-2 rounded-full hover:bg-black/10 dark:hover:bg-white/10 transition-colors"
                title="Comunidades"
              >
                <Users className="size-4" />
              </button>
              <button
                type="button"
                className="p-2 rounded-full hover:bg-black/10 dark:hover:bg-white/10 transition-colors"
                title="Status"
              >
                <Disc className="size-4" />
              </button>
              <button
                type="button"
                className="p-2 rounded-full hover:bg-black/10 dark:hover:bg-white/10 transition-colors"
                title="Canais"
              >
                <Radio className="size-4" />
              </button>
              <button
                type="button"
                className="p-2 rounded-full hover:bg-black/10 dark:hover:bg-white/10 transition-colors"
                title="Nova conversa"
              >
                <MessageSquarePlus className="size-4" />
              </button>
              <button
                type="button"
                onClick={() => setShowSidebar(false)}
                className="p-2 rounded-full hover:bg-black/10 dark:hover:bg-white/10 transition-colors"
                title="Ocultar barra lateral"
              >
                <PanelLeftClose className="size-4" />
              </button>
            </div>
          </div>

          {/* Search Box */}
          <div className="p-2 border-b border-inherit">
            <div
              className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs ${
                isDark ? 'bg-[#202c33] text-[#e9edef]' : 'bg-[#f0f2f5] text-[#111b21]'
              }`}
            >
              <Search className="size-3.5 text-[#8696a0] shrink-0" />
              <input
                type="text"
                placeholder="Pesquisar ou começar uma nova conversa"
                value={searchSidebar}
                onChange={(e) => setSearchSidebar(e.target.value)}
                className="bg-transparent border-none outline-none w-full text-xs placeholder:text-[#8696a0]"
              />
            </div>
          </div>

          {/* Conversation List */}
          <div className="flex-1 overflow-y-auto custom-scrollbar divide-y divide-inherit">
            {/* Active Bot Conversation (Highlighted) */}
            <div
              className={`px-3 py-3 flex items-center gap-3 cursor-pointer transition-colors relative ${
                isDark ? 'bg-[#2a3942]' : 'bg-[#f0f2f5]'
              }`}
            >
              <div className="relative shrink-0">
                <div className="size-12 rounded-full bg-[#00a884]/20 text-[#00a884] ring-2 ring-[#00a884]/50 flex items-center justify-center font-bold">
                  <Bot className="size-6" />
                </div>
                <span className="absolute bottom-0 right-0 size-3.5 rounded-full bg-emerald-500 ring-2 ring-[#202c33]"></span>
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-semibold truncate text-inherit">
                    {flowName || 'Atendente Virtual'}
                  </h4>
                  <span className="text-[10px] text-emerald-500 font-medium">agora</span>
                </div>
                <p className="text-xs text-[#8696a0] truncate mt-0.5 flex items-center gap-1">
                  <CheckCheck className="size-3 text-[#53bdeb] shrink-0" />
                  <span className="truncate">{lastBotMessage}</span>
                </p>
              </div>
            </div>

            {/* Simulated Inactive Chats for Authenticity */}
            <div
              className={`px-3 py-3 flex items-center gap-3 cursor-pointer opacity-70 hover:opacity-100 transition-colors ${
                isDark ? 'hover:bg-[#202c33]' : 'hover:bg-[#f5f6f6]'
              }`}
            >
              <div className="size-12 rounded-full bg-blue-500/15 text-blue-400 flex items-center justify-center font-semibold text-xs shrink-0">
                WC
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-medium truncate">Central WooChat</h4>
                  <span className="text-[10px] text-[#8696a0]">09:12</span>
                </div>
                <p className="text-xs text-[#8696a0] truncate mt-0.5">
                  Simulação oficial de atendimento WhatsApp Web
                </p>
              </div>
            </div>

            <div
              className={`px-3 py-3 flex items-center gap-3 cursor-pointer opacity-70 hover:opacity-100 transition-colors ${
                isDark ? 'hover:bg-[#202c33]' : 'hover:bg-[#f5f6f6]'
              }`}
            >
              <div className="size-12 rounded-full bg-emerald-500/15 text-emerald-400 flex items-center justify-center font-semibold text-xs shrink-0">
                SUP
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-medium truncate">Suporte Comercial</h4>
                  <span className="text-[10px] text-[#8696a0]">Ontem</span>
                </div>
                <p className="text-xs text-[#8696a0] truncate mt-0.5">
                  Negócios e leads são salvos no Pipeline CRM
                </p>
              </div>
            </div>
          </div>

          {/* Sidebar Footer */}
          <div
            className={`p-2.5 text-center text-[10px] border-t flex items-center justify-between ${
              isDark ? 'bg-[#202c33] border-[#222d34] text-[#8696a0]' : 'bg-[#f0f2f5] border-[#d1d7db] text-[#667781]'
            }`}
          >
            <span className="flex items-center gap-1">
              <ShieldCheck className="size-3 text-emerald-500" />
              <span>Criptografia de ponta a ponta</span>
            </span>
            <span className="font-semibold text-emerald-500">WooChat</span>
          </div>
        </aside>
      )}

      {/* ======================================================== */}
      {/* MAIN CHAT CONVERSATION VIEW                               */}
      {/* ======================================================== */}
      <main className="flex-1 flex flex-col h-full min-w-0 relative overflow-hidden">
        {/* ======================================================== */}
        {/* TOP CHAT HEADER                                           */}
        {/* ======================================================== */}
        <header
          className={`px-4 py-2.5 flex items-center justify-between shrink-0 border-b select-none z-10 transition-colors ${
            isWhatsApp
              ? isDark
                ? 'bg-[#202c33] border-[#222d34] text-[#e9edef]'
                : 'bg-[#f0f2f5] border-[#d1d7db] text-[#111b21]'
              : 'bg-card/95 backdrop-blur-md border-border'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            {/* Sidebar reveal toggle (when collapsed on desktop) */}
            {isWhatsApp && fullScreen && !showSidebar && (
              <button
                type="button"
                onClick={() => setShowSidebar(true)}
                className="hidden md:flex p-1.5 rounded-lg text-[#8696a0] hover:bg-black/10 dark:hover:bg-white/10 transition-colors"
                title="Mostrar barra de conversas do WhatsApp Web"
              >
                <PanelLeft className="size-4" />
              </button>
            )}

            <div className="relative shrink-0 cursor-pointer">
              <div
                className={`size-10 rounded-full flex items-center justify-center font-bold overflow-hidden shadow-xs ${
                  isWhatsApp
                    ? 'bg-[#00a884]/20 text-[#00a884] ring-1 ring-[#00a884]/40'
                    : 'bg-primary/10 text-primary border border-primary/20'
                }`}
              >
                <Bot className="size-5" />
              </div>
              <span className="absolute bottom-0 right-0 size-3 rounded-full bg-emerald-500 ring-2 ring-[#202c33]"></span>
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="text-sm sm:text-base font-semibold truncate leading-tight">
                  {flowName || 'Atendente Virtual'}
                </h3>
                {isWhatsApp && (
                  <span className="hidden sm:inline-block px-1.5 py-0.5 text-[9px] font-bold rounded bg-[#00a884]/20 text-[#00a884] uppercase tracking-wider">
                    Oficial
                  </span>
                )}
              </div>
              <p className="text-[11px] font-medium flex items-center gap-1 mt-0.5">
                {isTyping ? (
                  <span className="text-[#00a884] font-semibold animate-pulse">digitando...</span>
                ) : (
                  <span className="text-emerald-500 flex items-center gap-1">
                    <span className="size-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                    online
                  </span>
                )}
              </p>
            </div>
          </div>

          {/* Right Header Action Icons */}
          <div className="flex items-center gap-1 sm:gap-2">
            {isWhatsApp && (
              <>
                <button
                  type="button"
                  className="p-2 rounded-full hover:bg-black/10 dark:hover:bg-white/10 text-[#8696a0] hover:text-inherit transition-colors hidden sm:inline-flex"
                  title="Chamada de vídeo"
                >
                  <Video className="size-4" />
                </button>
                <button
                  type="button"
                  className="p-2 rounded-full hover:bg-black/10 dark:hover:bg-white/10 text-[#8696a0] hover:text-inherit transition-colors hidden sm:inline-flex"
                  title="Chamada de voz"
                >
                  <Phone className="size-4" />
                </button>
                <button
                  type="button"
                  className="p-2 rounded-full hover:bg-black/10 dark:hover:bg-white/10 text-[#8696a0] hover:text-inherit transition-colors hidden sm:inline-flex"
                  title="Pesquisar mensagens"
                >
                  <Search className="size-4" />
                </button>

                {/* WhatsApp Web Theme Switcher (Claro / Escuro) */}
                <button
                  type="button"
                  onClick={() => setWaTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
                  className="p-2 rounded-full hover:bg-black/10 dark:hover:bg-white/10 text-[#8696a0] hover:text-inherit transition-colors"
                  title={isDark ? 'Mudar para WhatsApp Web Claro' : 'Mudar para WhatsApp Web Escuro'}
                >
                  {isDark ? <Sun className="size-4 text-amber-300" /> : <Moon className="size-4" />}
                </button>
              </>
            )}

            {/* Live Variable Inspector Button */}
            <Button
              type="button"
              variant={showInspector ? 'default' : 'outline'}
              size="sm"
              onClick={() => setShowInspector((prev) => !prev)}
              className={`text-xs gap-1.5 h-8 px-2.5 rounded-lg font-medium transition-all ${
                showInspector
                  ? 'bg-primary text-primary-foreground border-primary hover:bg-primary/90'
                  : isWhatsApp
                    ? isDark
                      ? 'border-[#2a3942] text-[#8696a0] hover:text-[#e9edef] hover:bg-[#374248]'
                      : 'border-[#d1d7db] text-[#667781] hover:text-[#111b21] hover:bg-[#e9edef]'
                    : 'border-border text-muted-foreground hover:text-foreground'
              }`}
              title="Inspetor de Variáveis em Tempo Real"
            >
              <Database className="size-3.5 text-primary" />
              <span>Variáveis ({Object.keys(variables).length})</span>
            </Button>

            {/* Restart Conversation */}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={restartChat}
              className={`text-xs gap-1.5 h-8 px-2.5 rounded-lg ${
                isWhatsApp
                  ? isDark
                    ? 'text-[#8696a0] hover:text-[#e9edef] hover:bg-[#374248]'
                    : 'text-[#667781] hover:text-[#111b21] hover:bg-[#e9edef]'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
              title="Reiniciar atendimento"
            >
              <RotateCcw className="size-3.5" />
              <span className="hidden sm:inline">Reiniciar</span>
            </Button>

            {isWhatsApp && (
              <button
                type="button"
                className="p-2 rounded-full hover:bg-black/10 dark:hover:bg-white/10 text-[#8696a0] hover:text-inherit transition-colors"
                title="Mais opções"
              >
                <MoreVertical className="size-4" />
              </button>
            )}
          </div>
        </header>

        {/* Live Variable Inspector Panel */}
        {showInspector && (
          <div className="absolute top-14 right-0 bottom-0 w-full sm:w-80 border-l border-border bg-background/95 backdrop-blur-md shadow-2xl z-30 flex flex-col animate-in slide-in-from-right duration-200">
            <div className="p-3.5 border-b border-border flex items-center justify-between bg-muted/30">
              <div className="flex items-center gap-2">
                <span className="flex size-6 items-center justify-center rounded-md bg-primary/10 text-primary">
                  <Database className="size-3.5" />
                </span>
                <span className="text-xs font-bold text-foreground">Inspetor de Variáveis</span>
              </div>
              <button
                type="button"
                onClick={() => setShowInspector(false)}
                className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted"
              >
                <X className="size-4" />
              </button>
            </div>

            {/* Variable injection form */}
            <div className="p-3 border-b border-border flex flex-col gap-2 bg-muted/10">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Injetar Variável</span>
              <div className="grid grid-cols-2 gap-1.5">
                <Input
                  placeholder="Chave (ex: plano)"
                  value={newVarKey}
                  onChange={(e) => setNewVarKey(e.target.value)}
                  className="h-7 text-xs"
                />
                <Input
                  placeholder="Valor (ex: VIP)"
                  value={newVarVal}
                  onChange={(e) => setNewVarVal(e.target.value)}
                  className="h-7 text-xs"
                />
              </div>
              <Button
                type="button"
                size="sm"
                className="h-7 text-xs gap-1.5 bg-primary text-primary-foreground hover:bg-primary/90"
                onClick={() => {
                  if (!newVarKey.trim()) return;
                  const updated = { ...varsRef.current, [newVarKey.trim()]: newVarVal.trim() };
                  varsRef.current = updated;
                  setVariables(updated);
                  setNewVarKey('');
                  setNewVarVal('');
                  toast.success(`Variável {{vars.${newVarKey.trim()}}} definida!`);
                }}
              >
                <Plus className="size-3.5" />
                <span>Adicionar / Atualizar</span>
              </Button>
            </div>

            {/* Variables list */}
            <div className="flex-1 overflow-y-auto p-3 space-y-2 custom-scrollbar">
              {Object.keys(variables).length === 0 ? (
                <div className="text-center py-8 text-xs text-muted-foreground">
                  <Braces className="size-8 mx-auto mb-2 text-muted-foreground/40" />
                  <p>Nenhuma variável capturada ainda.</p>
                  <p className="text-[10px] mt-1 text-muted-foreground/60">Interaja com o bot ou injete acima.</p>
                </div>
              ) : (
                Object.entries(variables).map(([k, v]) => (
                  <div
                    key={k}
                    className="flex flex-col p-2.5 rounded-lg border border-border/60 bg-muted/20 hover:border-primary/40 transition-colors"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-mono font-semibold text-primary">
                        {"{{"}{k}{"}}"}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(String(v));
                          toast.success(`Valor copiado!`);
                        }}
                        className="p-1 rounded text-muted-foreground hover:text-foreground"
                        title="Copiar valor"
                      >
                        <Copy className="size-3" />
                      </button>
                    </div>
                    <span className="text-xs text-foreground font-medium break-all mt-1 bg-background/50 p-1.5 rounded border border-border/30">
                      {String(v)}
                    </span>
                  </div>
                ))
              )}
            </div>

            {/* Footer with Copy All JSON */}
            {Object.keys(variables).length > 0 && (
              <div className="p-2.5 border-t border-border bg-muted/20">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="w-full text-xs gap-1.5 h-7"
                  onClick={() => {
                    navigator.clipboard.writeText(JSON.stringify(variables, null, 2));
                    toast.success('JSON copiado para a área de transferência!');
                  }}
                >
                  <Copy className="size-3.5" />
                  <span>Copiar Todas as Variáveis (JSON)</span>
                </Button>
              </div>
            )}
          </div>
        )}

        {/* ======================================================== */}
        {/* MESSAGES CANVAS WITH WHATSAPP DOODLE PATTERN              */}
        {/* ======================================================== */}
        <div
          className={`flex-1 overflow-y-auto p-3 sm:p-5 md:p-6 space-y-3 custom-scrollbar relative ${
            isWhatsApp
              ? isDark
                ? 'bg-[#0b141a]'
                : 'bg-[#efeae2]'
              : 'bg-radial from-muted/20 via-background to-background'
          }`}
          style={
            isWhatsApp
              ? {
                  backgroundImage: `url(/inbox-doodle.svg)`,
                  backgroundRepeat: 'repeat',
                  backgroundSize: '360px',
                }
              : undefined
          }
        >
          {/* Subtle Dark/Light Overlay for perfect WhatsApp contrast */}
          {isWhatsApp && (
            <div
              className={`absolute inset-0 pointer-events-none ${
                isDark ? 'bg-[#0b141a]/90' : 'bg-[#efeae2]/85'
              }`}
            />
          )}

          {/* End-to-End Encryption Security Banner */}
          {isWhatsApp && (
            <div className="relative z-10 flex justify-center my-1">
              <div
                className={`max-w-md px-3 py-1.5 rounded-lg text-center text-[11px] leading-tight shadow-2xs border ${
                  isDark
                    ? 'bg-[#182229] border-[#222d34] text-[#ffd279]/90'
                    : 'bg-[#ffeecd] border-[#ffdf9e] text-[#54656f]'
                }`}
              >
                <span>🔒 As mensagens são protegidas nesta simulação oficial de atendimento WhatsApp Web.</span>
              </div>
            </div>
          )}

          {/* WhatsApp Date Stamp Separator */}
          {isWhatsApp && (
            <div className="relative z-10 flex justify-center my-2">
              <span
                className={`px-3 py-1 rounded-lg text-[11px] font-medium shadow-2xs border ${
                  isDark
                    ? 'bg-[#182229] border-[#222d34] text-[#8696a0]'
                    : 'bg-white/90 border-[#d1d7db] text-[#54656f]'
                }`}
              >
                HOJE
              </span>
            </div>
          )}

          {/* Messages Stream */}
          <div className="relative z-10 space-y-3">
            {messages.map((msg) => {
              const isBot = msg.sender === 'bot';

              // WHATSAPP WEB STYLE BUBBLES
              if (isWhatsApp) {
                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${isBot ? 'items-start' : 'items-end'} animate-in fade-in-50 slide-in-from-bottom-2 duration-150`}
                  >
                    <div
                      className={`max-w-[88%] sm:max-w-[70%] md:max-w-[62%] rounded-lg px-3.5 py-2 text-[13.5px] leading-relaxed shadow-[0_1px_0.5px_rgba(11,20,26,0.18)] relative ${
                        isBot
                          ? isDark
                            ? 'bg-[#202c33] text-[#e9edef] rounded-tl-none'
                            : 'bg-[#ffffff] text-[#111b21] rounded-tl-none border border-[#e9edef]/60'
                          : isDark
                          ? 'bg-[#005c4b] text-[#e9edef] rounded-tr-none'
                          : 'bg-[#d9fdd3] text-[#111b21] rounded-tr-none'
                      }`}
                    >
                      {/* Geometric SVG Bubble Tail on the first bubble of each message */}
                      {isBot ? (
                        <svg
                          viewBox="0 0 8 13"
                          height="13"
                          width="8"
                          className={`absolute top-0 -left-2 ${
                            isDark ? 'fill-[#202c33]' : 'fill-[#ffffff]'
                          }`}
                        >
                          <path d="M1.533 3.568L8 12.193V0H2.812C1.042 0 .474 2.156 1.533 3.568z" />
                        </svg>
                      ) : (
                        <svg
                          viewBox="0 0 8 13"
                          height="13"
                          width="8"
                          className={`absolute top-0 -right-2 ${
                            isDark ? 'fill-[#005c4b]' : 'fill-[#d9fdd3]'
                          }`}
                        >
                          <path d="M6.467 3.568L0 12.193V0h5.188c1.77 0 2.338 2.156 1.279 3.568z" />
                        </svg>
                      )}

                      {/* Media Image */}
                      {msg.mediaUrl && (
                        <div className="mb-2 rounded-lg overflow-hidden border border-black/10 max-h-72 bg-black/10">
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

                      {/* Text Content */}
                      {msg.text && (
                        <p className="whitespace-pre-wrap break-words">{msg.text}</p>
                      )}

                      {/* Status Badges for Handoff / End */}
                      {msg.isHandoff && (
                        <div
                          className={`mt-2 pt-1.5 border-t flex items-center gap-1.5 text-xs font-medium ${
                            isDark ? 'border-[#2a3942] text-amber-400' : 'border-[#e9edef] text-amber-600'
                          }`}
                        >
                          <Headphones className="size-3.5" />
                          <span>Equipe notificada no WhatsApp</span>
                        </div>
                      )}
                      {msg.isEnd && (
                        <div
                          className={`mt-2 pt-1.5 border-t flex items-center gap-1.5 text-xs font-medium ${
                            isDark ? 'border-[#2a3942] text-emerald-400' : 'border-[#e9edef] text-emerald-600'
                          }`}
                        >
                          <CheckCircle2 className="size-3.5" />
                          <span>Atendimento concluído</span>
                        </div>
                      )}

                      {/* WhatsApp Timestamp & Blue Double Checkmarks */}
                      <div
                        className={`text-[10.5px] mt-1 float-right flex items-center gap-1 select-none ml-3 ${
                          isDark ? 'text-[#8696a0]' : 'text-[#667781]'
                        }`}
                      >
                        <span>{msg.timestamp}</span>
                        {!isBot && (
                          <CheckCheck className="size-3.5 text-[#53bdeb]" />
                        )}
                      </div>
                    </div>

                    {/* WhatsApp Native Flow Action Card */}
                    {isBot && msg.metaFlow && (
                      <div className="mt-1.5 flex flex-col gap-1 w-full max-w-[88%] sm:max-w-[70%] md:max-w-[62%]">
                        <button
                          type="button"
                          onClick={() =>
                            toast.success(`Simulação: Formulário "${msg.metaFlow?.cta}" preenchido com sucesso!`)
                          }
                          className="w-full py-2.5 px-4 rounded-lg text-xs font-semibold shadow-2xs transition-all active:scale-[0.99] text-center border bg-[#00a884] text-white border-[#00a884] hover:bg-[#00a884]/90 flex items-center justify-center gap-2"
                        >
                          <Layers className="size-3.5" />
                          <span>{msg.metaFlow.cta}</span>
                        </button>
                      </div>
                    )}

                    {/* WhatsApp Interactive Quick Reply Option Buttons */}
                    {isBot && msg.buttons && msg.buttons.length > 0 && (
                      <div className="mt-1.5 flex flex-col gap-1 w-full max-w-[88%] sm:max-w-[70%] md:max-w-[62%]">
                        {msg.buttons.map((btn) => (
                          <button
                            key={btn.id}
                            type="button"
                            onClick={() => handleButtonClick(btn)}
                            className={`w-full py-2.5 px-4 rounded-lg text-xs font-semibold shadow-2xs transition-all active:scale-[0.99] text-center border ${
                              isDark
                                ? 'bg-[#202c33] hover:bg-[#00a884] text-[#00a884] hover:text-white border-[#2a3942] hover:border-[#00a884]'
                                : 'bg-[#ffffff] hover:bg-[#00a884] text-[#00a884] hover:text-white border-[#d1d7db] hover:border-[#00a884]'
                            }`}
                          >
                            {btn.title}
                          </button>
                        ))}
                      </div>
                    )}

                    {/* WhatsApp Interactive List */}
                    {isBot && msg.list && msg.list.sections.length > 0 && (
                      <div className="mt-1.5 flex flex-col gap-1 w-full max-w-[88%] sm:max-w-[70%] md:max-w-[62%]">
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
                            className={`p-3 rounded-lg text-xs transition-all text-left shadow-2xs flex flex-col border ${
                              isDark
                                ? 'bg-[#202c33] hover:bg-[#00a884] text-[#e9edef] hover:text-white border-[#2a3942]'
                                : 'bg-[#ffffff] hover:bg-[#00a884] text-[#111b21] hover:text-white border-[#d1d7db]'
                            }`}
                          >
                            <span className="font-semibold">{row.title}</span>
                            {row.description && (
                              <span
                                className={`text-[10.5px] line-clamp-1 mt-0.5 ${
                                  isDark ? 'text-[#8696a0]' : 'text-[#667781]'
                                }`}
                              >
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

              // CLEAN TYPEBOT MODERN STYLE
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isBot ? 'items-start' : 'items-end'} animate-in fade-in-50 slide-in-from-bottom-2 duration-200`}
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

                    <div
                      className={`text-[9px] mt-1.5 flex justify-end ${
                        isBot ? 'text-muted-foreground/60' : 'text-primary-foreground/70'
                      }`}
                    >
                      {msg.timestamp}
                    </div>
                  </div>

                  {isBot && msg.buttons && msg.buttons.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-2 max-w-[85%] sm:max-w-[65%]">
                      {msg.buttons.map((btn) => (
                        <button
                          key={btn.id}
                          type="button"
                          onClick={() => handleButtonClick(btn)}
                          className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-card hover:bg-primary hover:text-primary-foreground text-foreground border border-border/80 shadow-xs transition-all active:scale-95 text-left"
                        >
                          {btn.title}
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
                className={`flex items-center gap-1.5 p-3 rounded-lg w-fit text-xs shadow-2xs animate-in fade-in ${
                  isWhatsApp
                    ? isDark
                      ? 'bg-[#202c33] text-[#8696a0] border border-[#2a3942]'
                      : 'bg-[#ffffff] text-[#667781] border border-[#d1d7db]'
                    : 'bg-card border border-border/80 text-muted-foreground rounded-2xl'
                }`}
              >
                <span className="size-2 rounded-full bg-[#00a884] animate-bounce [animation-delay:-0.3s]"></span>
                <span className="size-2 rounded-full bg-[#00a884] animate-bounce [animation-delay:-0.15s]"></span>
                <span className="size-2 rounded-full bg-[#00a884] animate-bounce"></span>
                <span className="text-[11px] ml-1 font-medium text-[#00a884]">
                  digitando...
                </span>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>
        </div>

        {/* ======================================================== */}
        {/* BOTTOM MESSAGE COMPOSER                                   */}
        {/* ======================================================== */}
        <div
          className={`px-3 py-2.5 sm:px-4 sm:py-3 border-t shrink-0 z-10 transition-colors ${
            isWhatsApp
              ? isDark
                ? 'bg-[#202c33] border-[#222d34]'
                : 'bg-[#f0f2f5] border-[#d1d7db]'
              : 'bg-card/90 backdrop-blur-md border-border'
          }`}
        >
          <form onSubmit={handleSendText} className="flex items-center gap-2">
            {isWhatsApp && (
              <div className="flex items-center text-[#8696a0] gap-0.5 shrink-0">
                <button
                  type="button"
                  className="p-2 rounded-full hover:bg-black/10 dark:hover:bg-white/10 hover:text-inherit transition-colors"
                  title="Emojis"
                >
                  <Smile className="size-5" />
                </button>
                <button
                  type="button"
                  className="p-2 rounded-full hover:bg-black/10 dark:hover:bg-white/10 hover:text-inherit transition-colors"
                  title="Anexar arquivo"
                >
                  <Paperclip className="size-5" />
                </button>
              </div>
            )}

            <Input
              ref={inputRef}
              type="text"
              disabled={isTyping}
              placeholder={
                isTyping
                  ? 'Aguarde o bot responder...'
                  : inputPlaceholder || 'Mensagem'
              }
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              className={`flex-1 text-sm h-11 transition-all ${
                isWhatsApp
                  ? isDark
                    ? 'bg-[#2a3942] border-none text-[#e9edef] placeholder-[#8696a0] rounded-lg focus-visible:ring-1 focus-visible:ring-[#00a884]'
                    : 'bg-[#ffffff] border-none text-[#111b21] placeholder-[#667781] rounded-lg shadow-2xs focus-visible:ring-1 focus-visible:ring-[#00a884]'
                  : 'bg-muted/40 border-border text-foreground rounded-xl'
              }`}
            />

            {/* If inputText is empty, show Mic icon like WhatsApp Web; otherwise show green send button */}
            {isWhatsApp && !inputText.trim() ? (
              <button
                type="button"
                className="size-11 rounded-full flex items-center justify-center text-[#8696a0] hover:bg-black/10 dark:hover:bg-white/10 hover:text-inherit transition-colors shrink-0"
                title="Mensagem de áudio"
                onClick={() => {
                  inputRef.current?.focus();
                }}
              >
                <Mic className="size-5" />
              </button>
            ) : (
              <Button
                type="submit"
                disabled={isTyping || !inputText.trim()}
                className={`h-11 w-11 p-0 rounded-full shrink-0 transition-all ${
                  isWhatsApp
                    ? 'bg-[#00a884] hover:bg-[#008f72] text-white shadow-xs'
                    : 'bg-primary hover:bg-primary/90 text-primary-foreground shadow-sm rounded-xl'
                }`}
              >
                <Send className="size-4" />
              </Button>
            )}
          </form>

          {/* 100% White-Label Footer */}
          <div className="mt-1.5 text-center select-none">
            <span
              className={`text-[10px] flex items-center justify-center gap-1 ${
                isWhatsApp
                  ? isDark
                    ? 'text-[#8696a0]'
                    : 'text-[#667781]'
                  : 'text-muted-foreground/60'
              }`}
            >
              <span>Atendimento via</span>
              <span className="font-semibold text-emerald-500">WooChat</span>
              <span>• Protegido por SSL</span>
            </span>
          </div>
        </div>
      </main>
    </div>
  );
}
