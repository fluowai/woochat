'use client';

import { useEffect, useState, useCallback } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {
  Loader2,
  RefreshCw,
  CheckCircle2,
  QrCode,
  Smartphone,
  PhoneCall,
  Radio,
  Sparkles,
  ShieldCheck,
  Check,
} from 'lucide-react';
import { toast } from 'sonner';

interface WooCallsConnectModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  existingChannels?: { id: string; name: string; phone_number_id: string }[];
  onAllocated?: (phone: string | null) => void;
}

export function WooCallsConnectModal({
  open,
  onOpenChange,
  existingChannels = [],
  onAllocated,
}: WooCallsConnectModalProps) {
  const [connectTab, setConnectTab] = useState<'qr' | 'number' | 'existing'>('existing');
  const [loading, setLoading] = useState(false);
  const [allocating, setAllocating] = useState(false);

  // QR state
  const [qrCode, setQrCode] = useState<string | null>(null);
  const [status, setStatus] = useState<'idle' | 'loading' | 'scan_qr' | 'connected' | 'error'>('idle');
  const [phone, setPhone] = useState<string | null>(null);
  const [countdown, setCountdown] = useState(45);
  const [engineOnline, setEngineOnline] = useState(false);

  // Manual / direct input state
  const [phoneInput, setPhoneInput] = useState('');
  const [lineName, setLineName] = useState('');
  const [selectedExistingId, setSelectedExistingId] = useState<string>(
    existingChannels[0]?.id || ''
  );

  const fetchSession = useCallback(async (create = false) => {
    try {
      setLoading(true);
      const res = await fetch('/api/woocalls/session', { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));

      setEngineOnline(data.engineOnline ?? false);

      if (data.status === 'connected' && data.phone) {
        setStatus('connected');
        setPhone(data.phone);
        onAllocated?.(data.phone);
        return;
      }

      if (data.qrCode) {
        setQrCode(data.qrCode);
        setStatus('scan_qr');
        setCountdown(45);
      } else if (create) {
        // Request new QR/session from WooCalls
        const postRes = await fetch('/api/woocalls/session', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'start_session' }),
        });
        const pData = await postRes.json().catch(() => ({}));
        if (pData.qrCode) {
          setQrCode(pData.qrCode);
          setStatus('scan_qr');
          setCountdown(45);
        } else {
          setStatus('idle');
        }
      }
    } catch {
      setStatus('error');
    } finally {
      setLoading(false);
    }
  }, [onAllocated]);

  useEffect(() => {
    if (open) {
      if (existingChannels.length > 0) {
        setConnectTab('existing');
      } else {
        setConnectTab('number');
      }
      fetchSession(false);
    } else {
      setQrCode(null);
      setStatus('idle');
      setPhoneInput('');
      setLineName('');
    }
  }, [open, existingChannels.length, fetchSession]);

  // Polling when scanning QR
  useEffect(() => {
    if (!open || status !== 'scan_qr') return;
    const interval = setInterval(async () => {
      try {
        const res = await fetch('/api/woocalls/session', { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          if (data.status === 'connected' && data.phone) {
            setStatus('connected');
            setPhone(data.phone);
            toast.success('Telefone conectado e locado com sucesso no WooCalls!');
            onAllocated?.(data.phone);
            clearInterval(interval);
          } else if (data.qrCode && data.qrCode !== qrCode) {
            setQrCode(data.qrCode);
          }
        }
      } catch {}
    }, 3000);

    return () => clearInterval(interval);
  }, [open, status, qrCode, onAllocated]);

  // Countdown timer for QR
  useEffect(() => {
    if (status !== 'scan_qr') return;
    const timer = setInterval(() => {
      setCountdown((c) => {
        if (c <= 1) {
          fetchSession(true);
          return 45;
        }
        return c - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [status, fetchSession]);

  // Allocate an existing line
  const handleAllocateExisting = async () => {
    if (!selectedExistingId) {
      toast.error('Selecione uma linha para locar no WooCalls');
      return;
    }

    setAllocating(true);
    try {
      const res = await fetch('/api/woocalls/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'allocate_line',
          channelId: selectedExistingId,
        }),
      });

      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error('Erro ao locar linha', { description: payload.error });
        return;
      }

      const allocatedPhone = payload.channel?.phone_number_id || null;
      setPhone(allocatedPhone);
      setStatus('connected');
      toast.success(payload.message || 'Linha locada para chamadas no WooCalls!');
      onAllocated?.(allocatedPhone);
    } catch {
      toast.error('Falha de conexão ao alocar linha telefônica.');
    } finally {
      setAllocating(false);
    }
  };

  // Direct number input allocation
  const handleDirectAllocate = async () => {
    const raw = phoneInput.replace(/\D/g, '');
    if (raw.length < 10) {
      toast.error('Informe um número de WhatsApp válido com DDD (mínimo 10 dígitos)');
      return;
    }

    setAllocating(true);
    try {
      const res = await fetch('/api/woocalls/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'allocate_line',
          phone: raw,
          name: lineName.trim() || undefined,
        }),
      });

      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error('Erro ao cadastrar linha', { description: payload.error });
        return;
      }

      const allocatedPhone = payload.channel?.phone_number_id || null;
      setPhone(allocatedPhone);
      setStatus('connected');
      toast.success(payload.message || 'Linha locada com sucesso no WooCalls!');
      onAllocated?.(allocatedPhone);
    } catch {
      toast.error('Falha de rede ao cadastrar linha no WooCalls.');
    } finally {
      setAllocating(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md border-border bg-card p-6 shadow-2xl">
        <DialogHeader className="items-center text-center pb-2">
          <div className="flex size-11 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-500 border border-emerald-500/20 mb-1">
            <PhoneCall className="size-5" />
          </div>
          <DialogTitle className="text-xl font-bold text-foreground">
            Locar Telefone no WooCalls (Voz & VoIP)
          </DialogTitle>
          <DialogDescription className="text-sm text-muted-foreground">
            Defina qual chip/linha do WhatsApp fará as chamadas nativas de voz da sua equipe pelo navegador.
          </DialogDescription>
        </DialogHeader>

        {/* Status: Connected */}
        {status === 'connected' ? (
          <div className="py-6 flex flex-col items-center justify-center text-center space-y-4">
            <div className="size-14 rounded-full bg-emerald-500/10 text-emerald-500 flex items-center justify-center border border-emerald-500/20">
              <CheckCircle2 className="size-7" />
            </div>
            <div>
              <h4 className="font-bold text-base text-foreground">Linha Locada no WooCalls</h4>
              <p className="text-sm font-mono text-emerald-500 mt-1">{phone}</p>
              <p className="text-xs text-muted-foreground mt-2">
                Esta linha está ativa e pronta para emitir ligações WebRTC 1:1 diretamente pela discadora.
              </p>
            </div>
            <Button
              className="bg-emerald-600 hover:bg-emerald-700 text-white w-full"
              onClick={() => onOpenChange(false)}
            >
              Concluir
            </Button>
          </div>
        ) : (
          <div className="space-y-4 pt-2">
            {/* Tabs Selector */}
            <div className="grid grid-cols-3 gap-1 rounded-lg border border-border bg-muted/40 p-1 text-xs">
              {existingChannels.length > 0 && (
                <button
                  type="button"
                  onClick={() => setConnectTab('existing')}
                  className={`rounded-md py-1.5 font-medium transition-all ${
                    connectTab === 'existing'
                      ? 'bg-background text-foreground shadow-xs'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  Linha Existente
                </button>
              )}
              <button
                type="button"
                onClick={() => setConnectTab('number')}
                className={`rounded-md py-1.5 font-medium transition-all ${
                  connectTab === 'number'
                    ? 'bg-background text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                Número Direto
              </button>
              <button
                type="button"
                onClick={() => {
                  setConnectTab('qr');
                  if (status !== 'scan_qr') fetchSession(true);
                }}
                className={`rounded-md py-1.5 font-medium transition-all ${
                  connectTab === 'qr'
                    ? 'bg-background text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                QR Code WooCalls
              </button>
            </div>

            {/* TAB 1: ALLOCATE EXISTING LINE */}
            {connectTab === 'existing' && existingChannels.length > 0 && (
              <div className="space-y-4 pt-2">
                <div className="space-y-2">
                  <Label className="text-xs font-semibold">Escolha qual linha será locada para Ligações:</Label>
                  <div className="space-y-2 max-h-48 overflow-y-auto">
                    {existingChannels.map((c) => {
                      const isSelected = selectedExistingId === c.id;
                      return (
                        <div
                          key={c.id}
                          onClick={() => setSelectedExistingId(c.id)}
                          role="button"
                          tabIndex={0}
                          className={`flex cursor-pointer items-center justify-between rounded-lg border p-3 transition-all ${
                            isSelected
                              ? 'border-emerald-500 bg-emerald-500/5 ring-1 ring-emerald-500/50'
                              : 'border-border bg-background hover:bg-muted/40'
                          }`}
                        >
                          <div className="flex items-center gap-2.5">
                            <Smartphone className="size-4 text-emerald-500" />
                            <div>
                              <div className="text-xs font-bold text-foreground">{c.name}</div>
                              <div className="text-[11px] font-mono text-muted-foreground">
                                {c.phone_number_id}
                              </div>
                            </div>
                          </div>
                          {isSelected && <Check className="size-4 text-emerald-500" />}
                        </div>
                      );
                    })}
                  </div>
                </div>

                <Button
                  onClick={handleAllocateExisting}
                  disabled={allocating || !selectedExistingId}
                  className="w-full bg-emerald-600 hover:bg-emerald-700 text-white gap-2 text-xs"
                >
                  {allocating ? <Loader2 className="size-3.5 animate-spin" /> : <PhoneCall className="size-3.5" />}
                  Locar Linha Selecionada no WooCalls
                </Button>
              </div>
            )}

            {/* TAB 2: DIRECT NUMBER REGISTRATION */}
            {connectTab === 'number' && (
              <div className="space-y-4 pt-2">
                <div className="space-y-2">
                  <Label htmlFor="woocalls-phone-input" className="text-xs">Número do WhatsApp (com DDD)</Label>
                  <Input
                    id="woocalls-phone-input"
                    value={phoneInput}
                    onChange={(e) => setPhoneInput(e.target.value)}
                    placeholder="11 98844-2211"
                    className="font-mono text-sm"
                  />
                  <p className="text-[11px] text-muted-foreground">
                    Ex: 11988442211 (número que efetuará as chamadas no WooCalls).
                  </p>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="woocalls-name-input" className="text-xs">Nome de Identificação (Opcional)</Label>
                  <Input
                    id="woocalls-name-input"
                    value={lineName}
                    onChange={(e) => setLineName(e.target.value)}
                    placeholder="Ex: WooCalls Comercial SP"
                    className="text-sm"
                  />
                </div>

                <Button
                  onClick={handleDirectAllocate}
                  disabled={allocating || !phoneInput.trim()}
                  className="w-full bg-emerald-600 hover:bg-emerald-700 text-white gap-2 text-xs"
                >
                  {allocating ? <Loader2 className="size-3.5 animate-spin" /> : <ShieldCheck className="size-3.5" />}
                  Cadastrar & Locar no WooCalls
                </Button>
              </div>
            )}

            {/* TAB 3: QR CODE FROM WOOCALLS */}
            {connectTab === 'qr' && (
              <div className="flex flex-col items-center justify-center space-y-3 pt-2">
                {loading ? (
                  <div className="flex h-52 w-52 items-center justify-center rounded-xl border border-dashed border-border bg-muted/20">
                    <Loader2 className="size-7 animate-spin text-emerald-500" />
                  </div>
                ) : qrCode ? (
                  <div className="flex flex-col items-center space-y-2">
                    <div className="rounded-xl border border-border bg-white p-3 shadow-md">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={qrCode} alt="QR Code WooCalls" className="size-48 object-contain" />
                    </div>
                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <RefreshCw className="size-3 text-emerald-500 animate-spin" />
                      <span>Atualiza em <strong>{countdown}s</strong></span>
                    </div>
                  </div>
                ) : (
                  <div className="flex h-52 w-52 flex-col items-center justify-center rounded-xl border border-dashed border-border bg-muted/20 text-center p-4">
                    <QrCode className="size-8 text-muted-foreground mb-2" />
                    <p className="text-xs text-muted-foreground">
                      Clique abaixo para inicializar o QR Code no motor WooCalls.
                    </p>
                    <Button
                      size="sm"
                      onClick={() => fetchSession(true)}
                      className="mt-3 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
                    >
                      Gerar QR Code
                    </Button>
                  </div>
                )}
                <p className="text-[11px] text-muted-foreground text-center">
                  Abra o WhatsApp no celular &gt; Aparelhos conectados &gt; Conectar aparelho.
                </p>
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
