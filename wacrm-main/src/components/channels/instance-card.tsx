'use client';

import { useState } from 'react';
import {
  Smartphone,
  MessageSquare,
  RefreshCw,
  Trash2,
  Inbox,
  Sparkles,
  ExternalLink,
  Edit2,
  Check,
  X,
  Copy,
  CheckCheck,
  ArrowDownLeft,
  ArrowUpRight,
  ShieldCheck,
  Activity,
  Zap,
  MoreVertical,
  Star,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { toast } from 'sonner';
import Link from 'next/link';

export interface ConnectedChannel {
  id: string;
  name: string;
  phone_number_id: string;
  provider: string;
  connection_state: string;
  created_at?: string;
  updated_at?: string;
  totalMessages?: number;
  inboundCount?: number;
  outboundCount?: number;
  conversationsCount?: number;
  lastMessageText?: string | null;
  lastMessageAt?: string | null;
  syncStatus?: string;
}

interface InstanceCardProps {
  channel: ConnectedChannel;
  isDefaultProvider: boolean;
  onViewMessages: (channel: ConnectedChannel) => void;
  onSyncMessages: (channel: ConnectedChannel) => Promise<void>;
  onDisconnect: (phone: string) => Promise<void>;
  onRename?: (id: string, newName: string) => Promise<void>;
  onSetDefault?: (provider: 'wa-akg' | 'meta') => Promise<void>;
}

export function InstanceCard({
  channel,
  isDefaultProvider,
  onViewMessages,
  onSyncMessages,
  onDisconnect,
  onRename,
  onSetDefault,
}: InstanceCardProps) {
  const [isEditingName, setIsEditingName] = useState(false);
  const [editedName, setEditedName] = useState(channel.name);
  const [isSavingName, setIsSavingName] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [showDisconnectConfirm, setShowDisconnectConfirm] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleCopyPhone = () => {
    if (!channel.phone_number_id) return;
    navigator.clipboard.writeText(channel.phone_number_id);
    setCopied(true);
    toast.success('Número copiado para a área de transferência');
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSaveName = async () => {
    if (!editedName.trim() || editedName === channel.name) {
      setIsEditingName(false);
      return;
    }
    try {
      setIsSavingName(true);
      if (onRename) {
        await onRename(channel.id, editedName.trim());
      } else {
        const res = await fetch('/api/whatsapp/instances', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: channel.id,
            phone: channel.phone_number_id,
            name: editedName.trim(),
          }),
        });
        if (!res.ok) throw new Error('Falha ao renomear');
      }
      toast.success('Nome da instância atualizado');
      setIsEditingName(false);
    } catch {
      toast.error('Erro ao salvar nome da instância');
    } finally {
      setIsSavingName(false);
    }
  };

  const handleTriggerSync = async () => {
    try {
      setIsSyncing(true);
      await onSyncMessages(channel);
    } finally {
      setIsSyncing(false);
    }
  };

  const totalMsgs = channel.totalMessages ?? 0;
  const inMsgs = channel.inboundCount ?? 0;
  const outMsgs = channel.outboundCount ?? 0;
  const convCount = channel.conversationsCount ?? 0;

  return (
    <>
      <Card className="border border-border/80 bg-card/95 hover:border-emerald-500/50 hover:shadow-xl hover:shadow-emerald-500/5 transition-all duration-300 rounded-2xl overflow-hidden flex flex-col justify-between">
        <div>
          {/* Top Status & Brand Strip */}
          <div className="bg-gradient-to-r from-emerald-500/10 via-emerald-500/5 to-transparent px-5 py-2.5 border-b border-border/50 flex items-center justify-between text-[11px]">
            <div className="flex items-center gap-2">
              <span className="relative flex size-2">
                <span className="animate-ping absolute inline-flex size-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full size-2 bg-emerald-500"></span>
              </span>
              <span className="font-semibold text-emerald-400 uppercase tracking-wider text-[10px]">
                Conectado & Online
              </span>
              <span className="text-muted-foreground/60">•</span>
              <span className="text-muted-foreground font-mono">WooHub Baileys Multi-Device</span>
            </div>

            <div className="flex items-center gap-1.5">
              {isDefaultProvider ? (
                <Badge
                  variant="outline"
                  className="border-emerald-500/40 bg-emerald-500/10 text-emerald-400 text-[10px] gap-1 px-2 py-0.5"
                >
                  <Star className="size-3 fill-emerald-400" />
                  Canal Principal
                </Badge>
              ) : (
                <Badge
                  variant="outline"
                  className="border-border text-muted-foreground text-[10px] px-2 py-0.5"
                >
                  Secundário
                </Badge>
              )}
            </div>
          </div>

          {/* Instance Identity Header */}
          <CardHeader className="p-5 pb-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="size-12 rounded-2xl bg-gradient-to-br from-emerald-500/20 to-emerald-600/10 border border-emerald-500/30 text-emerald-400 flex items-center justify-center shrink-0 shadow-inner">
                  <Smartphone className="size-6" />
                </div>

                <div className="min-w-0 flex-1">
                  {isEditingName ? (
                    <div className="flex items-center gap-1.5">
                      <Input
                        value={editedName}
                        onChange={(e) => setEditedName(e.target.value)}
                        className="h-7 text-xs font-semibold py-0 px-2 bg-background"
                        autoFocus
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleSaveName();
                          if (e.key === 'Escape') setIsEditingName(false);
                        }}
                      />
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={handleSaveName}
                        disabled={isSavingName}
                        className="h-7 w-7 p-0 text-emerald-400 hover:text-emerald-300"
                      >
                        <Check className="size-3.5" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setIsEditingName(false)}
                        className="h-7 w-7 p-0 text-muted-foreground"
                      >
                        <X className="size-3.5" />
                      </Button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5 group/name">
                      <CardTitle className="text-base font-bold truncate text-foreground">
                        {channel.name}
                      </CardTitle>
                      <button
                        type="button"
                        onClick={() => {
                          setEditedName(channel.name);
                          setIsEditingName(true);
                        }}
                        className="opacity-0 group-hover/name:opacity-100 transition-opacity text-muted-foreground hover:text-foreground p-0.5 rounded"
                        title="Renomear instância"
                      >
                        <Edit2 className="size-3" />
                      </button>
                    </div>
                  )}

                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="text-xs font-mono font-medium text-emerald-400">
                      {channel.phone_number_id}
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyPhone}
                      className="text-muted-foreground hover:text-foreground transition-colors p-0.5 rounded"
                      title="Copiar número"
                    >
                      {copied ? (
                        <CheckCheck className="size-3 text-emerald-400" />
                      ) : (
                        <Copy className="size-3" />
                      )}
                    </button>
                  </div>
                </div>
              </div>

              {/* Options Menu */}
              <DropdownMenu>
                <DropdownMenuTrigger
                  className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors"
                  aria-label="Opções da instância"
                >
                  <MoreVertical className="size-4" />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="text-xs">
                  <DropdownMenuItem onClick={() => setIsEditingName(true)}>
                    <Edit2 className="size-3.5 mr-2" />
                    Renomear Instância
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={handleTriggerSync}>
                    <RefreshCw className="size-3.5 mr-2" />
                    Sincronizar Mensagens
                  </DropdownMenuItem>
                  {onSetDefault && !isDefaultProvider && (
                    <DropdownMenuItem onClick={() => onSetDefault('wa-akg')}>
                      <Star className="size-3.5 mr-2 text-emerald-400" />
                      Definir como Canal Padrão
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={() => setShowDisconnectConfirm(true)}
                    className="text-destructive focus:text-destructive"
                  >
                    <Trash2 className="size-3.5 mr-2" />
                    Desconectar Linha
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </CardHeader>

          {/* Key Metrics Grid (Mensagens Importadas, Recebidas, Enviadas, Conversas) */}
          <CardContent className="p-5 pt-1 space-y-4">
            <div className="grid grid-cols-2 gap-2 text-xs">
              {/* Metric 1: Mensagens Importadas */}
              <div className="p-3 rounded-xl bg-muted/40 border border-border/60 hover:bg-muted/60 transition-colors">
                <div className="flex items-center justify-between text-muted-foreground text-[11px] mb-1">
                  <span className="font-medium">Mensagens Importadas</span>
                  <MessageSquare className="size-3.5 text-emerald-400" />
                </div>
                <div className="text-lg font-bold text-foreground">
                  {totalMsgs.toLocaleString('pt-BR')}
                </div>
                <span className="text-[10px] text-muted-foreground">sincronizadas no CRM</span>
              </div>

              {/* Metric 2: Conversas / Chats */}
              <div className="p-3 rounded-xl bg-muted/40 border border-border/60 hover:bg-muted/60 transition-colors">
                <div className="flex items-center justify-between text-muted-foreground text-[11px] mb-1">
                  <span className="font-medium">Conversas no Inbox</span>
                  <Inbox className="size-3.5 text-blue-400" />
                </div>
                <div className="text-lg font-bold text-foreground">
                  {convCount.toLocaleString('pt-BR')}
                </div>
                <span className="text-[10px] text-muted-foreground">contatos atendidos</span>
              </div>

              {/* Metric 3: Recebidas (Inbound) */}
              <div className="p-2.5 rounded-xl bg-emerald-500/5 border border-emerald-500/15">
                <div className="flex items-center gap-1.5 text-emerald-400 text-[11px] font-medium mb-0.5">
                  <ArrowDownLeft className="size-3" />
                  <span>Recebidas</span>
                </div>
                <div className="text-sm font-bold text-emerald-400">
                  {inMsgs.toLocaleString('pt-BR')} msgs
                </div>
              </div>

              {/* Metric 4: Enviadas (Outbound) */}
              <div className="p-2.5 rounded-xl bg-blue-500/5 border border-blue-500/15">
                <div className="flex items-center gap-1.5 text-blue-400 text-[11px] font-medium mb-0.5">
                  <ArrowUpRight className="size-3" />
                  <span>Enviadas</span>
                </div>
                <div className="text-sm font-bold text-blue-400">
                  {outMsgs.toLocaleString('pt-BR')} msgs
                </div>
              </div>
            </div>

            {/* Live Message Snippet */}
            <div className="rounded-xl border border-border/60 bg-muted/20 p-3 space-y-1 text-xs">
              <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                <span className="font-medium flex items-center gap-1">
                  <Activity className="size-3 text-emerald-400" />
                  Última Atividade
                </span>
                <span className="font-mono text-[10px]">
                  {channel.lastMessageAt
                    ? new Date(channel.lastMessageAt).toLocaleTimeString('pt-BR', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })
                    : 'Ativa'}
                </span>
              </div>
              <p className="text-foreground/90 italic truncate text-[11px]">
                {channel.lastMessageText ? `"${channel.lastMessageText}"` : 'Aguardando novas mensagens...'}
              </p>
            </div>

            {/* Technical Capabilities Badges */}
            <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[10px]">
              <span className="px-2 py-0.5 rounded-md bg-muted/60 text-muted-foreground border border-border/40">
                Sem custo por envio
              </span>
              <span className="px-2 py-0.5 rounded-md bg-muted/60 text-muted-foreground border border-border/40">
                Livre de restrição 24h
              </span>
              <span className="px-2 py-0.5 rounded-md bg-muted/60 text-muted-foreground border border-border/40">
                Áudio PTT & Mídias
              </span>
            </div>
          </CardContent>
        </div>

        {/* Action Buttons Bar */}
        <div className="p-4 pt-2 border-t border-border/60 bg-muted/10 flex flex-col sm:flex-row items-center gap-2">
          {/* Main Action: View Imported Messages */}
          <Button
            type="button"
            size="sm"
            onClick={() => onViewMessages(channel)}
            className="w-full sm:flex-1 h-9 text-xs bg-emerald-600 hover:bg-emerald-700 text-white gap-2 shadow-md shadow-emerald-600/20 font-medium"
          >
            <MessageSquare className="size-3.5" />
            <span>Ver Mensagens Importadas</span>
          </Button>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            {/* Sync Messages */}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleTriggerSync}
              disabled={isSyncing}
              className="flex-1 sm:flex-initial h-9 text-xs gap-1.5 border-border/80 hover:bg-emerald-500/10 hover:text-emerald-400 hover:border-emerald-500/40"
              title="Sincronizar mensagens agora"
            >
              <RefreshCw className={`size-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Sincronizar</span>
            </Button>

            {/* Open in Inbox */}
            <Link href="/inbox" className="flex-1 sm:flex-initial">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-full h-9 text-xs gap-1.5 border-border/80"
                title="Ir para o Inbox de atendimento"
              >
                <Inbox className="size-3.5" />
                <span className="hidden sm:inline">Inbox</span>
              </Button>
            </Link>

            {/* Disconnect */}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setShowDisconnectConfirm(true)}
              className="h-9 w-9 p-0 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
              title="Desconectar linha"
            >
              <Trash2 className="size-3.5" />
            </Button>
          </div>
        </div>
      </Card>

      {/* Disconnect Confirmation Dialog */}
      <Dialog open={showDisconnectConfirm} onOpenChange={setShowDisconnectConfirm}>
        <DialogContent className="border-border bg-card sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-foreground">
              Desconectar Linha {channel.phone_number_id}?
            </DialogTitle>
            <DialogDescription className="text-muted-foreground text-xs leading-relaxed">
              Tem certeza que deseja desconectar a instância <b>{channel.name}</b> (
              {channel.phone_number_id})? O atendimento automático e os disparos por este número
              ficarão pausados até uma nova reconexão.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowDisconnectConfirm(false)}
              className="text-xs"
            >
              Cancelar
            </Button>
            <Button
              size="sm"
              onClick={() => {
                setShowDisconnectConfirm(false);
                onDisconnect(channel.phone_number_id);
              }}
              className="bg-destructive hover:bg-destructive/90 text-white text-xs"
            >
              Confirmar Desconexão
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
