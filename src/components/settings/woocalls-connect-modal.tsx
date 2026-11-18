'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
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
import {
  Loader2,
  RefreshCw,
  CheckCircle2,
  QrCode,
  Smartphone,
  PhoneCall,
  ExternalLink,
  PlusCircle,
} from 'lucide-react';
import { toast } from 'sonner';

interface WooCallsConnectModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConnected?: (phone: string | null) => void;
  targetSessionId?: string | null;
  targetSessionName?: string | null;
}

export function WooCallsConnectModal({
  open,
  onOpenChange,
  onConnected,
  targetSessionId,
  targetSessionName,
}: WooCallsConnectModalProps) {
  const [lineName, setLineName] = useState('');
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [qrCode, setQrCode] = useState<string | null>(null);
  const [status, setStatus] = useState<'idle' | 'loading' | 'scan_qr' | 'connected' | 'offline' | 'error'>('idle');
  const [phone, setPhone] = useState<string | null>(null);
  const [countdown, setCountdown] = useState(40);
  const eventSourceRef = useRef<EventSource | null>(null);

  // Initialize or reset state when modal opens
  useEffect(() => {
    if (open) {
      if (targetSessionId) {
        setActiveSessionId(targetSessionId);
        setLineName(targetSessionName || 'Linha de Voz');
        // Pair target session immediately
        void triggerPairing(targetSessionId);
      } else {
        setActiveSessionId(null);
        setLineName('');
        setQrCode(null);
        setStatus('idle');
      }
    } else {
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
        eventSourceRef.current = null;
      }
      setQrCode(null);
      setStatus('idle');
    }
  }, [open, targetSessionId, targetSessionName]);

  const triggerPairing = async (sid: string) => {
    try {
      setLoading(true);
      setStatus('loading');
      const postRes = await fetch('/api/woocalls/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'pair', sessionId: sid }),
      });
      const data = await postRes.json().catch(() => ({}));

      if (data.qrCode) {
        setQrCode(data.qrCode);
        setStatus('scan_qr');
        setCountdown(40);
      } else {
        setStatus('loading');
      }
    } catch {
      setStatus('error');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateAndGenerateQr = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const finalName = lineName.trim() || 'Linha Comercial';

    try {
      setLoading(true);
      setStatus('loading');
      setQrCode(null);

      const postRes = await fetch('/api/woocalls/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'start_session', name: finalName }),
      });

      const data = await postRes.json().catch(() => ({}));
      if (data.sessionId) {
        setActiveSessionId(data.sessionId);
      }

      if (data.qrCode) {
        setQrCode(data.qrCode);
        setStatus('scan_qr');
        setCountdown(40);
      } else {
        setStatus('loading');
      }
    } catch {
      setStatus('error');
      toast.error('Erro ao conectar ao motor de voz WaCalls.');
    } finally {
      setLoading(false);
    }
  };

  // Status check & Polling
  const fetchSessionStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/woocalls/session', { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();

      if (!data.engineOnline) {
        setStatus('offline');
        return;
      }

      interface SessionItem {
        id: string;
        name: string;
        phone: string | null;
        paired: boolean;
        status: string;
        qrCode: string | null;
      }

      const sessions: SessionItem[] = Array.isArray(data.sessions) ? data.sessions : [];
      const current = activeSessionId
        ? sessions.find((s) => s.id === activeSessionId)
        : sessions[0];

      if (current) {
        if (current.paired && current.phone) {
          setStatus('connected');
          setPhone(current.phone);
          onConnected?.(current.phone);
        } else if (current.qrCode) {
          setQrCode(current.qrCode);
          if (status !== 'scan_qr') {
            setStatus('scan_qr');
            setCountdown(40);
          }
        }
      }
    } catch {}
  }, [activeSessionId, status, onConnected]);

  // SSE Stream listener for immediate QR & connection updates
  useEffect(() => {
    if (!open) return;

    try {
      const es = new EventSource('/api/woocalls/events');
      eventSourceRef.current = es;

      es.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data);
          if (payload.type === 'session-qr') {
            if (!activeSessionId || payload.sessionId === activeSessionId) {
              void fetchSessionStatus();
            }
          } else if (payload.type === 'auth-state') {
            if (payload.paired) {
              void fetchSessionStatus();
            }
          }
        } catch {}
      };
    } catch {}

    return () => {
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
        eventSourceRef.current = null;
      }
    };
  }, [open, activeSessionId, fetchSessionStatus]);

  // Polling effect while loading or scan_qr
  useEffect(() => {
    if (!open || (status !== 'scan_qr' && status !== 'loading')) return;

    const interval = setInterval(() => {
      void fetchSessionStatus();
    }, 2000);

    return () => clearInterval(interval);
  }, [open, status, fetchSessionStatus]);

  // Countdown timer for QR refresh
  useEffect(() => {
    if (status !== 'scan_qr') return;
    const timer = setInterval(() => {
      setCountdown((c) => {
        if (c <= 1) {
          if (activeSessionId) {
            void triggerPairing(activeSessionId);
          } else {
            void handleCreateAndGenerateQr();
          }
          return 40;
        }
        return c - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [status, activeSessionId]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <PhoneCall className="h-5 w-5" />
            </div>
            <div>
              <DialogTitle className="text-base font-semibold">
                {targetSessionId ? 'Reconectar Linha de Voz' : 'Nova Conexão de WhatsApp (Voz)'}
              </DialogTitle>
              <DialogDescription className="text-xs">
                Motor WaCalls WebRTC (100% isolado do motor de mensagens de texto)
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="py-2">
          {status === 'offline' && (
            <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-center space-y-2">
              <p className="text-sm font-semibold text-destructive">
                Motor de Voz Offline
              </p>
              <p className="text-xs text-muted-foreground">
                O serviço <code>woocrm-wacalls</code> não está respondendo na rede interna.
                Verifique se o container está ativo na stack.
              </p>
              <Button
                size="sm"
                variant="outline"
                onClick={() => fetchSessionStatus()}
                className="mt-2 text-xs"
              >
                <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                Tentar Novamente
              </Button>
            </div>
          )}

          {status === 'connected' && (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-5 text-center space-y-3">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <div>
                <h4 className="text-sm font-semibold text-foreground">
                  {lineName || 'Linha de WhatsApp'} Conectada
                </h4>
                <p className="font-mono text-sm text-emerald-600 dark:text-emerald-400 font-bold mt-1">
                  {phone || 'Número Ativo'}
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  Esta conexão está pronta para chamadas de voz com áudio nativo.
                </p>
              </div>
              <Button
                size="sm"
                onClick={() => onOpenChange(false)}
                className="w-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs"
              >
                Concluir e Voltar ao Discador
              </Button>
            </div>
          )}

          {status !== 'connected' && status !== 'offline' && (
            <div className="space-y-4 pt-1">
              {/* Form to enter Line Name if not in scan mode */}
              {!qrCode && status !== 'loading' && (
                <form onSubmit={handleCreateAndGenerateQr} className="space-y-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="line-name" className="text-xs font-medium">
                      Nome da Conexão / Linha
                    </Label>
                    <Input
                      id="line-name"
                      value={lineName}
                      onChange={(e) => setLineName(e.target.value)}
                      placeholder="Ex: Comercial São Paulo, Suporte 01, Vendas..."
                      className="text-xs h-9"
                      autoFocus
                    />
                    <p className="text-[11px] text-muted-foreground">
                      Dê um nome para identificar esta linha no discador telefônico.
                    </p>
                  </div>

                  <Button
                    type="submit"
                    disabled={loading}
                    className="w-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs gap-1.5 h-9"
                  >
                    <PlusCircle className="h-4 w-4" />
                    Gerar QR Code para Conectar
                  </Button>
                </form>
              )}

              {/* QR Code Display & Countdown */}
              {(status === 'scan_qr' || status === 'loading') && (
                <div className="flex flex-col items-center justify-center space-y-3">
                  {loading || (status === 'loading' && !qrCode) ? (
                    <div className="flex h-56 w-56 flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-muted/20">
                      <Loader2 className="h-8 w-8 animate-spin text-emerald-500 mb-2" />
                      <span className="text-xs font-medium text-foreground">Gerando QR Code...</span>
                      <span className="text-[11px] text-muted-foreground mt-1">
                        Iniciando sessão com motor WaCalls
                      </span>
                    </div>
                  ) : qrCode ? (
                    <div className="flex flex-col items-center space-y-2">
                      <div className="rounded-2xl border-2 border-emerald-500/30 bg-white p-3 shadow-lg">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={qrCode} alt="QR Code WhatsApp" className="h-52 w-52 object-contain" />
                      </div>
                      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <RefreshCw className="h-3 w-3 text-emerald-500 animate-spin" />
                        <span>Atualiza em <strong>{countdown}s</strong></span>
                      </div>
                    </div>
                  ) : null}

                  {lineName && (
                    <p className="text-xs font-semibold text-foreground text-center">
                      Conectando: <span className="text-emerald-600 dark:text-emerald-400 font-bold">{lineName}</span>
                    </p>
                  )}

                  <div className="w-full rounded-lg bg-muted/40 p-3 space-y-1.5 text-left text-xs text-muted-foreground">
                    <div className="flex items-center gap-1.5 font-medium text-foreground">
                      <Smartphone className="h-3.5 w-3.5 text-emerald-500" />
                      <span>Como escanear:</span>
                    </div>
                    <p>1. Abra o WhatsApp no smartphone desta linha.</p>
                    <p>2. Toque em <strong>Aparelhos conectados</strong> &gt; <strong>Conectar aparelho</strong>.</p>
                    <p>3. Aponte a câmera para o QR Code acima.</p>
                  </div>
                </div>
              )}

              <div className="w-full flex items-center justify-between text-[11px] text-muted-foreground pt-1 border-t border-border/60">
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-emerald-500"></span>
                  Sessão isolada de voz
                </span>
                <a
                  href="https://calls.wootech.com.br"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 hover:underline"
                >
                  Abrir painel direto
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
