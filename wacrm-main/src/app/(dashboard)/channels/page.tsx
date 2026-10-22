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
import { WooCallsConnectModal } from '@/components/settings/woocalls-connect-modal';
import { createClient } from '@/lib/supabase/client';
import { useAuth } from '@/hooks/use-auth';
import Link from 'next/link';

interface ConnectedChannel {
  id: string;
  name: string;
  phone_number_id: string;
  provider: string;
  connection_state: string;
  is_voice_allocated?: boolean;
  created_at?: string;
  updated_at?: string;
}

interface WooHubStatus {
  status: 'connected' | 'disconnected' | 'scan_qr' | 'loading';
  phone?: string | null;
  sessionId?: string;
}

interface WooCallsStatus {
  engineOnline: boolean;
  status: string;
  phone?: string | null;
}

export default function ChannelsPage() {
  const { accountId, canEditSettings } = useAuth();
  const [loading, setLoading] = useState(true);
  const [savingProvider, setSavingProvider] = useState(false);
  const [showWooHubModal, setShowWooHubModal] = useState(false);
  const [showWooCallsModal, setShowWooCallsModal] = useState(false);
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

  // WooCalls VoIP Status
  const [wooCallsStatus, setWooCallsStatus] = useState<WooCallsStatus>({
    engineOnline: false,
    status: 'disconnected',
    phone: null,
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

      // 3. Fetch WooCalls allocated voice line and engine status
      try {
        const wcRes = await fetch('/api/woocalls/session', { cache: 'no-store' });
        if (wcRes.ok) {
          const wcData = await wcRes.json();
          setWooCallsStatus({
            engineOnline: wcData.engineOnline ?? false,
            status: wcData.status || 'disconnected',
            phone: wcData.phone || wcData.allocatedChannel?.phone_number_id || null,
          });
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

  const handleAllocateLineForWooCalls = async (channelId: string, phone: string) => {
    try {
      setLoading(true);
      const res = await fetch('/api/woocalls/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'allocate_line',
          channelId,
        }),
      });

      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error('Falha ao locar linha no WooCalls', { description: payload.error });
        return;
      }

      toast.success(`Linha ${phone} locada como número oficial do WooCalls!`);
      loadChannels();
    } catch {
      toast.error('Erro de conexão ao locar linha');
    } finally {
      setLoading(false);
    }
  };

  const handleDisconnectWooCalls = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/woocalls/session', { method: 'DELETE' });
      if (res.ok) {
        toast.success('Linha de voz do WooCalls desvinculada');
        setWooCallsStatus({ engineOnline: true, status: 'disconnected', phone: null });
        loadChannels();
      }
    } catch {
      toast.error('Erro ao desvincular linha do WooCalls');
    } finally {
      setLoading(false);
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
              WooCalls & WooHub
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
            onClick={() => setShowWooCallsModal(true)}
            className="gap-2 text-xs bg-emerald-600 hover:bg-emerald-700 text-white shadow-md shadow-emerald-600/20"
          >
            <PhoneCall className="h-4 w-4" />
            Locar Telefone no WooCalls
          </Button>

          <Button
            size="sm"
            variant="outline"
            onClick={() => setShowWooHubModal(true)}
            className="gap-2 text-xs border-emerald-500/40 text-emerald-400 hover:bg-emerald-500/10"
          >
            <Plus className="h-4 w-4" />
            Conectar Linha Mensageria
          </Button>
        </div>
      </div>

      {/* DEDICATED SECTION: WOOCALLS MOTOR DE LIGAÇÕES E VOZ */}
      <Card className="border-emerald-500/40 bg-gradient-to-r from-emerald-950/20 via-card to-card shadow-sm">
        <CardHeader className="pb-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="size-9 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center justify-center">
                <PhoneCall className="size-5" />
              </div>
              <div>
                <CardTitle className="text-base font-bold flex items-center gap-2">
                  <span>WooCalls — Motor de Telefonia & Voz WhatsApp</span>
                  <Badge variant="outline" className="text-[10px] border-emerald-500/30 text-emerald-400 bg-emerald-500/10 font-mono">
                    VoIP WebRTC :8080
                  </Badge>
                </CardTitle>
                <CardDescription className="text-xs">
                  Serviço independente para chamadas 1:1 nativas de WhatsApp direto pelo fone de ouvido no CRM.
                </CardDescription>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="flex items-center gap-1.5 text-xs font-medium text-emerald-400 bg-emerald-950/40 border border-emerald-500/30 px-2.5 py-1 rounded-full">
                <span className="relative flex size-2">
                  <span className="animate-ping absolute inline-flex size-full rounded-full bg-emerald-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full size-2 bg-emerald-500"></span>
                </span>
                <span>Daemon WooCalls Ativo</span>
              </span>
            </div>
          </div>
        </CardHeader>
        <CardContent className="pt-0">
          {wooCallsStatus.phone ? (
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4">
              <div className="flex items-center gap-3">
                <div className="flex size-11 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                  <Radio className="size-5 animate-pulse" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                      Telefone Locado para Ligações:
                    </span>
                    <span className="font-mono text-base font-bold text-emerald-400">
                      {wooCallsStatus.phone}
                    </span>
                    <Badge className="bg-emerald-500/10 text-emerald-400 border-emerald-500/20 text-[10px]">
                      Caller ID Principal
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Este chip é acionado automaticamente quando sua equipe clica em "Ligar" no Inbox ou usa a Discadora.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <Link href={`/calls?line=${encodeURIComponent(wooCallsStatus.phone)}`}>
                  <Button size="sm" className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs gap-1.5 shadow-sm">
                    <PhoneOutgoing className="size-3.5" />
                    Abrir Discadora
                  </Button>
                </Link>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setShowWooCallsModal(true)}
                  className="text-xs border-emerald-500/40 text-emerald-400 hover:bg-emerald-500/10"
                >
                  Alterar Linha
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={handleDisconnectWooCalls}
                  className="text-xs text-muted-foreground hover:text-destructive"
                >
                  Desvincular
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-dashed border-border/80 bg-muted/20 p-4">
              <div className="flex items-center gap-3">
                <div className="flex size-10 items-center justify-center rounded-xl bg-muted text-muted-foreground">
                  <PhoneCall className="size-5" />
                </div>
                <div>
                  <h4 className="text-sm font-semibold text-foreground">
                    Nenhum telefone locado para chamadas no WooCalls
                  </h4>
                  <p className="text-xs text-muted-foreground max-w-xl">
                    Selecione uma linha existente ou conecte um chip WhatsApp para efetuar ligações pelo navegador com áudio WebRTC.
                  </p>
                </div>
              </div>

              <Button
                size="sm"
                onClick={() => setShowWooCallsModal(true)}
                className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs gap-1.5 shrink-0 shadow-sm"
              >
                <Plus className="size-3.5" />
                Locar Telefone no WooCalls
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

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
              <Smartphone className="h-5 w-5 text-emerald-500" />
              Linhas WhatsApp Cadastradas
            </h2>
            <p className="text-xs text-muted-foreground">
              Números autenticados no sistema para mensagens e elegíveis para telefonia via WooCalls.
            </p>
          </div>

          <Button
            size="sm"
            variant="outline"
            onClick={() => setShowWooHubModal(true)}
            className="text-xs border-emerald-500/40 text-emerald-400 hover:bg-emerald-500/10 gap-1.5 self-start sm:self-auto"
          >
            <Plus className="h-3.5 w-3.5" />
            Adicionar Linha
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
                  Nenhuma linha WhatsApp conectada
                </h4>
                <p className="text-xs text-muted-foreground max-w-md">
                  Para utilizar a discadora de voz WooCalls e fazer ligações de WhatsApp pelo navegador, conecte seu aparelho via QR Code ou número com DDD.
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
            {connectedLines.map((line) => {
              const isVoiceAllocated =
                line.is_voice_allocated || line.phone_number_id === wooCallsStatus.phone;
              return (
                <Card
                  key={line.id}
                  className={`transition-all shadow-sm ${
                    isVoiceAllocated
                      ? 'border-emerald-500 bg-emerald-500/5 ring-1 ring-emerald-500/30'
                      : 'border-border bg-card hover:border-emerald-500/40'
                  }`}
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
                      {isVoiceAllocated ? (
                        <Badge className="bg-emerald-500 text-white text-[10px] gap-1 shrink-0">
                          <PhoneCall className="size-2.5" />
                          Voz WooCalls
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="border-emerald-500/30 bg-emerald-500/10 text-emerald-400 text-[10px] gap-1 shrink-0">
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                          Pronto
                        </Badge>
                      )}
                    </div>
                  </CardHeader>
                  <CardContent className="p-4 pt-2 space-y-3 text-xs">
                    <div className="flex items-center justify-between text-muted-foreground text-[11px] pt-1 border-t border-border/40">
                      <span>Provedor:</span>
                      <span className="font-semibold text-foreground uppercase">{line.provider}</span>
                    </div>
                    <div className="flex items-center justify-between text-muted-foreground text-[11px]">
                      <span>Telefonia WooCalls:</span>
                      <span className={`font-semibold ${isVoiceAllocated ? 'text-emerald-400' : 'text-muted-foreground'}`}>
                        {isVoiceAllocated ? 'Locada (Caller ID Principal)' : 'Disponível'}
                      </span>
                    </div>

                    <div className="flex flex-col gap-2 pt-2">
                      <div className="flex items-center gap-2">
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

                      {!isVoiceAllocated && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleAllocateLineForWooCalls(line.id, line.phone_number_id)}
                          className="w-full text-xs border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/10 gap-1.5 h-7"
                        >
                          <PhoneCall className="size-3" />
                          Locar no WooCalls (Tornar Linha de Voz)
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {/* WooHub Connect Modal (Mensageria) */}
      <WaAkgConnectModal
        open={showWooHubModal}
        onOpenChange={setShowWooHubModal}
        onConnected={() => loadChannels()}
      />

      {/* WooCalls Connect Modal (Voz & Telefonia) */}
      <WooCallsConnectModal
        open={showWooCallsModal}
        onOpenChange={setShowWooCallsModal}
        existingChannels={connectedLines}
        onAllocated={() => loadChannels()}
      />
    </div>
  );
}
