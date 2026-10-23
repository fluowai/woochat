'use client';

import { useEffect, useState, useCallback, useMemo } from 'react';
import {
  Smartphone,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  QrCode,
  RefreshCw,
  Zap,
  Globe,
  ExternalLink,
  Loader2,
  Check,
  Sparkles,
  Plus,
  Trash2,
  MessageSquare,
  Settings,
  AlertCircle,
  Star,
  Search,
  CloudDownload,
  Inbox,
  Filter,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { toast } from 'sonner';
import { WaAkgConnectModal } from '@/components/settings/wa-akg-connect-modal';
import { InstanceCard, type ConnectedChannel } from '@/components/channels/instance-card';
import { InstanceMessagesModal } from '@/components/channels/instance-messages-modal';
import { createClient } from '@/lib/supabase/client';
import { useAuth } from '@/hooks/use-auth';
import Link from 'next/link';

interface WooHubStatus {
  status: 'connected' | 'disconnected' | 'scan_qr' | 'loading' | 'offline';
  phone?: string | null;
  sessionId?: string;
}

export default function ChannelsPage() {
  const { accountId, canEditSettings } = useAuth();
  const [loading, setLoading] = useState(true);
  const [savingProvider, setSavingProvider] = useState(false);
  const [showWooHubModal, setShowWooHubModal] = useState(false);
  // WooHub API is always the primary default provider
  const [activeProvider, setActiveProvider] = useState<'wa-akg' | 'meta'>('wa-akg');
  const [connectedLines, setConnectedLines] = useState<ConnectedChannel[]>([]);
  const [instanceSearch, setInstanceSearch] = useState('');

  // Instance Messages Modal State
  const [selectedChannelForMessages, setSelectedChannelForMessages] =
    useState<ConnectedChannel | null>(null);
  const [showMessagesModal, setShowMessagesModal] = useState(false);

  // Global Message & Traffic Stats
  const [stats, setStats] = useState({
    totalMessages: 0,
    inboundCount: 0,
    outboundCount: 0,
    conversationsCount: 0,
  });

  // Meta Status (Secondary / Contingency)
  const [metaStatus, setMetaStatus] = useState<{
    configured: boolean;
    phone?: string;
    wabaId?: string;
  }>({ configured: false });

  // WooHub Status (Primary WhatsApp Engine - WA-AKG Baileys)
  const [wooHubStatus, setWooHubStatus] = useState<WooHubStatus>({
    status: 'disconnected',
  });

  const loadChannels = useCallback(async () => {
    if (!accountId) return;
    try {
      setLoading(true);

      // Guard against mock mode or non-UUID account IDs
      if (
        accountId.startsWith('mock-') ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(accountId)
      ) {
        setMetaStatus({ configured: false });
        setActiveProvider('wa-akg');
      } else {
        const supabase = createClient();
        // 1. Fetch WhatsApp Config
        const { data: config } = await supabase
          .from('whatsapp_config')
          .select('*')
          .eq('account_id', accountId)
          .maybeSingle();

        if (config) {
          setMetaStatus({
            configured: Boolean(config.phone_number_id && config.access_token),
            phone: config.phone_number_id ? `ID: ${config.phone_number_id}` : undefined,
            wabaId: config.waba_id || undefined,
          });
          // WooHub (wa-akg) is primary by default unless explicitly configured as meta
          setActiveProvider(config.provider === 'meta' ? 'meta' : 'wa-akg');
        } else {
          setActiveProvider('wa-akg');
        }
      }

      // 2. Fetch WooHub live instances and enriched connected channels with message stats
      try {
        const res = await fetch('/api/whatsapp/instances');
        if (res.ok) {
          const data = await res.json();
          setWooHubStatus({
            status:
              data.status === 'connected'
                ? 'connected'
                : data.status === 'scan_qr'
                ? 'scan_qr'
                : data.status === 'offline'
                ? 'offline'
                : 'disconnected',
            phone: data.phone || null,
            sessionId: data.sessionId,
          });

          if (Array.isArray(data.channels)) {
            setConnectedLines(data.channels);
          }

          if (data.stats) {
            setStats(data.stats);
          }
        }
      } catch {
        // quiet fallback
      }
    } catch (err) {
      console.warn('Error loading channels:', err);
    } finally {
      setLoading(false);
    }
  }, [accountId]);

  useEffect(() => {
    loadChannels();
  }, [loadChannels]);

  const handleSetDefaultProvider = async (provider: 'wa-akg' | 'meta') => {
    if (!accountId || !canEditSettings) return;
    try {
      setSavingProvider(true);

      if (
        accountId.startsWith('mock-') ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(accountId)
      ) {
        setActiveProvider(provider);
        toast.success(
          provider === 'wa-akg'
            ? 'WooHub API definida como canal principal de envio'
            : 'Meta Cloud API definida como canal secundário de envio'
        );
        return;
      }

      const supabase = createClient();
      const { error } = await supabase
        .from('whatsapp_config')
        .update({ provider })
        .eq('account_id', accountId);

      if (error) throw error;
      setActiveProvider(provider);
      toast.success(
        provider === 'wa-akg'
          ? 'WooHub API definida como canal principal de envio'
          : 'Meta Cloud API definida como canal secundário de envio'
      );
    } catch {
      toast.error('Erro ao atualizar o canal de envio');
    } finally {
      setSavingProvider(false);
    }
  };

  const handleDisconnectLine = async (phone: string) => {
    try {
      setLoading(true);
      const res = await fetch(`/api/whatsapp/instances?phone=${encodeURIComponent(phone)}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        toast.success(`Instância ${phone} desconectada com sucesso`);
        await loadChannels();
      } else {
        throw new Error('Falha ao desconectar');
      }
    } catch {
      toast.error('Erro ao desconectar instância WooHub');
    } finally {
      setLoading(false);
    }
  };

  const handleRenameChannel = async (id: string, newName: string) => {
    const res = await fetch('/api/whatsapp/instances', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, name: newName }),
    });
    if (!res.ok) throw new Error('Falha ao renomear');
    await loadChannels();
  };

  const handleSyncChannel = async (channel: ConnectedChannel) => {
    try {
      const res = await fetch('/api/whatsapp/instances/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'sync',
          phone: channel.phone_number_id,
        }),
      });
      if (!res.ok) throw new Error('Falha ao sincronizar');
      const data = await res.json();
      toast.success(data.message || 'Mensagens sincronizadas com sucesso');
      await loadChannels();
    } catch {
      toast.error('Erro ao sincronizar mensagens da instância');
    }
  };

  const handleViewMessages = (channel: ConnectedChannel) => {
    setSelectedChannelForMessages(channel);
    setShowMessagesModal(true);
  };

  const filteredLines = useMemo(() => {
    if (!instanceSearch.trim()) return connectedLines;
    const q = instanceSearch.toLowerCase();
    return connectedLines.filter(
      (line) =>
        line.name.toLowerCase().includes(q) || line.phone_number_id.toLowerCase().includes(q)
    );
  }, [connectedLines, instanceSearch]);

  return (
    <div className="space-y-8 max-w-6xl mx-auto pb-16">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-border/60 pb-5">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
              Canais de Mensageria & Instâncias
            </h1>
            <Badge
              variant="outline"
              className="border-emerald-500/40 bg-emerald-500/10 text-emerald-400 font-mono text-xs"
            >
              WooHub API (Principal)
            </Badge>
            <Badge
              variant="outline"
              className="border-blue-500/30 bg-blue-500/10 text-blue-400 font-mono text-xs"
            >
              Meta Oficial (Secundária)
            </Badge>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Gerencie as conexões de API, visualize instâncias conectadas em cards profissionais e
            acompanhe mensagens importadas no CRM.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <Button
            variant="outline"
            size="sm"
            onClick={loadChannels}
            disabled={loading}
            className="gap-2 text-xs"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Atualizar
          </Button>

          <Button
            size="sm"
            onClick={() => setShowWooHubModal(true)}
            className="gap-2 text-xs bg-emerald-600 hover:bg-emerald-700 text-white shadow-md shadow-emerald-600/20"
          >
            <Plus className="h-4 w-4" />
            Conectar Instância WooHub API
          </Button>
        </div>
      </div>

      {/* Top Overview KPI Metrics Bar */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="p-4 rounded-2xl bg-card border border-border/80 shadow-xs flex items-center justify-between">
          <div className="space-y-0.5">
            <span className="text-[11px] font-medium text-muted-foreground">
              Instâncias Conectadas
            </span>
            <div className="text-xl font-bold text-foreground">
              {connectedLines.length} {connectedLines.length === 1 ? 'linha' : 'linhas'}
            </div>
          </div>
          <div className="size-10 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center justify-center">
            <Smartphone className="size-5" />
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-card border border-border/80 shadow-xs flex items-center justify-between">
          <div className="space-y-0.5">
            <span className="text-[11px] font-medium text-muted-foreground">
              Mensagens Importadas
            </span>
            <div className="text-xl font-bold text-foreground">
              {stats.totalMessages.toLocaleString('pt-BR')} msgs
            </div>
          </div>
          <div className="size-10 rounded-xl bg-blue-500/10 text-blue-400 border border-blue-500/20 flex items-center justify-center">
            <MessageSquare className="size-5" />
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-card border border-border/80 shadow-xs flex items-center justify-between">
          <div className="space-y-0.5">
            <span className="text-[11px] font-medium text-muted-foreground">
              Conversas Ativas (Inbox)
            </span>
            <div className="text-xl font-bold text-foreground">
              {stats.conversationsCount.toLocaleString('pt-BR')} chats
            </div>
          </div>
          <div className="size-10 rounded-xl bg-purple-500/10 text-purple-400 border border-purple-500/20 flex items-center justify-center">
            <Inbox className="size-5" />
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-card border border-border/80 shadow-xs flex items-center justify-between">
          <div className="space-y-0.5">
            <span className="text-[11px] font-medium text-muted-foreground">
              Motor WooHub API
            </span>
            <div className="flex items-center gap-1.5 text-sm font-bold text-emerald-400">
              <span className="size-2 rounded-full bg-emerald-400 animate-pulse"></span>
              <span>Online & Pronto</span>
            </div>
          </div>
          <div className="size-10 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center justify-center">
            <Zap className="size-5" />
          </div>
        </div>
      </div>

      {/* Default Channel Active Selector Banner */}
      <Card className="border-emerald-500/30 bg-gradient-to-r from-emerald-500/10 via-card to-card">
        <CardContent className="p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-emerald-500" />
              <h3 className="font-semibold text-foreground text-sm sm:text-base">
                Provedor de Mensagens Ativo da Conta
              </h3>
            </div>
            <p className="text-xs text-muted-foreground">
              Define qual tecnologia será usada prioritariamente para despachar mensagens manuais,
              disparos em massa e fluxos de automação. A{' '}
              <strong className="text-emerald-400">WooHub API</strong> é o canal principal para
              conexões flexíveis via QR Code / DDD sem taxas por mensagem.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Primary: WooHub API */}
            <Button
              type="button"
              size="sm"
              variant={activeProvider === 'wa-akg' ? 'default' : 'outline'}
              onClick={() => handleSetDefaultProvider('wa-akg')}
              disabled={savingProvider || !canEditSettings}
              className={`gap-2 text-xs ${
                activeProvider === 'wa-akg'
                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm'
                  : 'border-emerald-500/40 text-emerald-400 hover:bg-emerald-500/10'
              }`}
            >
              {activeProvider === 'wa-akg' ? (
                <Check className="h-3.5 w-3.5" />
              ) : (
                <Star className="h-3.5 w-3.5 text-emerald-400" />
              )}
              WooHub API (Principal / Padrão)
            </Button>

            {/* Secondary: Meta Official */}
            <Button
              type="button"
              size="sm"
              variant={activeProvider === 'meta' ? 'default' : 'outline'}
              onClick={() => handleSetDefaultProvider('meta')}
              disabled={savingProvider || !canEditSettings}
              className={`gap-2 text-xs ${
                activeProvider === 'meta'
                  ? 'bg-blue-600 hover:bg-blue-700 text-white shadow-sm'
                  : 'border-blue-500/30 text-blue-400 hover:bg-blue-500/10'
              }`}
            >
              {activeProvider === 'meta' && <Check className="h-3.5 w-3.5" />}
              Meta Oficial (Secundária)
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* SECTION 1: WOOHUB API (INSTÂNCIAS CONECTADAS EM CARDS PROFISSIONAIS) */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-foreground flex items-center gap-2">
              <MessageSquare className="h-5 w-5 text-emerald-500" />
              Instâncias Conectadas — WooHub API
              <Badge
                variant="outline"
                className="border-emerald-500/30 bg-emerald-500/10 text-emerald-400 text-[10px] font-bold uppercase tracking-wider"
              >
                {connectedLines.length} {connectedLines.length === 1 ? 'Instância' : 'Instâncias'}
              </Badge>
            </h2>
            <p className="text-xs text-muted-foreground">
              Linhas ativas de WhatsApp para atendimento simultâneo no Inbox, envio livre de
              mensagens e visualização do histórico importado.
            </p>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto">
            {connectedLines.length > 1 && (
              <div className="relative w-48 sm:w-56">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3 text-muted-foreground" />
                <Input
                  placeholder="Filtrar instâncias..."
                  value={instanceSearch}
                  onChange={(e) => setInstanceSearch(e.target.value)}
                  className="h-8 text-xs pl-7 bg-card"
                />
              </div>
            )}

            <Button
              size="sm"
              onClick={() => setShowWooHubModal(true)}
              className="text-xs bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5 shadow-sm"
            >
              <Plus className="h-3.5 w-3.5" />
              Conectar Nova Instância
            </Button>
          </div>
        </div>

        {connectedLines.length === 0 && !wooHubStatus.phone ? (
          <Card className="border-dashed border-2 border-emerald-500/30 bg-muted/20">
            <CardContent className="p-10 flex flex-col items-center justify-center text-center space-y-4">
              <div className="h-14 w-14 rounded-2xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center border border-emerald-500/20">
                <Smartphone className="h-7 w-7" />
              </div>
              <div className="space-y-1.5 max-w-md">
                <h4 className="text-base font-semibold text-foreground">
                  Nenhuma instância WooHub conectada
                </h4>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Conecte sua primeira instância WhatsApp via WooHub API para sincronizar o histórico
                  de mensagens, atender clientes em equipe no Inbox e ativar fluxos de automação no
                  CRM.
                </p>
              </div>
              <Button
                onClick={() => setShowWooHubModal(true)}
                className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs gap-2 mt-2 shadow-md shadow-emerald-600/20 px-5 py-2.5 h-auto font-medium"
              >
                <QrCode className="h-4 w-4" />
                Conectar Primeira Instância via QR Code / DDD
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredLines.map((line) => (
              <InstanceCard
                key={line.id || line.phone_number_id}
                channel={line}
                isDefaultProvider={activeProvider === 'wa-akg'}
                onViewMessages={handleViewMessages}
                onSyncMessages={handleSyncChannel}
                onDisconnect={handleDisconnectLine}
                onRename={handleRenameChannel}
                onSetDefault={handleSetDefaultProvider}
              />
            ))}
          </div>
        )}
      </div>

      {/* SECTION 2: META WHATSAPP CLOUD API (API OFICIAL - SECUNDÁRIA) */}
      <Card className="border-border bg-card shadow-sm opacity-95">
        <CardHeader className="pb-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="size-10 rounded-xl bg-blue-500/10 text-blue-400 border border-blue-500/20 flex items-center justify-center">
                <Globe className="size-5" />
              </div>
              <div>
                <CardTitle className="text-base font-bold flex items-center gap-2">
                  <span>Meta WhatsApp Cloud API (API Oficial)</span>
                  <Badge
                    variant="outline"
                    className="text-[10px] border-blue-500/30 text-blue-400 bg-blue-500/10 font-mono"
                  >
                    Secundária / Contingência
                  </Badge>
                </CardTitle>
                <CardDescription className="text-xs">
                  Canal secundário opcional da Meta com suporte a templates aprovados, alta
                  entregabilidade institucional e verificação corporativa.
                </CardDescription>
              </div>
            </div>

            <div>
              {metaStatus.configured ? (
                <span className="flex items-center gap-1.5 text-xs font-medium text-emerald-400 bg-emerald-950/40 border border-emerald-500/30 px-3 py-1 rounded-full">
                  <span className="relative flex size-2">
                    <span className="animate-ping absolute inline-flex size-full rounded-full bg-emerald-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full size-2 bg-emerald-500"></span>
                  </span>
                  <span>Configurada & Pronta</span>
                </span>
              ) : (
                <span className="flex items-center gap-1.5 text-xs font-medium text-amber-400 bg-amber-950/40 border border-amber-500/30 px-3 py-1 rounded-full">
                  <AlertCircle className="size-3.5" />
                  <span>Configuração Opcional</span>
                </span>
              )}
            </div>
          </div>
        </CardHeader>

        <CardContent className="pt-0 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <div className="rounded-xl border border-border/60 bg-muted/30 p-3">
              <p className="text-[11px] text-muted-foreground font-medium">Status da Conta Meta</p>
              <p className="font-semibold text-foreground mt-0.5">
                {metaStatus.configured ? 'Credenciais Válidas' : 'Não Vinculada'}
              </p>
            </div>
            <div className="rounded-xl border border-border/60 bg-muted/30 p-3">
              <p className="text-[11px] text-muted-foreground font-medium">Phone Number ID</p>
              <p className="font-mono text-foreground mt-0.5 truncate">
                {metaStatus.phone || '—'}
              </p>
            </div>
            <div className="rounded-xl border border-border/60 bg-muted/30 p-3">
              <p className="text-[11px] text-muted-foreground font-medium">WABA ID</p>
              <p className="font-mono text-foreground mt-0.5 truncate">
                {metaStatus.wabaId || '—'}
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-border/40">
            <p className="text-xs text-muted-foreground">
              A API Oficial da Meta permite gerenciar templates HSM de utilidade, autenticação e
              marketing.
            </p>
            <div className="flex items-center gap-2 shrink-0">
              <Link href="/settings?tab=whatsapp">
                <Button size="sm" variant="outline" className="text-xs gap-1.5">
                  <Settings className="size-3.5" />
                  Configurar Credenciais Meta
                </Button>
              </Link>
              <a
                href="https://developers.facebook.com/docs/whatsapp/cloud-api"
                target="_blank"
                rel="noopener noreferrer"
              >
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-xs gap-1.5 text-muted-foreground"
                >
                  <ExternalLink className="size-3.5" />
                  Docs Meta
                </Button>
              </a>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* WooHub Connect Modal (Mensageria) */}
      <WaAkgConnectModal
        open={showWooHubModal}
        onOpenChange={setShowWooHubModal}
        onConnected={() => loadChannels()}
      />

      {/* Instance Imported Messages Viewer Modal */}
      <InstanceMessagesModal
        open={showMessagesModal}
        onOpenChange={setShowMessagesModal}
        channel={selectedChannelForMessages}
        onSyncSuccess={() => loadChannels()}
      />
    </div>
  );
}
