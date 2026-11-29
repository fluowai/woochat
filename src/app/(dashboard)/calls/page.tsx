'use client';

import { useState, useEffect, useCallback, Suspense } from 'react';
import { ModuleGate } from '@/components/layout/module-gate';
import {
  PhoneCall,
  PhoneIncoming,
  PhoneOutgoing,
  PhoneMissed,
  Clock,
  Delete,
  Smartphone,
  Plus,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  QrCode,
  Trash2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { WooCallsConnectModal } from '@/components/settings/woocalls-connect-modal';
import { useCan } from '@/hooks/use-can';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';

interface VoiceSession {
  id: string;
  name: string;
  phone: string | null;
  jid: string;
  paired: boolean;
  state: string;
  status: 'connected' | 'scan_qr' | 'pairing' | 'disconnected';
  qrCode: string | null;
}

interface CallRecord {
  id: string;
  name: string;
  phone: string;
  direction: 'inbound' | 'outbound';
  status: 'completed' | 'missed' | 'busy';
  duration: string;
  timestamp: string;
}

const MOCK_RECENT_CALLS: CallRecord[] = [
  {
    id: '1',
    name: 'Carlos Alberto (Lead Imóvel Jardins)',
    phone: '+55 11 98844-2211',
    direction: 'outbound',
    status: 'completed',
    duration: '04:12',
    timestamp: 'Hoje, 14:32',
  },
  {
    id: '2',
    name: 'Mariana Silveira',
    phone: '+55 11 97123-4567',
    direction: 'inbound',
    status: 'completed',
    duration: '02:45',
    timestamp: 'Hoje, 11:15',
  },
  {
    id: '3',
    name: 'Roberto Mendes',
    phone: '+55 21 99887-6655',
    direction: 'inbound',
    status: 'missed',
    duration: '00:00',
    timestamp: 'Ontem, 18:20',
  },
];

function CallsContent() {
  const [softphoneUrl, setSoftphoneUrl] = useState<string | null>(null);
  const canManageLines = useCan('edit-settings');
  const [phoneNumber, setPhoneNumber] = useState('');

  // Voice engine & multi-session state from WaCalls
  const [engineOnline, setEngineOnline] = useState(false);
  const [sessions, setSessions] = useState<VoiceSession[]>([]);
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Modal control
  const [showConnectModal, setShowConnectModal] = useState(false);
  const [targetSession, setTargetSession] = useState<{ id: string | null; name: string | null } | null>(null);

  const checkStatus = useCallback(async () => {
    try {
      setLoadingStatus(true);
      const res = await fetch('/api/woocalls/session', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        setEngineOnline(data.engineOnline ?? false);
        const list: VoiceSession[] = Array.isArray(data.sessions) ? data.sessions : [];
        setSessions(list);

        // Keep or pick active session
        setSelectedSessionId((current) => {
          if (current && list.some((s) => s.id === current)) {
            return current;
          }
          const connected = list.find((s) => s.paired);
          return connected ? connected.id : list[0]?.id || null;
        });
      } else {
        setEngineOnline(false);
      }
    } catch {
      setEngineOnline(false);
    } finally {
      setLoadingStatus(false);
    }
  }, []);

  useEffect(() => {
    checkStatus();
  }, [checkStatus]);

  const handleOpenNewSessionModal = () => {
    if (!canManageLines) {
      toast.error('Peça a um administrador para conectar uma linha de voz.');
      return;
    }
    setTargetSession(null);
    setShowConnectModal(true);
  };

  const handleOpenPairSessionModal = (session: VoiceSession) => {
    setTargetSession({ id: session.id, name: session.name });
    setShowConnectModal(true);
  };

  const handleDeleteSession = async (session: VoiceSession) => {
    if (!confirm(`Deseja realmente remover a linha "${session.name}"?`)) {
      return;
    }
    try {
      setDeletingId(session.id);
      const res = await fetch(`/api/woocalls/session?sessionId=${session.id}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        toast.success(`Linha "${session.name}" excluída.`);
        await checkStatus();
      } else {
        toast.error('Erro ao excluir linha de voz.');
      }
    } catch {
      toast.error('Falha de conexão com a API.');
    } finally {
      setDeletingId(null);
    }
  };

  const handleDigit = (digit: string) => {
    setPhoneNumber((prev) => prev + digit);
  };

  const handleBackspace = () => {
    setPhoneNumber((prev) => prev.slice(0, -1));
  };

  const activeLine = sessions.find((s) => s.id === selectedSessionId) || sessions.find((s) => s.paired) || null;

  const handleStartCall = () => {
    const target = phoneNumber.trim();
    if (!target) {
      toast.error('Digite um número para discar');
      return;
    }

    if (!activeLine || !activeLine.paired) {
      toast.error('Selecione ou conecte uma linha de WhatsApp com QR Code antes de discar.');
      handleOpenNewSessionModal();
      return;
    }

    const sessionParam = activeLine.id ? `&session=${encodeURIComponent(activeLine.id)}` : '';
    setSoftphoneUrl(`/wacalls/?phone=${encodeURIComponent(target)}${sessionParam}`);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-6">
      {/* Top Banner / Line Status Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Chamadas de Voz</h1>
          <p className="text-xs text-muted-foreground">
            VoIP nativo do WhatsApp com áudio WebRTC (Meta MLow) 100% isolado do motor de mensagens.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={checkStatus}
            disabled={loadingStatus}
            className="text-xs gap-1.5 h-9"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingStatus ? 'animate-spin' : ''}`} />
            Atualizar
          </Button>

          <Button
            size="sm"
            onClick={handleOpenNewSessionModal}
            disabled={!canManageLines}
            className="text-xs bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5 h-9 shadow-sm"
          >
            <Plus className="h-4 w-4" />
            Nova Linha de Voz
          </Button>
        </div>
      </div>

      {/* Engine Offline Warning */}
      {!engineOnline && !loadingStatus && (
        <Card className="border-amber-500/30 bg-amber-500/5">
          <CardContent className="p-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <AlertCircle className="h-5 w-5 text-amber-500 shrink-0" />
              <div>
                <p className="text-xs font-semibold text-amber-600 dark:text-amber-400">
                  Motor WaCalls Offline ou Inicializando
                </p>
                <p className="text-[11px] text-muted-foreground">
                  O container de voz <code>woocrm-wacalls</code> não respondeu na rede interna. Verifique o serviço na stack do Portainer.
                </p>
              </div>
            </div>
            <Button size="sm" variant="outline" onClick={checkStatus} className="text-xs shrink-0">
              Verificar Novamente
            </Button>
          </CardContent>
        </Card>
      )}

      {/* MULTI-LINES MANAGEMENT CARD */}
      <Card className="border-border bg-card/60 backdrop-blur-sm">
        <CardHeader className="pb-3 flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <PhoneCall className="h-4 w-4 text-emerald-500" />
              Linhas de WhatsApp Conectadas ({sessions.filter((s) => s.paired).length}/{sessions.length})
            </CardTitle>
            <CardDescription className="text-xs">
              Gerencie suas linhas de atendimento por voz. Cada linha opera de forma independente.
            </CardDescription>
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={handleOpenNewSessionModal}
            disabled={!canManageLines}
            className="text-xs gap-1 h-8"
          >
            <Plus className="h-3.5 w-3.5" />
            Adicionar Linha
          </Button>
        </CardHeader>

        <CardContent className="pt-0">
          {sessions.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border/80 p-6 text-center space-y-3">
              <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-muted text-muted-foreground">
                <Smartphone className="h-5 w-5" />
              </div>
              <div className="space-y-1">
                <p className="text-xs font-semibold text-foreground">Nenhuma linha de voz configurada</p>
                <p className="text-[11px] text-muted-foreground max-w-sm mx-auto">
                  Crie uma conexão com nome (ex: Comercial, Suporte) e escaneie o QR Code para começar a ligar.
                </p>
              </div>
              <Button
                size="sm"
                onClick={handleOpenNewSessionModal}
                disabled={!canManageLines}
                className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs gap-1.5"
              >
                <QrCode className="h-3.5 w-3.5" />
                Criar Primeira Linha
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {sessions.map((s) => {
                const isSelected = s.id === selectedSessionId;
                return (
                  <div
                    key={s.id}
                    onClick={() => setSelectedSessionId(s.id)}
                    className={`relative rounded-xl border p-3.5 transition-all cursor-pointer flex flex-col justify-between gap-3 ${
                      isSelected
                        ? 'border-emerald-500 bg-emerald-500/5 shadow-sm ring-1 ring-emerald-500/20'
                        : 'border-border bg-background hover:border-border/80 hover:bg-muted/30'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-bold text-foreground truncate">{s.name}</span>
                          {isSelected && (
                            <Badge className="bg-emerald-600 text-white text-[9px] px-1.5 py-0 h-4">
                              Discador Ativo
                            </Badge>
                          )}
                        </div>
                        <p className="font-mono text-[11px] text-muted-foreground">
                          {s.phone ? (
                            <strong className="text-foreground font-mono">{s.phone}</strong>
                          ) : (
                            <span className="italic">Sem número pareado</span>
                          )}
                        </p>
                      </div>

                      {s.paired ? (
                        <Badge className="bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30 text-[10px] gap-1 shrink-0">
                          <CheckCircle2 className="h-3 w-3" />
                          Pronto
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="border-amber-500/40 text-amber-600 dark:text-amber-400 text-[10px] gap-1 shrink-0">
                          <AlertCircle className="h-3 w-3" />
                          QR Pendente
                        </Badge>
                      )}
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-border/60 text-xs">
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={!canManageLines}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenPairSessionModal(s);
                        }}
                        className="h-7 px-2 text-[11px] text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 gap-1"
                      >
                        <QrCode className="h-3 w-3" />
                        {s.paired ? 'Reconectar QR' : 'Escanear QR'}
                      </Button>

                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={!canManageLines || deletingId === s.id}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteSession(s);
                        }}
                        className="h-7 w-7 p-0 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                        title="Excluir linha"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Main Grid: Dialer on the Left, Recent Calls on the Right */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* DIALER CARD */}
        <div className="lg:col-span-5">
          <Card className="border-border">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base font-semibold flex items-center gap-2">
                  <Smartphone className="h-4 w-4 text-emerald-500" />
                  Discador Telefônico
                </CardTitle>
                {activeLine && (
                  <Badge variant="outline" className="text-[10px] font-mono">
                    Linha: {activeLine.name}
                  </Badge>
                )}
              </div>
              <CardDescription className="text-xs">
                {activeLine?.paired
                  ? `Discar usando ${activeLine.name} (${activeLine.phone || 'Ativo'})`
                  : 'Nenhuma linha ativa selecionada'}
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-4">
              {/* Number display */}
              <div className="relative">
                <Input
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  placeholder="Ex: 5511988442211"
                  className="text-center font-mono text-xl tracking-wider h-12 pr-10"
                />
                {phoneNumber && (
                  <button
                    onClick={handleBackspace}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    title="Apagar dígito"
                  >
                    <Delete className="h-4 w-4" />
                  </button>
                )}
              </div>

              {/* Dial Pad */}
              <div className="grid grid-cols-3 gap-2 pt-2">
                {[
                  { num: '1', sub: '' },
                  { num: '2', sub: 'ABC' },
                  { num: '3', sub: 'DEF' },
                  { num: '4', sub: 'GHI' },
                  { num: '5', sub: 'JKL' },
                  { num: '6', sub: 'MNO' },
                  { num: '7', sub: 'PQRS' },
                  { num: '8', sub: 'TUV' },
                  { num: '9', sub: 'WXYZ' },
                  { num: '*', sub: '' },
                  { num: '0', sub: '+' },
                  { num: '#', sub: '' },
                ].map(({ num, sub }) => (
                  <Button
                    key={num}
                    variant="outline"
                    onClick={() => handleDigit(num)}
                    className="flex h-12 flex-col items-center justify-center rounded-xl p-0 hover:border-emerald-500/50 hover:bg-emerald-500/5"
                  >
                    <span className="text-lg font-semibold leading-none">{num}</span>
                    {sub && <span className="text-[9px] text-muted-foreground">{sub}</span>}
                  </Button>
                ))}
              </div>

              {/* Call Button */}
              <Button
                onClick={handleStartCall}
                className="w-full h-12 text-sm font-semibold bg-emerald-600 hover:bg-emerald-700 text-white gap-2 rounded-xl shadow-md"
              >
                <PhoneCall className="h-5 w-5" />
                Iniciar Chamada de Voz
              </Button>
            </CardContent>
          </Card>
        </div>

        {/* RECENT CALLS CARD */}
        <div className="lg:col-span-7">
          <Card className="border-border h-full flex flex-col">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-base font-semibold flex items-center gap-2">
                    <Clock className="h-4 w-4 text-emerald-500" />
                    Histórico de Chamadas Recentes
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Registro das últimas ligações realizadas e recebidas.
                  </CardDescription>
                </div>

                <span className="text-xs text-muted-foreground px-2.5 py-1 rounded-md border border-border bg-background">
                  Softphone integrado
                </span>
              </div>
            </CardHeader>

            <CardContent className="flex-1 space-y-2">
              {MOCK_RECENT_CALLS.map((call) => (
                <div
                  key={call.id}
                  className="flex items-center justify-between p-3 rounded-xl border border-border/60 hover:bg-muted/40 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                      {call.direction === 'outbound' ? (
                        <PhoneOutgoing className="h-4 w-4 text-emerald-500" />
                      ) : call.status === 'missed' ? (
                        <PhoneMissed className="h-4 w-4 text-destructive" />
                      ) : (
                        <PhoneIncoming className="h-4 w-4 text-blue-500" />
                      )}
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-foreground">{call.name}</p>
                      <p className="font-mono text-[11px] text-muted-foreground">{call.phone}</p>
                    </div>
                  </div>

                  <div className="text-right">
                    <p className="text-[11px] text-muted-foreground">{call.timestamp}</p>
                    <p className="text-[10px] font-mono font-medium text-foreground">{call.duration}</p>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>

      <Dialog open={Boolean(softphoneUrl)} onOpenChange={(open) => !open && setSoftphoneUrl(null)}>
      <DialogContent className="h-[min(92vh,900px)] w-[min(1180px,calc(100vw-2rem))] max-w-none overflow-hidden p-0">
          <DialogHeader className="sr-only">
            <DialogTitle>Softphone WaCalls</DialogTitle>
          </DialogHeader>
          {softphoneUrl && (
            <iframe
              title="Softphone WaCalls"
              src={softphoneUrl}
              className="h-full w-full border-0"
              allow="microphone; autoplay"
            />
          )}
        </DialogContent>
      </Dialog>

      {/* Modal de Conexão com QR Code e Criação Nomeada */}
      <WooCallsConnectModal
        open={showConnectModal}
        onOpenChange={setShowConnectModal}
        targetSessionId={targetSession?.id || null}
        targetSessionName={targetSession?.name || null}
        onConnected={() => {
          checkStatus();
        }}
      />
    </div>
  );
}

export default function CallsPage() {
  return (
    <ModuleGate moduleCode="calls">
      <Suspense fallback={<div className="p-8 text-center text-xs text-muted-foreground">Carregando telefonia...</div>}>
        <CallsContent />
      </Suspense>
    </ModuleGate>
  );
}
