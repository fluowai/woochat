'use client';

import { useEffect, useState, useCallback } from 'react';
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
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { WaAkgConnectModal } from '@/components/settings/wa-akg-connect-modal';
import { createClient } from '@/lib/supabase/client';
import { useAuth } from '@/hooks/use-auth';
import Link from 'next/link';

interface ConnectedChannel {
  id: string;
  name: string;
  phone_number_id: string;
  provider: string;
  connection_state: string;
  created_at?: string;
  updated_at?: string;
}

interface WooHubStatus {
  status: 'connected' | 'disconnected' | 'scan_qr' | 'loading';
  phone?: string | null;
  sessionId?: string;
}

export default function ChannelsPage() {
  const { accountId, canEditSettings } = useAuth();
  const [loading, setLoading] = useState(true);
  const [savingProvider, setSavingProvider] = useState(false);
  const [showWooHubModal, setShowWooHubModal] = useState(false);
  const [activeProvider, setActiveProvider] = useState<'meta' | 'wa-akg'>('meta');
  const [connectedLines, setConnectedLines] = useState<ConnectedChannel[]>([]);

  // Meta Status
  const [metaStatus, setMetaStatus] = useState<{
    configured: boolean;
    phone?: string;
    wabaId?: string;
  }>({ configured: false });

  // Evolution API (WooHub / WA-AKG) Status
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
        // 1. Fetch WhatsApp Config (Meta Official)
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
          setActiveProvider(config.provider === 'wa-akg' ? 'wa-akg' : 'meta');
        }
      }

      // 2. Fetch Evolution API live instances and connected channels for messaging
      try {
        const res = await fetch('/api/whatsapp/instances');
        if (res.ok) {
          const data = await res.json();
          setWooHubStatus({
            status: data.status === 'connected' ? 'connected' : data.status === 'scan_qr' ? 'scan_qr' : 'disconnected',
            phone: data.phone || null,
            sessionId: data.sessionId,
          });

          if (Array.isArray(data.channels)) {
            // Keep messaging channels (Evolution API / WA-AKG / WooHub)
            setConnectedLines(data.channels);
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

  const handleSetDefaultProvider = async (provider: 'meta' | 'wa-akg') => {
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
            ? 'Evolution API definida como canal padrão de envio'
            : 'Meta Cloud API definida como canal padrão de envio'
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
          ? 'Evolution API definida como canal padrão de envio'
          : 'Meta Cloud API definida como canal padrão de envio'
      );
    } catch {
      toast.error('Erro ao atualizar o provedor padrão');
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
        loadChannels();
      } else {
        throw new Error('Falha ao desconectar');
      }
    } catch {
      toast.error('Erro ao desconectar instância de mensageria');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-8 max-w-6xl mx-auto pb-16">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-border/60 pb-5">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
              Canais de Mensageria & Chat
            </h1>
            <Badge variant="outline" className="border-emerald-500/30 bg-emerald-500/10 text-emerald-400 font-mono text-xs">
              Meta Oficial & Evolution API
            </Badge>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Gerencie as conexões de API para envio de mensagens, atendimento no Inbox e automações no CRM.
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
            Conectar Instância Evolution API
          </Button>
        </div>
      </div>

      {/* Default Channel Active Selector Banner */}
      <Card className="border-primary/30 bg-gradient-to-r from-primary/5 via-card to-card">
        <CardContent className="p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-primary" />
              <h3 className="font-semibold text-foreground text-sm sm:text-base">
                Provedor de Mensagens Ativo da Conta
              </h3>
            </div>
            <p className="text-xs text-muted-foreground">
              Define qual tecnologia será usada prioritariamente para despachar mensagens manuais, disparos em massa e fluxos de automação.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Button
              type="button"
              size="sm"
              variant={activeProvider === 'meta' ? 'default' : 'outline'}
              onClick={() => handleSetDefaultProvider('meta')}
              disabled={savingProvider || !canEditSettings}
              className="gap-2 text-xs"
            >
              {activeProvider === 'meta' && <Check className="h-3.5 w-3.5" />}
              Meta Oficial (Cloud API)
            </Button>
            <Button
              type="button"
              size="sm"
              variant={activeProvider === 'wa-akg' ? 'default' : 'outline'}
              onClick={() => handleSetDefaultProvider('wa-akg')}
              disabled={savingProvider || !canEditSettings}
              className={`gap-2 text-xs ${
                activeProvider === 'wa-akg'
                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                  : 'border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/10'
              }`}
            >
              {activeProvider === 'wa-akg' && <Check className="h-3.5 w-3.5" />}
              Evolution API (Conexão API)
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* SECTION 1: META WHATSAPP CLOUD API (API OFICIAL) */}
      <Card className="border-border bg-card shadow-sm">
        <CardHeader className="pb-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="size-10 rounded-xl bg-blue-500/10 text-blue-400 border border-blue-500/20 flex items-center justify-center">
                <Globe className="size-5" />
              </div>
              <div>
                <CardTitle className="text-base font-bold flex items-center gap-2">
                  <span>Meta WhatsApp Cloud API (API Oficial)</span>
                  <Badge variant="outline" className="text-[10px] border-blue-500/30 text-blue-400 bg-blue-500/10 font-mono">
                    WhatsApp Business Platform
                  </Badge>
                </CardTitle>
                <CardDescription className="text-xs">
                  Integração oficial da Meta com suporte a templates aprovados, alta entregabilidade e verificação corporativa.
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
                  <span>Configuração Pendente</span>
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
              A API Oficial da Meta permite gerenciar templates HSM de utilidade, autenticação e marketing.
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
                <Button size="sm" variant="ghost" className="text-xs gap-1.5 text-muted-foreground">
                  <ExternalLink className="size-3.5" />
                  Docs Meta
                </Button>
              </a>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* SECTION 2: EVOLUTION API / EA (CONEXÃO DIRETA PARA MENSAGERIA & CHAT) */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-foreground flex items-center gap-2">
              <MessageSquare className="h-5 w-5 text-emerald-500" />
              Evolution API (EA) — Instâncias de Mensageria & Chat
            </h2>
            <p className="text-xs text-muted-foreground">
              Instâncias conectadas via Evolution API para envio e recebimento de mensagens e chat no CRM.
            </p>
          </div>

          <Button
            size="sm"
            onClick={() => setShowWooHubModal(true)}
            className="text-xs bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5 self-start sm:self-auto shadow-sm"
          >
            <Plus className="h-3.5 w-3.5" />
            Conectar Nova Instância API
          </Button>
        </div>

        {connectedLines.length === 0 && !wooHubStatus.phone ? (
          <Card className="border-dashed border-2 border-border/80 bg-muted/20">
            <CardContent className="p-8 flex flex-col items-center justify-center text-center space-y-3">
              <div className="h-12 w-12 rounded-full bg-emerald-500/10 text-emerald-500 flex items-center justify-center">
                <Smartphone className="h-6 w-6" />
              </div>
              <div className="space-y-1">
                <h4 className="text-sm font-semibold text-foreground">
                  Nenhuma instância Evolution API conectada
                </h4>
                <p className="text-xs text-muted-foreground max-w-md">
                  Conecte uma instância via Evolution API para atendimento simultâneo no Inbox, envio de mensagens e automações comerciais.
                </p>
              </div>
              <Button
                onClick={() => setShowWooHubModal(true)}
                className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs gap-2 mt-2"
              >
                <QrCode className="h-4 w-4" />
                Conectar Primeira Instância via QR Code / DDD
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {connectedLines.map((line) => (
              <Card
                key={line.id}
                className="border-border bg-card hover:border-emerald-500/40 transition-all shadow-sm"
              >
                <CardHeader className="p-4 pb-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="h-9 w-9 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center justify-center shrink-0">
                        <Smartphone className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <CardTitle className="text-sm font-bold truncate">
                          {line.name}
                        </CardTitle>
                        <CardDescription className="text-xs font-mono text-emerald-400">
                          {line.phone_number_id}
                        </CardDescription>
                      </div>
                    </div>
                    <Badge variant="outline" className="border-emerald-500/30 bg-emerald-500/10 text-emerald-400 text-[10px] gap-1 shrink-0">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                      Pronto
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent className="p-4 pt-2 space-y-3 text-xs">
                  <div className="flex items-center justify-between text-muted-foreground text-[11px] pt-1 border-t border-border/40">
                    <span>Tecnologia API:</span>
                    <span className="font-semibold text-foreground uppercase">{line.provider || 'EVOLUTION API'}</span>
                  </div>
                  <div className="flex items-center justify-between text-muted-foreground text-[11px]">
                    <span>Canal de Uso:</span>
                    <span className="font-semibold text-emerald-400">
                      Mensageria, Inbox & Automações
                    </span>
                  </div>

                  <div className="pt-2 flex justify-end">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleDisconnectLine(line.phone_number_id)}
                      className="h-8 text-xs text-muted-foreground hover:text-destructive hover:bg-destructive/10 gap-1.5"
                      title="Desconectar esta instância"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Desconectar
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>

      {/* Evolution API / WooHub Connect Modal (Mensageria) */}
      <WaAkgConnectModal
        open={showWooHubModal}
        onOpenChange={setShowWooHubModal}
        onConnected={() => loadChannels()}
      />
    </div>
  );
}
