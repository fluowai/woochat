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
  Radio,
  ExternalLink,
  Loader2,
  Check,
  Power,
  Layers,
  Sparkles,
  PhoneCall,
  Plus,
  Trash2,
  PhoneOutgoing,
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

  // WooHub Status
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
          setActiveProvider(config.provider === 'wa-akg' ? 'wa-akg' : 'meta');
        }
      }

      // 2. Fetch WooHub live instance status and all connected lines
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
            ? 'WooHub API definido como canal padrão de envio'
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
          ? 'WooHub API definido como canal padrão de envio'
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
        toast.success(`Linha ${phone} desconectada com sucesso`);
        loadChannels();
      } else {
        throw new Error('Falha ao desconectar');
      }
    } catch {
      toast.error('Erro ao desconectar linha telefônica');
    } finally {
      setLoading(false);
    }
  };

  const handleDisconnectAll = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/whatsapp/instances', { method: 'DELETE' });
      if (res.ok) {
        toast.success('Todas as sessões WooHub foram desconectadas');
        setWooHubStatus({ status: 'disconnected' });
        loadChannels();
      }
    } catch {
      toast.error('Erro ao desconectar sessão');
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
              Canais & Telefonia WhatsApp
            </h1>
            <Badge variant="outline" className="border-emerald-500/30 bg-emerald-500/10 text-emerald-400 font-mono text-xs">
              Wootech Voice & Chat
            </Badge>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Conecte linhas de WhatsApp para realizar chamadas de voz pelo navegador e disparar mensagens automáticas.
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
            Conectar Linha WhatsApp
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
                Provedor de Envio Ativo da Conta
              </h3>
            </div>
            <p className="text-xs text-muted-foreground">
              Define qual tecnologia será usada prioritariamente para despachar mensagens manuais e automações no CRM.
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
              Meta Oficial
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
              WooHub API (Conexão Direta)
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* SECTION: Connected WhatsApp Lines for Calls & Dialpad */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-foreground flex items-center gap-2">
              <PhoneCall className="h-5 w-5 text-emerald-500" />
              Linhas WhatsApp Conectadas para Chamadas & Discadora
            </h2>
            <p className="text-xs text-muted-foreground">
              Estes números estão autenticados via WooHub API e disponíveis na Discadora VoIP e no Softphone Wootech.
            </p>
          </div>

          <Button
            size="sm"
            variant="outline"
            onClick={() => setShowWooHubModal(true)}
            className="text-xs border-emerald-500/40 text-emerald-400 hover:bg-emerald-500/10 gap-1.5 self-start sm:self-auto"
          >
            <Plus className="h-3.5 w-3.5" />
            Adicionar Nova Linha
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
                  Nenhuma linha WhatsApp conectada para chamadas
                </h4>
                <p className="text-xs text-muted-foreground max-w-md">
                  Para utilizar a discadora de voz e fazer ligações de WhatsApp pelo navegador, conecte seu aparelho via QR Code ou número com DDD.
                </p>
              </div>
              <Button
                onClick={() => setShowWooHubModal(true)}
                className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs gap-2 mt-2"
              >
                <QrCode className="h-4 w-4" />
                Conectar Primeira Linha WhatsApp
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {/* If connected lines list from DB */}
            {connectedLines.map((line) => (
              <Card
                key={line.id}
                className="border-emerald-500/30 bg-card hover:border-emerald-500/50 transition-all shadow-sm"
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
                    <span>Motor:</span>
                    <span className="font-semibold text-foreground">WooHub Gateway</span>
                  </div>
                  <div className="flex items-center justify-between text-muted-foreground text-[11px]">
                    <span>Discadora VoIP:</span>
                    <span className="font-semibold text-emerald-400">Habilitada (1:1 Voz)</span>
                  </div>

                  <div className="flex items-center gap-2 pt-2">
                    <Link
                      href={`/calls?line=${encodeURIComponent(line.phone_number_id)}`}
                      className="flex-1"
                    >
                      <Button
                        size="sm"
                        className="w-full text-xs bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5 h-8 shadow-sm"
                      >
                        <PhoneOutgoing className="h-3.5 w-3.5" />
                        Usar na Discadora
                      </Button>
                    </Link>

                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleDisconnectLine(line.phone_number_id)}
                      className="h-8 text-xs text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                      title="Desconectar esta linha"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}

            {/* If fallback line exists in status but not in list */}
            {wooHubStatus.phone &&
              !connectedLines.some((l) => l.phone_number_id === wooHubStatus.phone) && (
                <Card className="border-emerald-500/30 bg-card hover:border-emerald-500/50 transition-all shadow-sm">
                  <CardHeader className="p-4 pb-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <div className="h-9 w-9 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center justify-center shrink-0">
                          <Smartphone className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <CardTitle className="text-sm font-bold truncate">
                            Linha Ativa WooHub
                          </CardTitle>
                          <CardDescription className="text-xs font-mono text-emerald-400">
                            {wooHubStatus.phone}
                          </CardDescription>
                        </div>
                      </div>
                      <Badge variant="outline" className="border-emerald-500/30 bg-emerald-500/10 text-emerald-400 text-[10px] gap-1 shrink-0">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                        Online
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="p-4 pt-2 space-y-3 text-xs">
                    <div className="flex items-center justify-between text-muted-foreground text-[11px] pt-1 border-t border-border/40">
                      <span>Gateway:</span>
                      <span className="font-semibold text-foreground">WooHub API</span>
                    </div>

                    <div className="flex items-center gap-2 pt-2">
                      <Link
                        href={`/calls?line=${encodeURIComponent(wooHubStatus.phone)}`}
                        className="flex-1"
                      >
                        <Button
                          size="sm"
                          className="w-full text-xs bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5 h-8"
                        >
                          <PhoneOutgoing className="h-3.5 w-3.5" />
                          Usar na Discadora
                        </Button>
                      </Link>

                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={handleDisconnectAll}
                        className="h-8 text-xs text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                        title="Desconectar linha"
                      >
                        <Power className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              )}
          </div>
        )}
      </div>

      {/* Grid of Connectors */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
        {/* Channel 1: Meta Cloud API (Oficial) */}
        <Card className={`relative overflow-hidden transition-all border-border bg-card ${
          activeProvider === 'meta' ? 'ring-2 ring-primary/40' : ''
        }`}>
          {activeProvider === 'meta' && (
            <div className="absolute top-0 right-0 bg-primary text-primary-foreground text-[10px] font-bold uppercase tracking-wider px-3 py-0.5 rounded-bl-lg">
              Canal Padrão
            </div>
          )}
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-xl bg-blue-500/10 flex items-center justify-center text-blue-400 border border-blue-500/20">
                  <Globe className="h-5 w-5" />
                </div>
                <div>
                  <CardTitle className="text-lg">WhatsApp Cloud API</CardTitle>
                  <CardDescription className="text-xs">API Oficial da Meta (Business Cloud)</CardDescription>
                </div>
              </div>
              {metaStatus.configured ? (
                <Badge variant="outline" className="border-emerald-500/30 bg-emerald-500/10 text-emerald-400 gap-1 text-xs">
                  <CheckCircle2 className="h-3 w-3" /> Configurada
                </Badge>
              ) : (
                <Badge variant="outline" className="border-zinc-700 text-zinc-400 gap-1 text-xs">
                  <XCircle className="h-3 w-3" /> Não Configurada
                </Badge>
              )}
            </div>
          </CardHeader>

          <CardContent className="space-y-4 text-xs">
            <p className="text-muted-foreground leading-relaxed">
              Integração oficial certificada pela Meta. Ideal para operações formais com número de empresa verificado (WABA),
              botões interativos nativos e disparo de modelos homologados.
            </p>

            <div className="rounded-lg bg-muted/40 p-3 space-y-2 border border-border/50">
              <div className="flex items-center justify-between text-muted-foreground">
                <span>Janela de Atendimento:</span>
                <span className="font-medium text-foreground">24 horas (requer template após)</span>
              </div>
              <div className="flex items-center justify-between text-muted-foreground">
                <span>Custo por Conversa:</span>
                <span className="font-medium text-foreground">Tarifado pela Meta por modelo</span>
              </div>
              <div className="flex items-center justify-between text-muted-foreground">
                <span>Status da Conta:</span>
                <span className="font-medium text-foreground">
                  {metaStatus.configured ? 'Pronto para envio' : 'Pendente de credenciais'}
                </span>
              </div>
            </div>

            <div className="pt-2 flex items-center justify-between">
              <Link href="/settings?tab=whatsapp">
                <Button variant="outline" size="sm" className="gap-2 text-xs">
                  <ExternalLink className="h-3.5 w-3.5" />
                  Gerenciar Credenciais Meta
                </Button>
              </Link>
            </div>
          </CardContent>
        </Card>

        {/* Channel 2: WooHub API (Conexão Direta) */}
        <Card className={`relative overflow-hidden transition-all border-border bg-card ${
          activeProvider === 'wa-akg' ? 'ring-2 ring-emerald-500/50 shadow-lg shadow-emerald-500/5' : ''
        }`}>
          {activeProvider === 'wa-akg' && (
            <div className="absolute top-0 right-0 bg-emerald-600 text-white text-[10px] font-bold uppercase tracking-wider px-3 py-0.5 rounded-bl-lg">
              Canal Padrão
            </div>
          )}
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-xl bg-emerald-500/10 flex items-center justify-center text-emerald-400 border border-emerald-500/20">
                  <Smartphone className="h-5 w-5" />
                </div>
                <div>
                  <CardTitle className="text-lg flex items-center gap-2">
                    WooHub API
                    <Badge variant="outline" className="border-emerald-500/40 bg-emerald-500/10 text-emerald-400 text-[10px] font-mono">
                      Conexão Direta
                    </Badge>
                  </CardTitle>
                  <CardDescription className="text-xs">Gateway Multidispositivo & Chamadas VoIP</CardDescription>
                </div>
              </div>

              {wooHubStatus.status === 'connected' ? (
                <Badge variant="outline" className="border-emerald-500/40 bg-emerald-500/10 text-emerald-400 gap-1 text-xs">
                  <CheckCircle2 className="h-3 w-3" /> Online
                </Badge>
              ) : wooHubStatus.status === 'scan_qr' ? (
                <Badge variant="outline" className="border-amber-500/40 bg-amber-500/10 text-amber-400 gap-1 text-xs animate-pulse">
                  <QrCode className="h-3 w-3" /> Aguardando Leitura
                </Badge>
              ) : (
                <Badge variant="outline" className="border-zinc-700 text-zinc-400 gap-1 text-xs">
                  <Power className="h-3 w-3" /> Desconectado
                </Badge>
              )}
            </div>
          </CardHeader>

          <CardContent className="space-y-4 text-xs">
            <p className="text-muted-foreground leading-relaxed">
              Conexão rápida de alta flexibilidade via leitura de QR Code ou pareamento por número. Permite efetuar chamadas
              de voz VoIP no navegador, envio de notas de áudio humanizadas e sem taxas por template.
            </p>

            <div className="rounded-lg bg-muted/40 p-3 space-y-2 border border-border/50">
              <div className="flex items-center justify-between text-muted-foreground">
                <span>Linhas Ativas:</span>
                <span className="font-medium text-foreground font-mono">
                  {connectedLines.length > 0 ? `${connectedLines.length} linha(s) conectada(s)` : 'Nenhuma linha ativa'}
                </span>
              </div>
              <div className="flex items-center justify-between text-muted-foreground">
                <span>Chamadas de Voz:</span>
                <span className="font-medium text-emerald-400">Habilitadas (Wootech Voice)</span>
              </div>
              <div className="flex items-center justify-between text-muted-foreground">
                <span>Modelos de Mensagem:</span>
                <span className="font-medium text-emerald-400">Texto livre sem restrição de 24h</span>
              </div>
            </div>

            <div className="pt-2 flex items-center justify-between gap-2">
              <Button
                size="sm"
                onClick={() => setShowWooHubModal(true)}
                className="gap-2 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                <Plus className="h-3.5 w-3.5" />
                Conectar / Gerenciar Linhas
              </Button>

              {connectedLines.length > 0 && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleDisconnectAll}
                  className="text-xs text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                >
                  Desconectar Tudo
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Modal de Conexão WhatsApp / WooHub (100% White Label) */}
      <WaAkgConnectModal
        open={showWooHubModal}
        onOpenChange={setShowWooHubModal}
        onConnected={(connectedPhone) => {
          setWooHubStatus({
            status: 'connected',
            phone: connectedPhone,
          });
          loadChannels();
        }}
      />
    </div>
  );
}
