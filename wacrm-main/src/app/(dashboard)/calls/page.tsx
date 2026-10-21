'use client';

import { useState, useEffect, useCallback, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  PhoneCall,
  PhoneIncoming,
  PhoneOutgoing,
  PhoneMissed,
  User,
  Clock,
  ShieldCheck,
  Search,
  Sparkles,
  Delete,
  Smartphone,
  Radio,
  Plus,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { WaCallsManager } from '@/lib/calls/wacalls-client';
import { createClient } from '@/lib/supabase/client';
import { useAuth } from '@/hooks/use-auth';
import { WaAkgConnectModal } from '@/components/settings/wa-akg-connect-modal';
import Link from 'next/link';

interface CallRecord {
  id: string;
  name: string;
  phone: string;
  direction: 'inbound' | 'outbound';
  status: 'completed' | 'missed' | 'busy';
  duration: string;
  timestamp: string;
}

interface ConnectedLine {
  id: string;
  name: string;
  phone_number_id: string;
  provider: string;
  connection_state: string;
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
  {
    id: '4',
    name: 'Juliana Costa',
    phone: '+55 19 98765-4321',
    direction: 'outbound',
    status: 'completed',
    duration: '06:30',
    timestamp: 'Ontem, 16:05',
  },
];

function CallsContent() {
  const { accountId } = useAuth();
  const searchParams = useSearchParams();

  const [phoneNumber, setPhoneNumber] = useState('');
  const [contactName, setContactName] = useState('');
  const [contacts, setContacts] = useState<{ id: string; name: string; phone: string }[]>([]);
  const [searchContact, setSearchContact] = useState('');

  // WhatsApp Lines State
  const [availableLines, setAvailableLines] = useState<ConnectedLine[]>([]);
  const [selectedLine, setSelectedLine] = useState<string>('');
  const [loadingLines, setLoadingLines] = useState(true);
  const [showConnectModal, setShowConnectModal] = useState(false);

  const loadConnectedLines = useCallback(async () => {
    try {
      setLoadingLines(true);
      const res = await fetch('/api/whatsapp/instances');
      if (res.ok) {
        const data = await res.json();
        const lines: ConnectedLine[] = Array.isArray(data.channels) ? data.channels : [];
        setAvailableLines(lines);

        const targetLine = searchParams.get('line') || searchParams.get('from');
        if (targetLine && lines.some((l) => l.phone_number_id === targetLine)) {
          setSelectedLine(targetLine);
        } else if (lines.length > 0) {
          setSelectedLine((prev) => (prev ? prev : lines[0].phone_number_id));
        } else if (data.phone) {
          setSelectedLine(data.phone);
        }
      }
    } catch {
      // quiet fallback
    } finally {
      setLoadingLines(false);
    }
  }, [searchParams]);

  useEffect(() => {
    loadConnectedLines();
  }, [loadConnectedLines]);

  // Load contacts for fast-dial
  useEffect(() => {
    if (!accountId) return;

    if (
      accountId.startsWith('mock-') ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(accountId)
    ) {
      setContacts([
        { id: '1', name: 'Carlos Alberto (Lead Jardins)', phone: '+55 11 98844-2211' },
        { id: '2', name: 'Mariana Silveira', phone: '+55 11 97123-4567' },
        { id: '3', name: 'Roberto Mendes', phone: '+55 21 99887-6655' },
        { id: '4', name: 'Juliana Costa', phone: '+55 19 98765-4321' },
      ]);
      return;
    }

    const supabase = createClient();
    (async () => {
      try {
        const { data } = await supabase
          .from('contacts')
          .select('id, name, phone')
          .eq('account_id', accountId)
          .not('phone', 'is', null)
          .limit(8);

        if (data && data.length > 0) {
          setContacts(
            data.map((c) => ({
              id: c.id,
              name: c.name || c.phone,
              phone: c.phone,
            }))
          );
        } else {
          setContacts([
            { id: '1', name: 'Carlos Alberto (Lead Jardins)', phone: '+55 11 98844-2211' },
            { id: '2', name: 'Mariana Silveira', phone: '+55 11 97123-4567' },
            { id: '3', name: 'Roberto Mendes', phone: '+55 21 99887-6655' },
            { id: '4', name: 'Juliana Costa', phone: '+55 19 98765-4321' },
          ]);
        }
      } catch {
        // quiet fallback
      }
    })();
  }, [accountId]);

  const handleDigit = (digit: string) => {
    if (phoneNumber.length < 20) {
      setPhoneNumber((prev) => prev + digit);
    }
  };

  const handleBackspace = () => {
    setPhoneNumber((prev) => prev.slice(0, -1));
  };

  const handleStartCall = (targetPhone?: string, targetName?: string) => {
    const dialPhone = (targetPhone || phoneNumber).replace(/\D/g, '');
    const dialName = targetName || contactName || (dialPhone ? `+${dialPhone}` : 'Contato');

    if (!dialPhone || dialPhone.length < 8) {
      toast.error('Informe um número de WhatsApp válido com DDD');
      return;
    }

    if (!selectedLine && availableLines.length === 0) {
      toast.warning('Conecte uma linha de WhatsApp antes de discar.');
      setShowConnectModal(true);
      return;
    }

    WaCallsManager.getInstance().startCall(dialPhone, dialName, undefined, selectedLine || undefined);
    toast.success(`Iniciando chamada para ${dialName} via ${selectedLine || 'WhatsApp'}...`);
  };

  const filteredContacts = contacts.filter(
    (c) =>
      c.name.toLowerCase().includes(searchContact.toLowerCase()) ||
      c.phone.includes(searchContact)
  );

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-border/60 pb-5">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
              Chamadas de Voz WhatsApp
            </h1>
            <Badge variant="outline" className="border-emerald-500/30 bg-emerald-500/10 text-emerald-400 font-mono text-xs">
              Wootech Voice
            </Badge>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Faça e receba ligações 1:1 nativas do WhatsApp diretamente pelo navegador com fone de ouvido.
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs font-medium text-emerald-400 bg-emerald-950/40 border border-emerald-500/30 px-3 py-1.5 rounded-full self-start sm:self-auto">
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
          </span>
          <span>Gateway de Voz Ativo (WebRTC)</span>
        </div>
      </div>

      {/* CALLER ID LINE SELECTOR BANNER */}
      <Card className="border-border bg-card/80 backdrop-blur-sm shadow-sm">
        <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center justify-center shrink-0">
              <Radio className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-foreground">
                  Linha WhatsApp de Origem (Caller ID)
                </span>
                {selectedLine && (
                  <Badge variant="outline" className="border-emerald-500/40 bg-emerald-500/10 text-emerald-400 text-[10px]">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse mr-1"></span>
                    Ativa
                  </Badge>
                )}
              </div>
              <p className="text-[11px] text-muted-foreground">
                As chamadas discadas sairão por este número de WhatsApp.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {availableLines.length > 0 ? (
              <div className="flex items-center gap-2">
                <select
                  value={selectedLine}
                  onChange={(e) => setSelectedLine(e.target.value)}
                  className="h-9 px-3 rounded-lg border border-border bg-muted/60 text-xs font-mono font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
                >
                  {availableLines.map((line) => (
                    <option key={line.id} value={line.phone_number_id}>
                      {line.name} ({line.phone_number_id})
                    </option>
                  ))}
                </select>

                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setShowConnectModal(true)}
                  className="h-9 text-xs border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/10 gap-1.5"
                  title="Conectar outro número de WhatsApp"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Nova Linha
                </Button>
              </div>
            ) : (
              <Button
                type="button"
                size="sm"
                onClick={() => setShowConnectModal(true)}
                className="h-9 text-xs bg-emerald-600 hover:bg-emerald-700 text-white gap-2 shadow-sm"
              >
                <Smartphone className="h-4 w-4" />
                Conectar Linha WhatsApp via QR Code
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Virtual Dialpad */}
        <div className="lg:col-span-5 flex flex-col items-center">
          <Card className="w-full max-w-md border-border bg-card shadow-xl ring-1 ring-primary/10">
            <CardHeader className="text-center pb-2">
              <CardTitle className="text-lg">Discador WhatsApp</CardTitle>
              <CardDescription className="text-xs">
                {selectedLine ? (
                  <span className="font-mono text-emerald-400">
                    Discando via: {selectedLine}
                  </span>
                ) : (
                  'Digite o número com DDD para discar'
                )}
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-4 pt-2">
              {/* Display input */}
              <div className="relative flex items-center">
                <Input
                  type="text"
                  placeholder="+55 (11) 99999-9999"
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  className="text-center text-xl font-mono tracking-wider h-14 bg-muted/40 font-semibold pr-10 border-border"
                />
                {phoneNumber && (
                  <button
                    type="button"
                    onClick={handleBackspace}
                    className="absolute right-3 p-1.5 text-muted-foreground hover:text-foreground transition-colors rounded-md"
                    title="Apagar dígito"
                  >
                    <Delete className="h-5 w-5" />
                  </button>
                )}
              </div>

              {/* Dialpad buttons grid */}
              <div className="grid grid-cols-3 gap-2.5 max-w-[280px] mx-auto py-2">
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
                ].map((item) => (
                  <Button
                    key={item.num}
                    type="button"
                    variant="outline"
                    onClick={() => handleDigit(item.num)}
                    className="h-14 flex flex-col items-center justify-center rounded-2xl border-border/80 bg-background hover:bg-muted/60 hover:border-primary/40 active:scale-95 transition-all text-foreground"
                  >
                    <span className="text-xl font-semibold leading-none">{item.num}</span>
                    {item.sub && (
                      <span className="text-[9px] text-muted-foreground tracking-widest mt-0.5">
                        {item.sub}
                      </span>
                    )}
                  </Button>
                ))}
              </div>

              {/* Main Call Action Button */}
              <div className="pt-2 flex justify-center">
                <Button
                  type="button"
                  size="lg"
                  onClick={() => handleStartCall()}
                  className="w-full h-12 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-base shadow-lg shadow-emerald-600/25 flex items-center justify-center gap-2 transition-transform active:scale-98"
                >
                  <PhoneCall className="h-5 w-5" />
                  Ligar via WhatsApp
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Fast Contacts & Call History */}
        <div className="lg:col-span-7 space-y-6">
          {/* Fast Contact Callers */}
          <Card className="border-border bg-card">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-base">Contatos Recentes</CardTitle>
                  <CardDescription className="text-xs">
                    Disque com um clique para contatos cadastrados
                  </CardDescription>
                </div>
                <div className="w-48">
                  <Input
                    placeholder="Buscar contato..."
                    value={searchContact}
                    onChange={(e) => setSearchContact(e.target.value)}
                    className="h-8 text-xs bg-muted/40"
                  />
                </div>
              </div>
            </CardHeader>
            <CardContent>
              {filteredContacts.length === 0 ? (
                <p className="text-xs text-muted-foreground py-4 text-center">
                  Nenhum contato encontrado com telefone válido.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {filteredContacts.map((contact) => (
                    <div
                      key={contact.id}
                      className="flex items-center justify-between p-2.5 rounded-xl border border-border/60 bg-muted/30 hover:bg-muted/60 transition-colors"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="h-8 w-8 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-xs shrink-0">
                          {contact.name.charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-foreground truncate">
                            {contact.name}
                          </p>
                          <p className="text-[11px] text-muted-foreground font-mono truncate">
                            {contact.phone}
                          </p>
                        </div>
                      </div>

                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        onClick={() => handleStartCall(contact.phone, contact.name)}
                        className="h-8 w-8 text-emerald-500 hover:text-emerald-400 hover:bg-emerald-500/10 rounded-lg shrink-0"
                        title={`Ligar para ${contact.name}`}
                      >
                        <PhoneCall className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Call History */}
          <Card className="border-border bg-card">
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2">
                <Clock className="h-4 w-4 text-primary" />
                Histórico Recente de Ligações
              </CardTitle>
              <CardDescription className="text-xs">
                Registro de chamadas recebidas e efetuadas no CRM
              </CardDescription>
            </CardHeader>

            <CardContent>
              <div className="divide-y divide-border/50">
                {MOCK_RECENT_CALLS.map((call) => (
                  <div key={call.id} className="py-3 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`h-9 w-9 rounded-full flex items-center justify-center shrink-0 ${
                          call.status === 'missed'
                            ? 'bg-rose-500/10 text-rose-500'
                            : call.direction === 'inbound'
                            ? 'bg-blue-500/10 text-blue-400'
                            : 'bg-emerald-500/10 text-emerald-400'
                        }`}
                      >
                        {call.status === 'missed' ? (
                          <PhoneMissed className="h-4 w-4" />
                        ) : call.direction === 'inbound' ? (
                          <PhoneIncoming className="h-4 w-4" />
                        ) : (
                          <PhoneOutgoing className="h-4 w-4" />
                        )}
                      </div>

                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-foreground truncate">{call.name}</p>
                        <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                          <span className="font-mono">{call.phone}</span>
                          <span>•</span>
                          <span>{call.timestamp}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-xs font-mono text-muted-foreground">{call.duration}</span>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => handleStartCall(call.phone, call.name)}
                        className="h-8 gap-1 text-xs border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/10"
                      >
                        <PhoneCall className="h-3 w-3" />
                        Retornar
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Modal de Conexão WhatsApp / WooHub (100% White Label) */}
      <WaAkgConnectModal
        open={showConnectModal}
        onOpenChange={setShowConnectModal}
        onConnected={(newPhone) => {
          if (newPhone) {
            setSelectedLine(newPhone);
          }
          loadConnectedLines();
        }}
      />
    </div>
  );
}

export default function CallsPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-xs text-muted-foreground">Carregando discadora...</div>}>
      <CallsContent />
    </Suspense>
  );
}
