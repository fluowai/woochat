'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { Loader2, AlertCircle, Bot } from 'lucide-react';
import { BotWebChat } from '@/components/flows/bot-web-chat';
import { Button } from '@/components/ui/button';

export default function PublicBotPage() {
  const params = useParams<{ id: string }>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [flow, setFlow] = useState<any>(null);
  const [nodes, setNodes] = useState<any[]>([]);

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
      <div className="min-h-screen bg-background flex flex-col items-center justify-center p-4">
        <div className="flex flex-col items-center gap-3">
          <div className="size-12 rounded-2xl bg-primary/10 text-primary border border-primary/20 flex items-center justify-center animate-pulse">
            <Bot className="size-6" />
          </div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground font-medium">
            <Loader2 className="size-4 animate-spin text-primary" />
            <span>Iniciando atendimento...</span>
          </div>
        </div>
      </div>
    );
  }

  if (error || !flow) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center p-4">
        <div className="max-w-md w-full p-6 rounded-2xl border border-border bg-card text-center space-y-4 shadow-xl">
          <div className="size-12 rounded-full bg-destructive/10 text-destructive flex items-center justify-center mx-auto">
            <AlertCircle className="size-6" />
          </div>
          <div>
            <h2 className="text-base font-bold text-foreground">Chat Indisponível</h2>
            <p className="text-xs text-muted-foreground mt-1">
              {error || 'Não foi possível carregar a conversa com o assistente.'}
            </p>
          </div>
          <Button
            size="sm"
            onClick={loadBot}
            className="text-xs bg-primary hover:bg-primary/90 text-primary-foreground"
          >
            Tentar Novamente
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen h-screen bg-radial from-muted/30 via-background to-background flex flex-col items-center justify-center sm:p-4 md:p-6 overflow-hidden">
      <div className="w-full h-full sm:max-w-md sm:h-[90vh] sm:rounded-2xl overflow-hidden shadow-2xl flex flex-col border border-border/80 bg-card">
        <BotWebChat
          flowName={flow.name}
          nodes={nodes}
          entryNodeId={flow.entry_node_id}
          isEmbedded={true}
        />
      </div>
    </div>
  );
}
