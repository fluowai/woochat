'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  MessageSquare,
  Search,
  RefreshCw,
  ArrowDownLeft,
  ArrowUpRight,
  Clock,
  User,
  ExternalLink,
  Loader2,
  CheckCheck,
  Check,
  Mic,
  FileText,
  Image as ImageIcon,
  Smartphone,
  CloudDownload,
  Sparkles,
  Inbox,
  Filter,
} from 'lucide-react';
import { toast } from 'sonner';
import Link from 'next/link';

export interface InstanceMessageItem {
  id: string;
  messageId: string;
  conversationId: string;
  contactId: string | null;
  contactName: string;
  contactPhone: string;
  direction: 'inbound' | 'outbound';
  senderType: 'customer' | 'agent' | 'bot';
  messageType: string;
  contentText: string;
  mediaUrl: string | null;
  status: string;
  createdAt: string;
  conversationStatus?: string;
}

interface InstanceMessagesModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  channel: {
    id?: string;
    name: string;
    phone_number_id: string;
    provider?: string;
    totalMessages?: number;
    inboundCount?: number;
    outboundCount?: number;
    conversationsCount?: number;
  } | null;
  onSyncSuccess?: () => void;
}

export function InstanceMessagesModal({
  open,
  onOpenChange,
  channel,
  onSyncSuccess,
}: InstanceMessagesModalProps) {
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [messages, setMessages] = useState<InstanceMessageItem[]>([]);
  const [search, setSearch] = useState('');
  const [directionFilter, setDirectionFilter] = useState<'all' | 'inbound' | 'outbound'>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | 'text' | 'audio' | 'media'>('all');
  const [stats, setStats] = useState({
    total: 0,
    inboundCount: 0,
    outboundCount: 0,
    conversationsCount: 0,
  });

  const loadMessages = useCallback(async () => {
    if (!open) return;
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      if (directionFilter !== 'all') params.set('direction', directionFilter);
      if (typeFilter !== 'all') {
        params.set('type', typeFilter === 'media' ? 'image' : typeFilter);
      }
      params.set('limit', '100');

      const res = await fetch(`/api/whatsapp/instances/messages?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setMessages(data.messages || []);
        setStats({
          total: data.total || 0,
          inboundCount: data.inboundCount || 0,
          outboundCount: data.outboundCount || 0,
          conversationsCount: data.conversationsCount || 0,
        });
      }
    } catch {
      toast.error('Erro ao carregar mensagens da instância');
    } finally {
      setLoading(false);
    }
  }, [open, search, directionFilter, typeFilter]);

  useEffect(() => {
    if (open) {
      loadMessages();
    } else {
      setSearch('');
      setDirectionFilter('all');
      setTypeFilter('all');
    }
  }, [open, loadMessages]);

  const handleSyncMessages = async (forceImport = false) => {
    try {
      setSyncing(true);
      const res = await fetch('/api/whatsapp/instances/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: forceImport ? 'import' : 'sync',
          sample: forceImport,
          phone: channel?.phone_number_id,
        }),
      });

      if (!res.ok) throw new Error('Falha na sincronização');
      const data = await res.json();
      toast.success(data.message || 'Mensagens sincronizadas com sucesso!');
      await loadMessages();
      onSyncSuccess?.();
    } catch {
      toast.error('Erro ao sincronizar mensagens da instância');
    } finally {
      setSyncing(false);
    }
  };

  const filteredMessages = useMemo(() => {
    return messages.filter((msg) => {
      if (search.trim()) {
        const query = search.toLowerCase();
        const matchesContent = msg.contentText.toLowerCase().includes(query);
        const matchesContact = msg.contactName.toLowerCase().includes(query);
        const matchesPhone = msg.contactPhone.toLowerCase().includes(query);
        if (!matchesContent && !matchesContact && !matchesPhone) return false;
      }
      if (directionFilter !== 'all' && msg.direction !== directionFilter) {
        return false;
      }
      if (typeFilter === 'audio' && msg.messageType !== 'audio') return false;
      if (typeFilter === 'media' && !['image', 'video', 'document'].includes(msg.messageType)) {
        return false;
      }
      return true;
    });
  }, [messages, search, directionFilter, typeFilter]);

  const formatDate = (isoString: string) => {
    try {
      const date = new Date(isoString);
      return new Intl.DateTimeFormat('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      }).format(date);
    } catch {
      return isoString;
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[90vh] flex flex-col p-0 gap-0 border-border bg-card shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="p-5 pb-4 border-b border-border/70 bg-gradient-to-r from-emerald-500/10 via-card to-card">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="size-11 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center shrink-0 shadow-sm shadow-emerald-500/10">
                <Smartphone className="size-5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <DialogTitle className="text-base sm:text-lg font-bold text-foreground truncate">
                    {channel?.name || 'Instância WhatsApp'}
                  </DialogTitle>
                  <Badge
                    variant="outline"
                    className="border-emerald-500/30 bg-emerald-500/10 text-emerald-400 font-mono text-[10px] shrink-0"
                  >
                    Online
                  </Badge>
                </div>
                <DialogDescription className="text-xs text-muted-foreground flex items-center gap-2 mt-0.5">
                  <span className="font-mono text-emerald-400 font-medium">
                    {channel?.phone_number_id || 'Linha Conectada'}
                  </span>
                  <span>•</span>
                  <span>Motor WooHub Baileys Multi-Device</span>
                </DialogDescription>
              </div>
            </div>

            <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleSyncMessages(false)}
                disabled={syncing || loading}
                className="h-8 text-xs gap-1.5 border-border/70"
                title="Sincronizar mensagens pendentes do WhatsApp"
              >
                <RefreshCw className={`size-3.5 ${syncing ? 'animate-spin' : ''}`} />
                <span>Sincronizar</span>
              </Button>

              <Button
                size="sm"
                onClick={() => handleSyncMessages(true)}
                disabled={syncing || loading}
                className="h-8 text-xs bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5 shadow-sm shadow-emerald-600/20"
                title="Importar histórico de mensagens do WhatsApp para o CRM"
              >
                <CloudDownload className="size-3.5" />
                <span>Importar Histórico</span>
              </Button>
            </div>
          </div>

          {/* Quick Metrics KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mt-4 pt-3 border-t border-border/50 text-xs">
            <div className="bg-card/70 rounded-xl p-2.5 border border-border/60">
              <span className="text-[11px] text-muted-foreground font-medium block">
                Total Importadas
              </span>
              <span className="text-base font-bold text-foreground">
                {stats.total.toLocaleString('pt-BR')} msgs
              </span>
            </div>

            <div className="bg-card/70 rounded-xl p-2.5 border border-border/60">
              <span className="text-[11px] text-emerald-400 font-medium flex items-center gap-1">
                <ArrowDownLeft className="size-3 text-emerald-400" />
                Recebidas (Clientes)
              </span>
              <span className="text-base font-bold text-emerald-400">
                {stats.inboundCount.toLocaleString('pt-BR')}
              </span>
            </div>

            <div className="bg-card/70 rounded-xl p-2.5 border border-border/60">
              <span className="text-[11px] text-blue-400 font-medium flex items-center gap-1">
                <ArrowUpRight className="size-3 text-blue-400" />
                Enviadas (Equipe/IA)
              </span>
              <span className="text-base font-bold text-blue-400">
                {stats.outboundCount.toLocaleString('pt-BR')}
              </span>
            </div>

            <div className="bg-card/70 rounded-xl p-2.5 border border-border/60">
              <span className="text-[11px] text-muted-foreground font-medium block">
                Conversas Ativas
              </span>
              <span className="text-base font-bold text-foreground">
                {stats.conversationsCount.toLocaleString('pt-BR')} chats
              </span>
            </div>
          </div>
        </div>

        {/* Filters & Search Toolbar */}
        <div className="p-3 sm:px-5 bg-muted/30 border-b border-border/60 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
            <Input
              placeholder="Buscar em mensagens, nomes ou números de telefone..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-8 h-8 text-xs bg-card/60"
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
            {/* Direction Filter Tabs */}
            <div className="flex items-center p-0.5 rounded-lg bg-card border border-border text-[11px] font-medium shrink-0">
              <button
                type="button"
                onClick={() => setDirectionFilter('all')}
                className={`px-2.5 py-1 rounded-md transition-all ${
                  directionFilter === 'all'
                    ? 'bg-muted text-foreground font-semibold shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                Todas
              </button>
              <button
                type="button"
                onClick={() => setDirectionFilter('inbound')}
                className={`px-2.5 py-1 rounded-md flex items-center gap-1 transition-all ${
                  directionFilter === 'inbound'
                    ? 'bg-emerald-500/15 text-emerald-400 font-semibold shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <ArrowDownLeft className="size-3" />
                Recebidas
              </button>
              <button
                type="button"
                onClick={() => setDirectionFilter('outbound')}
                className={`px-2.5 py-1 rounded-md flex items-center gap-1 transition-all ${
                  directionFilter === 'outbound'
                    ? 'bg-blue-500/15 text-blue-400 font-semibold shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <ArrowUpRight className="size-3" />
                Enviadas
              </button>
            </div>

            {/* Type Filter Tabs */}
            <div className="flex items-center p-0.5 rounded-lg bg-card border border-border text-[11px] font-medium shrink-0">
              <button
                type="button"
                onClick={() => setTypeFilter('all')}
                className={`px-2 py-1 rounded-md transition-all ${
                  typeFilter === 'all'
                    ? 'bg-muted text-foreground font-semibold'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                Tipo
              </button>
              <button
                type="button"
                onClick={() => setTypeFilter('audio')}
                className={`px-2 py-1 rounded-md flex items-center gap-1 transition-all ${
                  typeFilter === 'audio'
                    ? 'bg-amber-500/15 text-amber-400 font-semibold'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <Mic className="size-3" />
                Áudios
              </button>
              <button
                type="button"
                onClick={() => setTypeFilter('media')}
                className={`px-2 py-1 rounded-md flex items-center gap-1 transition-all ${
                  typeFilter === 'media'
                    ? 'bg-purple-500/15 text-purple-400 font-semibold'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <ImageIcon className="size-3" />
                Mídias
              </button>
            </div>
          </div>
        </div>

        {/* Message Feed Container */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3 min-h-[300px] max-h-[500px]">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-16 text-center space-y-2 text-muted-foreground">
              <Loader2 className="size-7 animate-spin text-emerald-500" />
              <p className="text-xs">Carregando histórico de mensagens importadas...</p>
            </div>
          ) : filteredMessages.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center space-y-3">
              <div className="size-12 rounded-full bg-emerald-500/10 text-emerald-500 flex items-center justify-center">
                <MessageSquare className="size-6" />
              </div>
              <div className="space-y-1 max-w-sm">
                <h4 className="text-sm font-semibold text-foreground">
                  {search.trim() || directionFilter !== 'all' || typeFilter !== 'all'
                    ? 'Nenhuma mensagem encontrada com esses filtros'
                    : 'Nenhuma mensagem importada ainda nesta instância'}
                </h4>
                <p className="text-xs text-muted-foreground">
                  {search.trim() || directionFilter !== 'all' || typeFilter !== 'all'
                    ? 'Tente ajustar os termos de busca ou remover os filtros aplicados.'
                    : 'Conecte sua instância e sincronize as conversas para visualizar as mensagens trocadas pelo WhatsApp.'}
                </p>
              </div>

              {!search.trim() && directionFilter === 'all' && (
                <Button
                  size="sm"
                  onClick={() => handleSyncMessages(true)}
                  disabled={syncing}
                  className="text-xs bg-emerald-600 hover:bg-emerald-700 text-white gap-2 mt-2 shadow-sm"
                >
                  <CloudDownload className="size-3.5" />
                  Importar Conversas & Mensagens de Exemplo
                </Button>
              )}
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredMessages.map((msg) => {
                const isInbound = msg.direction === 'inbound';
                return (
                  <div
                    key={msg.id}
                    className={`p-3.5 rounded-2xl border transition-all ${
                      isInbound
                        ? 'bg-card hover:bg-card/80 border-border/80'
                        : 'bg-emerald-500/5 hover:bg-emerald-500/10 border-emerald-500/20'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className={`size-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                            isInbound
                              ? 'bg-emerald-500/20 text-emerald-400'
                              : 'bg-blue-500/20 text-blue-400'
                          }`}
                        >
                          {msg.contactName.charAt(0).toUpperCase() || 'C'}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-xs text-foreground truncate">
                              {msg.contactName}
                            </span>
                            <span className="font-mono text-[11px] text-muted-foreground hidden sm:inline">
                              {msg.contactPhone}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground mt-0.5">
                            <span
                              className={`inline-flex items-center gap-1 font-medium ${
                                isInbound ? 'text-emerald-400' : 'text-blue-400'
                              }`}
                            >
                              {isInbound ? (
                                <>
                                  <ArrowDownLeft className="size-3" />
                                  Recebida do Cliente
                                </>
                              ) : (
                                <>
                                  <ArrowUpRight className="size-3" />
                                  Enviada pelo CRM ({msg.senderType === 'bot' ? 'IA' : 'Atendente'})
                                </>
                              )}
                            </span>
                            <span>•</span>
                            <Clock className="size-3 inline" />
                            <span>{formatDate(msg.createdAt)}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <Link
                          href={`/inbox?c=${msg.conversationId}`}
                          onClick={() => onOpenChange(false)}
                        >
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 text-[11px] text-emerald-400 hover:text-emerald-300 hover:bg-emerald-500/10 gap-1 px-2"
                            title="Abrir este chat no Inbox"
                          >
                            <Inbox className="size-3" />
                            <span className="hidden sm:inline">Ver no Inbox</span>
                            <ExternalLink className="size-2.5" />
                          </Button>
                        </Link>
                      </div>
                    </div>

                    {/* Message Bubble Content */}
                    <div className="mt-2 text-xs leading-relaxed text-foreground bg-muted/40 p-2.5 rounded-xl border border-border/40 font-normal">
                      {msg.messageType === 'audio' && (
                        <div className="flex items-center gap-2 text-amber-400 font-medium mb-1">
                          <Mic className="size-3.5" />
                          <span>Mensagem de Voz / Áudio WhatsApp</span>
                        </div>
                      )}
                      {msg.messageType === 'image' && (
                        <div className="flex items-center gap-2 text-purple-400 font-medium mb-1">
                          <ImageIcon className="size-3.5" />
                          <span>Imagem Recebida</span>
                        </div>
                      )}
                      {msg.messageType === 'document' && (
                        <div className="flex items-center gap-2 text-blue-400 font-medium mb-1">
                          <FileText className="size-3.5" />
                          <span>Documento Anexo</span>
                        </div>
                      )}
                      <p className="whitespace-pre-wrap break-words">{msg.contentText}</p>
                    </div>

                    <div className="mt-1.5 flex items-center justify-between text-[10px] text-muted-foreground px-1">
                      <span className="font-mono text-muted-foreground/80">
                        ID: {msg.messageId.slice(0, 16)}...
                      </span>
                      <span className="flex items-center gap-1">
                        {msg.status === 'read' ? (
                          <>
                            <CheckCheck className="size-3 text-blue-400" />
                            <span className="text-blue-400">Lida</span>
                          </>
                        ) : msg.status === 'delivered' ? (
                          <>
                            <CheckCheck className="size-3 text-emerald-400" />
                            <span className="text-emerald-400">Entregue</span>
                          </>
                        ) : (
                          <>
                            <Check className="size-3" />
                            <span>Enviada</span>
                          </>
                        )}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-3 sm:px-5 border-t border-border/70 bg-card/60 flex items-center justify-between text-xs text-muted-foreground">
          <div className="flex items-center gap-2">
            <span className="size-2 rounded-full bg-emerald-400 animate-pulse"></span>
            <span>Instância integrada via WooHub API</span>
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
            className="text-xs h-8"
          >
            Fechar
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
