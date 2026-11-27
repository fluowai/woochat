'use client';

import { useEffect, useState } from 'react';
import { ModuleGate } from '@/components/layout/module-gate';
import { useTranslations } from 'next-intl';
import { Bot, Sparkles, Settings2, BarChart3, ShieldCheck, CheckCircle2, AlertCircle, Play } from 'lucide-react';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { MyAgentsTab } from '@/components/agents/my-agents-tab';
import { AiPlayground } from '@/components/agents/ai-playground';
import { AiUsageCard } from '@/components/agents/ai-usage';
import { SdrConfigTab } from '@/components/agents/sdr-config-tab';
import { AgentTemplatesTab } from '@/components/agents/agent-templates-tab';
import { AiConfig } from '@/components/settings/ai-config';
import { useAuth } from '@/hooks/use-auth';
import { canEditSettings } from '@/lib/auth/roles';

type Tab = 'my_agents' | 'templates' | 'playground' | 'sdr' | 'setup' | 'usage';

function AgentsPageContent() {
  const t = useTranslations('Agents');
  const { accountRole } = useAuth();
  const canViewUsage = accountRole ? canEditSettings(accountRole) : false;
  const [tab, setTab] = useState<Tab>('my_agents');
  const [playgroundAgentId, setPlaygroundAgentId] = useState<string | undefined>();
  const [decided, setDecided] = useState(false);
  const [configInfo, setConfigInfo] = useState<{
    configured: boolean;
    isActive?: boolean;
    autoReplyEnabled?: boolean;
    model?: string;
    provider?: string;
    usePlatformCredits?: boolean;
    remainingTokens?: number;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/ai/config');
        const data = await res.json().catch(() => ({}));
        if (!cancelled) {
          setConfigInfo({
            configured: Boolean(data?.configured),
            isActive: Boolean(data?.is_active),
            autoReplyEnabled: Boolean(data?.auto_reply_enabled),
            model: data?.model,
            provider: data?.provider,
            usePlatformCredits: Boolean(data?.use_platform_credits),
            remainingTokens: data?.freellm_credits?.remaining_tokens,
          });
          // Se ainda não configurado, guia para setup; caso contrário, vai para Meus Agentes
          setTab(data?.configured ? 'my_agents' : 'setup');
        }
      } catch {
        if (!cancelled) setTab('my_agents');
      } finally {
        if (!cancelled) setDecided(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Bot className="h-6 w-6 text-primary" />
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              {t('title')}
            </h1>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {t('description')}
          </p>
        </div>

        {configInfo && (
          <div className="flex flex-wrap items-center gap-2">
            {configInfo.usePlatformCredits && typeof configInfo.remainingTokens === 'number' && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
                <Sparkles className="h-3.5 w-3.5" />
                FreeLLM Mega ({configInfo.remainingTokens.toLocaleString('pt-BR')} tokens)
              </span>
            )}
            {configInfo.configured && configInfo.isActive && configInfo.autoReplyEnabled ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Agentes Autônomos Ativos (WhatsApp, Webchat & Omnichannel)
              </span>
            ) : configInfo.configured ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-xs font-medium text-amber-600 dark:text-amber-400">
                <AlertCircle className="h-3.5 w-3.5" />
                Agente em modo Rascunho / Playground
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted px-3 py-1 text-xs font-medium text-muted-foreground">
                <Bot className="h-3.5 w-3.5" />
                Agente Não Configurado
              </span>
            )}
          </div>
        )}
      </div>

      {decided && (
        <Tabs
          value={tab}
          onValueChange={(v) => setTab(v as Tab)}
          className="mt-6"
        >
          <TabsList className="grid grid-cols-2 sm:flex sm:flex-wrap h-auto p-1 gap-1">
            <TabsTrigger value="my_agents" className="data-[state=active]:bg-background">
              <Bot className="mr-1.5 h-4 w-4 text-primary" /> {t('tabMyAgents')}
            </TabsTrigger>
            <TabsTrigger value="templates">
              <Sparkles className="mr-1.5 h-4 w-4" /> {t('tabTemplates')}
            </TabsTrigger>
            <TabsTrigger value="playground">
              <Play className="mr-1.5 h-4 w-4" /> {t('tabPlayground')}
            </TabsTrigger>
            <TabsTrigger value="sdr">
              <ShieldCheck className="mr-1.5 h-4 w-4" /> {t('tabSdr')}
            </TabsTrigger>
            <TabsTrigger value="setup">
              <Settings2 className="mr-1.5 h-4 w-4" /> {t('tabSetup')}
            </TabsTrigger>
            {canViewUsage && (
              <TabsTrigger value="usage">
                <BarChart3 className="mr-1.5 h-4 w-4" /> {t('tabUsage')}
              </TabsTrigger>
            )}
          </TabsList>

          <TabsContent value="my_agents" className="mt-4">
            <MyAgentsTab
              onGoToTemplates={() => setTab('templates')}
              onGoToPlayground={(agentId) => { setPlaygroundAgentId(agentId); setTab('playground'); }}
            />
          </TabsContent>

          <TabsContent value="templates" className="mt-4">
            <AgentTemplatesTab
              onActivateSuccess={() => {
                setTab('my_agents');
              }}
              onGoToPlayground={(agentId) => { setPlaygroundAgentId(agentId); setTab('playground'); }}
            />
          </TabsContent>

          <TabsContent value="playground" className="mt-4">
            <AiPlayground initialAgentId={playgroundAgentId} onGoToSetup={() => setTab('setup')} />
          </TabsContent>

          <TabsContent value="sdr" className="mt-4">
            <SdrConfigTab />
          </TabsContent>

          <TabsContent value="setup" className="mt-4">
            <AiConfig />
          </TabsContent>

          {canViewUsage && (
            <TabsContent value="usage" className="mt-4">
              <AiUsageCard />
            </TabsContent>
          )}
        </Tabs>
      )}
    </div>
  );
}

export default function AgentsPage() {
  return (
    <ModuleGate moduleCode="ai_agents">
      <AgentsPageContent />
    </ModuleGate>
  );
}
