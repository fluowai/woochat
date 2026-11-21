'use client';

import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { useTranslations } from 'next-intl';
import { Bot, RotateCcw, Send, Loader2, UserCircle2, ArrowRight, Zap, CheckCircle2, ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';

interface ActionExecution {
  tool: string;
  success: boolean;
  data?: any;
  error?: string;
}

interface Turn {
  role: 'user' | 'assistant';
  content: string;
  /** assistant-only: the agent signalled a human handoff on this turn. */
  handoff?: boolean;
  actions?: ActionExecution[];
}

interface PlaygroundAgent {
  id: string;
  name: string;
  niche?: string | null;
  avatar_emoji?: string | null;
  is_active?: boolean;
  sample_messages?: string[];
  whatsapp_channel?: { name?: string | null; connection_state?: string | null } | null;
}

export function AiPlayground({ onGoToSetup, initialAgentId }: { onGoToSetup?: () => void; initialAgentId?: string }) {
  const t = useTranslations('Agents.playground');
  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [agents, setAgents] = useState<PlaygroundAgent[]>([]);
  const [agentId, setAgentId] = useState('');
  const [loadingAgents, setLoadingAgents] = useState(true);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [turns, sending]);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/ai/presets')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled) return;
        const saved = Array.isArray(data?.saved) ? data.saved : [];
        setAgents(saved);
        const initial = saved.find((agent: PlaygroundAgent) => agent.id === initialAgentId);
        const active = initial || saved.find((agent: PlaygroundAgent) => agent.is_active) || saved[0];
        if (active) setAgentId(active.id);
      })
      .catch(() => undefined)
      .finally(() => { if (!cancelled) setLoadingAgents(false); });
    return () => { cancelled = true; };
  }, [initialAgentId]);

  const selectedAgent = agents.find((agent) => agent.id === agentId);
  const quickPrompts = selectedAgent?.sample_messages?.filter(Boolean).slice(0, 4) || [
    'Boa tarde',
    'Quais são os serviços e valores?',
    'Gostaria de agendar um horário para amanhã',
    'Vocês aceitam parcelamento?',
  ];

  const send = async () => {
    const text = input.trim();
    if (!text || sending) return;

    const next: Turn[] = [...turns, { role: 'user', content: text }];
    setTurns(next);
    setInput('');
    setSending(true);
    try {
      const res = await fetch('/api/ai/playground', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: next.map((t) => ({ role: t.role, content: t.content })),
          agent_id: agentId || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 504) {
          toast.error(
            'O servidor de IA demorou para responder (Timeout 504). O sistema tentou fallback automático; tente reenviar sua mensagem ou selecione outro modelo em Configurações.',
          );
        } else if (data.code === 'ai_not_configured') {
          toast.error(t('notConfigured'));
        } else {
          toast.error(data.error ?? t('noReply'));
        }
        setTurns(turns);
        setInput(text);
        return;
      }
      setTurns([
        ...next,
        {
          role: 'assistant',
          content:
            typeof data.reply === 'string' && data.reply.trim()
              ? data.reply
              : '',
          handoff: Boolean(data.handoff),
          actions: Array.isArray(data.actions) ? data.actions : undefined,
        },
      ]);
    } catch {
      toast.error(t('unreachable'));
      setTurns(turns);
      setInput(text);
    } finally {
      setSending(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void send();
    }
  };

  return (
    <div className="flex h-[60vh] min-h-[420px] flex-col rounded-xl border border-border bg-card">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-border px-4 py-3">
        <div className="flex items-center gap-2">
          <Bot className="h-4 w-4 text-primary" />
          <span className="text-sm font-medium text-foreground">{t('title')}</span>
          <span className="hidden text-xs text-muted-foreground sm:inline">{t('subtitle')}</span>
        </div>
        <div className="flex items-center gap-2">
          <label className="relative flex items-center" title="Agente usado neste teste">
            <Bot className="pointer-events-none absolute left-2 h-3.5 w-3.5 text-primary" />
            <select
              value={agentId}
              onChange={(event) => { setAgentId(event.target.value); setTurns([]); }}
              disabled={loadingAgents || sending}
              aria-label="Selecionar agente para testar"
              className="h-8 max-w-[180px] appearance-none rounded-md border border-border bg-background py-1 pl-7 pr-7 text-xs text-foreground outline-none focus:border-primary sm:max-w-[240px]"
            >
              {!agents.length && <option value="">Configuração global</option>}
              {agents.map((agent) => (
                <option key={agent.id} value={agent.id}>{agent.avatar_emoji || '🤖'} {agent.name}</option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-2 h-3 w-3 text-muted-foreground" />
          </label>
          <Button
          variant="ghost"
          size="sm"
          onClick={() => setTurns([])}
          disabled={turns.length === 0 || sending}
          className="text-muted-foreground"
        >
          <RotateCcw className="mr-1.5 h-3.5 w-3.5" /> {t('reset')}
          </Button>
        </div>
      </div>

      {selectedAgent && (
        <div className="flex flex-wrap items-center gap-2 border-b border-border/70 bg-muted/20 px-4 py-2 text-xs">
          <span className="font-semibold text-foreground">{selectedAgent.avatar_emoji || '🤖'} {selectedAgent.name}</span>
          <span className={cn('rounded-full border px-2 py-0.5', selectedAgent.is_active ? 'border-emerald-500/30 text-emerald-600' : 'border-amber-500/30 text-amber-600')}>
            {selectedAgent.is_active ? 'Ativo' : 'Pausado'}
          </span>
          {selectedAgent.whatsapp_channel?.name && <span className="text-muted-foreground">• {selectedAgent.whatsapp_channel.name}</span>}
          <span className="text-muted-foreground">• O teste não envia mensagens ao WhatsApp</span>
        </div>
      )}

      {/* Transcript */}
      <div ref={scrollRef} className="flex-1 space-y-4 overflow-y-auto p-4">
        {turns.length === 0 && (
          <div className="flex h-full flex-col items-center justify-center text-center text-sm text-muted-foreground">
            <Bot className="mb-2 h-8 w-8 text-muted-foreground/60" />
            <p>{t('emptyTitle')}</p>
            <p className="mt-1 text-xs">
              {t('emptyDesc')}
            </p>
            {onGoToSetup && (
              <Button
                variant="link"
                size="sm"
                onClick={onGoToSetup}
                className="mt-1 h-auto p-0 text-xs"
              >
                {t('goToSetup')} <ArrowRight className="ml-1 h-3 w-3" />
              </Button>
            )}
          </div>
        )}

        {turns.map((turn, i) => (
          <div
            key={i}
            className={cn(
              'flex gap-2',
              turn.role === 'user' ? 'justify-end' : 'justify-start',
            )}
          >
            {turn.role === 'assistant' && (
              <Bot className="mt-1 h-5 w-5 shrink-0 text-primary" />
            )}
            <div
              className={cn(
                'max-w-[80%] rounded-2xl px-3.5 py-2 text-sm',
                turn.role === 'user'
                  ? 'rounded-br-sm bg-primary text-primary-foreground'
                  : 'rounded-bl-sm bg-muted text-foreground',
              )}
            >
              {turn.content && <p className="whitespace-pre-wrap">{turn.content}</p>}

              {turn.role === 'assistant' && turn.actions && turn.actions.length > 0 && (
                <div className="mt-2 flex flex-col gap-1 border-t border-border/50 pt-1.5 text-xs">
                  {turn.actions.map((act, idx) => (
                    <div
                      key={idx}
                      className="inline-flex items-center gap-1.5 rounded-md bg-primary/10 px-2 py-1 font-mono text-[11px] text-primary"
                    >
                      <Zap className="h-3 w-3 shrink-0" />
                      <span>Ação executada: <strong>{act.tool}</strong></span>
                      {act.success && <CheckCircle2 className="h-3 w-3 text-emerald-500 ml-auto" />}
                    </div>
                  ))}
                </div>
              )}

              {turn.role === 'assistant' && turn.handoff && (
                <p
                  className={cn(
                    'flex items-center gap-1 text-xs text-amber-500',
                    turn.content && 'mt-1.5 border-t border-border/50 pt-1.5',
                  )}
                >
                  <UserCircle2 className="h-3.5 w-3.5" />
                  {t('handoff')}
                </p>
              )}
            </div>
            {turn.role === 'user' && (
              <UserCircle2 className="mt-1 h-5 w-5 shrink-0 text-muted-foreground" />
            )}
          </div>
        ))}

        {sending && (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Bot className="h-5 w-5 text-primary" />
            <Loader2 className="h-4 w-4 animate-spin" /> {t('thinking')}
          </div>
        )}
      </div>

      {/* Quick Prompts */}
      <div className="flex flex-wrap items-center gap-1.5 px-3 py-1.5 border-t border-border/40 bg-muted/20">
        <span className="text-[10px] text-muted-foreground flex items-center gap-1">
          <Zap className="h-3 w-3 text-primary" /> Testar:
        </span>
        {quickPrompts.map((sample, i) => (
          <button
            key={i}
            type="button"
            disabled={sending}
            onClick={() => setInput(sample)}
            className="rounded-full bg-muted/80 hover:bg-primary/10 hover:text-primary px-2.5 py-0.5 text-[10px] text-muted-foreground transition-colors disabled:opacity-50"
          >
            {sample}
          </button>
        ))}
      </div>

      {/* Composer */}
      <div className="flex items-end gap-2 border-t border-border p-3">
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={t('placeholder')}
          rows={1}
          className="flex-1 resize-none rounded-xl border border-border bg-muted px-4 py-2.5 text-sm text-foreground placeholder-muted-foreground outline-none focus:border-primary/50"
        />
        <Button
          size="sm"
          onClick={send}
          disabled={!input.trim() || sending}
          className="h-9 w-9 shrink-0 p-0"
        >
          {sending ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Send className="h-4 w-4" />
          )}
        </Button>
      </div>
    </div>
  );
}
