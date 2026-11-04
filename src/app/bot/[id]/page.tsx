'use client';

import { Suspense, useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import { Loader2, AlertCircle, Bot } from 'lucide-react';
import { BotWebChat } from '@/components/flows/bot-web-chat';
import { Button } from '@/components/ui/button';

export default function PublicBotPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-screen items-center justify-center bg-background">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin" />
            Carregando chat...
          </div>
        </div>
      }
    >
      <PublicBotPageInner />
    </Suspense>
  );
}

function PublicBotPageInner() {
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [flow, setFlow] = useState<any>(null);
  const [nodes, setNodes] = useState<any[]>([]);

  const viewParam = searchParams.get('view') as 'whatsapp' | 'clean' | null;

  const loadBot = async () => {
    if (!params.id) return;
    try {
      setLoading(true);
      setError(null);
      const res = await fetch(`/api/bot/${params.id}`);
      if (!res.ok) {
        throw new Error('Funil não encontrado ou indisponível no momento.');
      }
      const data = await res.json();
      setFlow(data.flow);
      setNodes(data.nodes || []);
    } catch (err: any) {
      setError(err?.message || 'Erro ao carregar o chat do funil.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBot();
  }, [params.id]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0b141a] flex flex-col items-center justify-center p-4">
        <div className="flex flex-col items-center gap-3">
          <div className="size-12 rounded-2xl bg-[#00a884]/15 text-[#00a884] border border-[#00a884]/30 flex items-center justify-center animate-pulse">
            <Bot className="size-6" />
          </div>
          <div className="flex items-center gap-2 text-xs text-[#8696a0] font-medium">
            <Loader2 className="size-4 animate-spin text-[#00a884]" />
            <span>Iniciando atendimento...</span>
          </div>
        </div>
      </div>
    );
  }

  if (error || !flow) {
    return (
      <div className="min-h-screen bg-[#0b141a] flex flex-col items-center justify-center p-4">
        <div className="max-w-md w-full p-6 rounded-2xl border border-[#2a3942] bg-[#202c33] text-center space-y-4 shadow-xl">
          <div className="size-12 rounded-full bg-destructive/10 text-destructive flex items-center justify-center mx-auto">
            <AlertCircle className="size-6" />
          </div>
          <div>
            <h2 className="text-base font-bold text-[#e9edef]">Chat Indisponível</h2>
            <p className="text-xs text-[#8696a0] mt-1">
              {error || 'Não foi possível carregar a conversa com o assistente.'}
            </p>
          </div>
          <Button
            size="sm"
            onClick={loadBot}
            className="text-xs bg-[#00a884] hover:bg-[#008f72] text-white"
          >
            Tentar Novamente
          </Button>
        </div>
      </div>
    );
  }

  const initialMode = viewParam || flow.trigger_config?.view_mode || 'whatsapp';

  return (
    <div className="w-screen h-screen h-dvh max-h-screen overflow-hidden bg-[#111b21] flex flex-col p-0 m-0">
      <BotWebChat
        flowId={flow.id}
        flowName={flow.name}
        nodes={nodes}
        entryNodeId={flow.entry_node_id}
        initialViewMode={initialMode}
        isEmbedded={false}
      />
    </div>
  );
}
