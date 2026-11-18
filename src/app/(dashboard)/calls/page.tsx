'use client';

import { useState, useEffect, useCallback, Suspense } from 'react';
import {
  PhoneCall,
  PhoneIncoming,
  PhoneOutgoing,
  PhoneMissed,
  User,
  Clock,
  Search,
  Sparkles,
  Delete,
  Smartphone,
  Radio,
  Plus,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  ExternalLink,
  QrCode,
  Zap,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { WooCallsConnectModal } from '@/components/settings/woocalls-connect-modal';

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
  const [phoneNumber, setPhoneNumber] = useState('');
  const [contactName, setContactName] = useState('');
  const [searchContact, setSearchContact] = useState('');

  // Voice line status from WaCalls
  const [engineOnline, setEngineOnline] = useState(false);
  const [lineStatus, setLineStatus] = useState<'connected' | 'scan_qr' | 'disconnected' | 'offline'>('disconnected');
  const [connectedPhone, setConnectedPhone] = useState<string | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [showConnectModal, setShowConnectModal] = useState(false);

  const checkStatus = useCallback(async () => {
    try {
      setLoadingStatus(true);
      const res = await fetch('/api/woocalls/session', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        setEngineOnline(data.engineOnline ?? false);
        setLineStatus(data.status || 'disconnected');
        setConnectedPhone(data.phone || null);
      }
    } catch {
      setEngineOnline(false);
      setLineStatus('offline');
    } finally {
      setLoadingStatus(false);
    }
  }, []);

  useEffect(() => {
    checkStatus();
  }, [checkStatus]);

  const handleDigit = (digit: string) => {
    setPhoneNumber((prev) => prev + digit);
  };

  const handleBackspace = () => {
    setPhoneNumber((prev) => prev.slice(0, -1));
  };

  const handleStartCall = () => {
    const target = phoneNumber.trim();
    if (!target) {
      toast.error('Digite um número para discar');
      return;
    }
    if (lineStatus !== 'connected') {
      toast.error('É necessário escanear o QR Code para conectar a linha de voz antes de ligar.');
      setShowConnectModal(true);
      return;
    }

    // Open standalone softphone or initiate call
    const callsBaseUrl = process.env.NEXT_PUBLIC_WACALLS_URL || 'https://calls.wootech.com.br';
    const popup = window.open(
      `${callsBaseUrl}?phone=${encodeURIComponent(target)}`,
      'WaCallsSoftphone',
      'width=520,height=720,scrollbars=yes,resizable=yes'
    );
    if (!popup) {
      window.location.href = `${callsBaseUrl}?phone=${encodeURIComponent(target)}`;
    }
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
            onClick={() => setShowConnectModal(true)}
            className="text-xs bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5 h-9 shadow-sm"
          >
            <QrCode className="h-4 w-4" />
            {lineStatus === 'connected' ? 'Alterar Linha (QR Code)' : 'Escanear QR Code'}
          </Button>
        </div>
      </div>

      {/* Connection Status Card */}
      <Card className="border-border bg-card/60 backdrop-blur-sm">
        <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className={`flex h-11 w-11 items-center justify-center rounded-xl ${
              lineStatus === 'connected'
                ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                : 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
            }`}>
              <PhoneCall className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold">Linha de WhatsApp (Voz):</span>
                {lineStatus === 'connected' ? (
                  <Badge className="bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30 text-[11px] gap-1">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                    Conectado & Pronto
                  </Badge>
                ) : (
                  <Badge variant="outline" className="border-amber-500/40 text-amber-600 dark:text-amber-400 text-[11px] gap-1">
                    <AlertCircle className="h-3 w-3" />
                    Pendente de Escaneamento
                  </Badge>
                )}
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">
                {lineStatus === 'connected' && connectedPhone ? (
                  <span>Número pareado: <strong className="font-mono text-foreground">{connectedPhone}</strong></span>
                ) : (
                  <span>Nenhum aparelho conectado para ligações de voz no momento.</span>
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {lineStatus !== 'connected' && (
              <Button
                size="sm"
                onClick={() => setShowConnectModal(true)}
                className="text-xs bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5"
              >
                <QrCode className="h-3.5 w-3.5" />
                Escanear QR Agora
              </Button>
            )}

            <a
              href="https://calls.wootech.com.br"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground px-3 py-1.5 rounded-md border border-border bg-background"
            >
              <span>Abrir Softphone WaCalls</span>
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </CardContent>
      </Card>

      {/* Main Grid: Dialer on the Left, Recent Calls on the Right */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* DIALER CARD */}
        <div className="lg:col-span-5">
          <Card className="border-border">
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <Smartphone className="h-4 w-4 text-emerald-500" />
                Discador Telefônico
              </CardTitle>
              <CardDescription className="text-xs">
                Disque qualquer número de WhatsApp nacional ou internacional.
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

      {/* Modal de Conexão com QR Code */}
      <WooCallsConnectModal
        open={showConnectModal}
        onOpenChange={setShowConnectModal}
        onConnected={(phone) => {
          setConnectedPhone(phone);
          setLineStatus('connected');
          checkStatus();
        }}
      />
    </div>
  );
}

export default function CallsPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-xs text-muted-foreground">Carregando telefonia...</div>}>
      <CallsContent />
    </Suspense>
  );
}
