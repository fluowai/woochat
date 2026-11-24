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
import {
  Loader2,
  RefreshCw,
  CheckCircle2,
  QrCode,
  Smartphone,
  PhoneCall,
  ExternalLink,
} from 'lucide-react';
import { toast } from 'sonner';

interface WooCallsConnectModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  targetSessionId?: string | null;
  targetSessionName?: string | null;
  onConnected?: (phone: string | null) => void;
}

export function WooCallsConnectModal({
  open,
  onOpenChange,
  targetSessionId,
  targetSessionName,
  onConnected,
}: WooCallsConnectModalProps) {
  const [loading, setLoading] = useState(false);
  const [qrCode, setQrCode] = useState<string | null>(null);
  const [status, setStatus] = useState<'idle' | 'loading' | 'scan_qr' | 'connected' | 'offline' | 'error'>('idle');
  const [phone, setPhone] = useState<string | null>(null);
  const [sessionName, setSessionName] = useState('');
  const [countdown, setCountdown] = useState(40);
  const eventSourceRef = useRef<EventSource | null>(null);
  const sessionIdRef = useRef<string | null>(null);
  const sessionNameRef = useRef('');
  const requestInProgress = useRef(false);

  const fetchSession = useCallback(async (create = false) => {
    if (requestInProgress.current) return;
    const sessionId = sessionIdRef.current;
    if (!sessionId && !create) return;
    requestInProgress.current = true;
    try {
      setLoading(true);
      const url = sessionId
        ? `/api/woocalls/session?sessionId=${encodeURIComponent(sessionId)}`
        : '/api/woocalls/session';
      const res = create
        ? await fetch('/api/woocalls/session', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(sessionId
              ? { action: 'pair', sessionId }
              : { action: 'start_session', name: sessionNameRef.current.trim() }),
          })
        : await fetch(url, { cache: 'no-store' });
      if (!res.ok) {
        setStatus(res.status >= 502 ? 'offline' : 'error');
        return;
      }
      const data = await res.json();
      if (data.sessionId) sessionIdRef.current = data.sessionId;

      if (data.status === 'connected' && data.phone) {
        setStatus('connected');
        setPhone(data.phone);
        onConnected?.(data.phone);
        return;
      }

      if (data.qrCode) {
        setQrCode(data.qrCode);
        setStatus('scan_qr');
        setCountdown(40);
        return;
      }

      setStatus('loading');
    } catch {
      setStatus('error');
    } finally {
      requestInProgress.current = false;
      setLoading(false);
    }
  }, [onConnected]);

  // Handle modal open/close & real-time SSE listener
  useEffect(() => {
    if (!open) {
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
        eventSourceRef.current = null;
      }
      setQrCode(null);
      setStatus('idle');
      return;
    }

    // Initial check
    sessionIdRef.current = targetSessionId ?? null;
    const initialName = targetSessionName ?? '';
    sessionNameRef.current = initialName;
    setSessionName(initialName);
    if (targetSessionId) {
      void fetchSession(true);
    } else {
      setStatus('idle');
    }

    // Subscribe to SSE stream for instantaneous QR & pairing events
    try {
      const es = new EventSource('/api/woocalls/events');
      eventSourceRef.current = es;

      es.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data);
          if (payload.sessionId !== sessionIdRef.current) return;
          if (payload.type === 'session-qr' && payload.qr) {
            // Trigger quick refresh of session route to get formatted dataUrl
            fetchSession(false);
          } else if (payload.type === 'auth-state') {
            if (payload.paired) {
              fetchSession(false);
            }
          }
        } catch { }
      };

      es.onerror = () => {
        // Fallback to polling is automatically active
      };
    } catch { }

    return () => {
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
        eventSourceRef.current = null;
      }
    };
  }, [open, fetchSession, targetSessionId, targetSessionName]);

  // Polling while waiting for user to scan QR code OR while generating
  useEffect(() => {
    if (!open || (status !== 'scan_qr' && status !== 'loading' && status !== 'idle')) return;

    const interval = setInterval(async () => {
      try {
        const id = sessionIdRef.current;
        if (!id) return;
        const res = await fetch(`/api/woocalls/session?sessionId=${encodeURIComponent(id)}`, { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          if (data.status === 'connected' && data.phone) {
            setStatus('connected');
            setPhone(data.phone);
            toast.success('WhatsApp de voz conectado com sucesso!');
            onConnected?.(data.phone);
            clearInterval(interval);
          } else if (data.qrCode) {
            if (data.qrCode !== qrCode) {
              setQrCode(data.qrCode);
            }
            if (status !== 'scan_qr') {
              setStatus('scan_qr');
              setCountdown(40);
            }
          }
        }
      } catch { }
    }, 2000);

    return () => clearInterval(interval);
  }, [open, status, qrCode, onConnected]);

  // Countdown timer for QR refresh
  useEffect(() => {
    if (status !== 'scan_qr') return;
    const timer = setInterval(() => {
      setCountdown((c) => {
        if (c <= 1) {
          fetchSession(true);
          return 40;
        }
        return c - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [status, fetchSession]);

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
                Conectar WhatsApp para Chamadas
              </DialogTitle>
              <DialogDescription className="text-xs">
                {targetSessionName || 'Motor WaCalls WebRTC'}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="py-2">
          {status === 'error' && (
            <p role="alert" className="text-sm text-destructive">
              Não foi possível acessar a linha de voz. Verifique suas permissões ou atualize a lista de linhas.
            </p>
          )}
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
                onClick={() => fetchSession(true)}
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
                  Aparelho Conectado para Voz
                </h4>
                <p className="font-mono text-sm text-emerald-600 dark:text-emerald-400 font-bold mt-1">
                  {phone || 'Número Ativo'}
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  Sua linha está pronta para efetuar e receber chamadas via WebRTC.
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

          {(status === 'scan_qr' || status === 'loading' || status === 'idle') && (
            <div className="flex flex-col items-center justify-center space-y-4 pt-2">
              {!sessionIdRef.current && (
                <div className="w-full space-y-1.5">
                  <label htmlFor="woocalls-session-name" className="text-xs font-medium text-foreground">
                    Nome da linha
                  </label>
                  <Input
                    id="woocalls-session-name"
                    value={sessionName}
                    onChange={(event) => {
                      sessionNameRef.current = event.target.value;
                      setSessionName(event.target.value);
                    }}
                    placeholder="Ex.: Comercial, Suporte ou Vendas"
                    maxLength={80}
                    disabled={loading || status === 'loading'}
                    autoFocus
                  />
                  <p className="text-[11px] text-muted-foreground">
                    Você poderá criar várias linhas, cada uma com seu próprio QR Code.
                  </p>
                </div>
              )}
              {(loading || status === 'loading') && !qrCode ? (
                <div className="flex h-56 w-56 flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-muted/20">
                  <Loader2 className="h-8 w-8 animate-spin text-emerald-500 mb-2" />
                  <span className="text-xs font-medium text-foreground">Gerando QR Code...</span>
                  <span className="text-[11px] text-muted-foreground mt-1">Aguardando motor WaCalls</span>
                </div>
              ) : qrCode ? (
                <div className="flex flex-col items-center space-y-2">
                  <div className="rounded-2xl border-2 border-emerald-500/30 bg-white p-3 shadow-lg">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={qrCode} alt="QR Code WhatsApp" className="h-52 w-52 object-contain" />
                  </div>
                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <RefreshCw className="h-3 w-3 text-emerald-500 animate-spin" />
                    <span>Atualiza automaticamente em <strong>{countdown}s</strong></span>
                  </div>
                </div>
              ) : (
                <div className="flex h-56 w-56 flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-muted/20 p-4 text-center">
                  <QrCode className="h-10 w-10 text-muted-foreground mb-2" />
                  <p className="text-xs text-muted-foreground">
                    Clique abaixo para solicitar o QR Code ao motor WaCalls.
                  </p>
                  <Button
                    size="sm"
                    onClick={() => fetchSession(true)}
                    disabled={!sessionName.trim() || loading}
                    className="mt-3 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
                  >
                    Gerar QR Code
                  </Button>
                </div>
              )}

              <div className="w-full rounded-lg bg-muted/40 p-3 space-y-1.5 text-left text-xs text-muted-foreground">
                <div className="flex items-center gap-1.5 font-medium text-foreground">
                  <Smartphone className="h-3.5 w-3.5 text-emerald-500" />
                  <span>Como escanear:</span>
                </div>
                <p>1. Abra o WhatsApp no seu smartphone.</p>
                <p>2. Toque em <strong>Aparelhos conectados</strong> &gt; <strong>Conectar aparelho</strong>.</p>
                <p>3. Aponte a câmera para o QR Code acima.</p>
              </div>

              <div className="w-full flex items-center justify-between text-[11px] text-muted-foreground pt-1">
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
