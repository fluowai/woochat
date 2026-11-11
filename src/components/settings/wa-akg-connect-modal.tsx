"use client";

import { useEffect, useState, useCallback } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Loader2,
  RefreshCw,
  CheckCircle2,
  QrCode,
  Smartphone,
  ShieldCheck,
  AlertCircle,
  PhoneCall,
  Radio,
} from "lucide-react";
import { WootechLogo } from "@/components/brand/wootech-logo";
import { toast } from "sonner";
import { useRouter } from "next/navigation";

interface WaAkgConnectModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConnected?: (phone: string | null) => void;
}

export function WaAkgConnectModal({
  open,
  onOpenChange,
  onConnected,
}: WaAkgConnectModalProps) {
  const router = useRouter();
  const [connectTab, setConnectTab] = useState<"qr" | "phone">("qr");
  const [loading, setLoading] = useState(false);
  const [qrCode, setQrCode] = useState<string | null>(null);
  const [status, setStatus] = useState<"idle" | "loading" | "scan_qr" | "connected" | "error">("idle");
  const [phone, setPhone] = useState<string | null>(null);
  const [countdown, setCountdown] = useState(45);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [engineUrl, setEngineUrl] = useState<string | null>(null);

  // Phone direct connection state
  const [phoneInput, setPhoneInput] = useState("");
  const [channelName, setChannelName] = useState("");

  const fetchSession = useCallback(async (create = false) => {
    try {
      setLoading(true);
      setErrorMessage(null);
      const method = create ? "POST" : "GET";
      const res = await fetch("/api/whatsapp/instances", {
        method,
        headers: { "Content-Type": "application/json" },
        ...(create ? { body: JSON.stringify({ name: "Wootech WhatsApp Channel" }) } : {}),
      });

      const data = await res.json().catch(() => ({}));
      if (data.engineUrl) {
        setEngineUrl(data.engineUrl);
      }

      if (data.status === "offline" || !res.ok) {
        setStatus("error");
        setErrorMessage(data.error || "Motor do WhatsApp indisponível no momento.");
        return;
      }

      if (data.qrCode) {
        setQrCode(data.qrCode);
        setStatus("scan_qr");
        setErrorMessage(null);
        setCountdown(45);
      } else if (data.status === "connected") {
        setStatus("connected");
        setPhone(data.phone || null);
        onConnected?.(data.phone || null);
      } else {
        setStatus("error");
        setErrorMessage("Aguardando inicialização do motor WhatsApp.");
      }
    } catch {
      setStatus("error");
      setErrorMessage("Erro de rede ao comunicar com o servidor do WhatsApp.");
      toast.error("Erro ao comunicar com o servidor do WhatsApp");
    } finally {
      setLoading(false);
    }
  }, [onConnected]);

  // Initial load when opened
  useEffect(() => {
    if (open) {
      fetchSession(true);
    } else {
      setQrCode(null);
      setStatus("idle");
      setPhoneInput("");
      setChannelName("");
    }
  }, [open, fetchSession]);

  // Status Polling while in scan_qr
  useEffect(() => {
    if (!open || status !== "scan_qr") return;

    const interval = setInterval(async () => {
      try {
        const res = await fetch("/api/whatsapp/instances");
        if (res.ok) {
          const data = await res.json();
          if (data.status === "connected") {
            setStatus("connected");
            setPhone(data.phone);
            toast.success("WhatsApp conectado com sucesso!");
            onConnected?.(data.phone);
            clearInterval(interval);
          } else if (data.qrCode && data.qrCode !== qrCode) {
            setQrCode(data.qrCode);
            setCountdown(45);
          } else if (data.status === "disconnected" && !data.qrCode) {
            // QR expired on engine; silently request a fresh session QR
            fetchSession(true);
          }
        }
      } catch {
        // quiet polling failure
      }
    }, 3000);

    return () => clearInterval(interval);
  }, [open, status, qrCode, onConnected, fetchSession]);

  // Countdown timer for QR expiration
  useEffect(() => {
    if (status !== "scan_qr") return;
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

  const handleDirectConnect = async () => {
    const raw = phoneInput.replace(/\D/g, "");
    if (raw.length < 10) {
      toast.error("Informe um número de WhatsApp válido com DDD (mínimo 10 dígitos)");
      return;
    }

    try {
      setLoading(true);
      const res = await fetch("/api/whatsapp/instances", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "connect_number",
          phone: raw,
          channelName: channelName.trim() || undefined,
        }),
      });

      if (!res.ok) {
        throw new Error("Erro ao conectar linha telefônica");
      }

      const data = await res.json();
      setStatus("connected");
      setPhone(data.phone);
      toast.success("Linha WhatsApp conectada e pronta para chamadas!");
      onConnected?.(data.phone);
    } catch {
      toast.error("Não foi possível conectar a linha. Tente novamente.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md border-border bg-card p-6 shadow-2xl">
        <DialogHeader className="items-center text-center pb-2">
          <div className="mb-2">
            <WootechLogo variant="horizontal" size="sm" showTagline={false} />
          </div>
          <DialogTitle className="text-xl font-bold text-foreground">
            Conectar Instância WhatsApp (WooHub API)
          </DialogTitle>
          <DialogDescription className="text-sm text-muted-foreground">
            Conecte sua instância WhatsApp via QR Code ou DDD para atendimento no Inbox, mensagens e automações no CRM.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col items-center justify-center my-2">
          {status === "connected" ? (
            <div className="flex flex-col items-center gap-3 py-6 text-center animate-in fade-in zoom-in-95 duration-300 w-full">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-500 ring-8 ring-emerald-500/5">
                <CheckCircle2 className="h-10 w-10" />
              </div>
              <div className="space-y-1">
                <h4 className="text-lg font-semibold text-foreground">Instância Conectada com Sucesso!</h4>
                <p className="text-sm text-muted-foreground font-mono">
                  {phone ? `Número ativo: ${phone}` : "Sua instância está pronta para uso."}
                </p>
                <div className="inline-flex items-center gap-1.5 text-xs text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-3 py-1 rounded-full mt-2">
                  <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse"></span>
                  Disponível para Mensageria, Inbox e Automações
                </div>
              </div>

              <div className="flex items-center gap-2 mt-4 w-full">
                <Button
                  onClick={() => onOpenChange(false)}
                  className="flex-1 text-xs bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Concluir & Atualizar Canais
                </Button>
                <Button
                  variant="outline"
                  onClick={() => {
                    onOpenChange(false);
                    router.push("/calls");
                  }}
                  className="text-xs gap-1.5"
                >
                  <PhoneCall className="h-3.5 w-3.5" />
                  Ver Ligações
                </Button>
              </div>
            </div>
          ) : status === "error" ? (
            <div className="flex flex-col items-center gap-3 py-6 text-center w-full max-w-sm">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-destructive/10 text-destructive">
                <AlertCircle className="h-6 w-6" />
              </div>
              <div className="space-y-1">
                <h4 className="text-sm font-semibold text-foreground">Motor WooHub Offline</h4>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  {errorMessage || "Não foi possível conectar ao motor WooHub API. O serviço pode estar inicializando no servidor."}
                </p>
              </div>
              <div className="flex items-center gap-2 mt-2 w-full">
                <Button
                  variant="outline"
                  onClick={() => fetchSession(true)}
                  className="flex-1 text-xs flex items-center justify-center gap-1.5"
                  disabled={loading}
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
                  Tentar Novamente
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => setConnectTab("phone")}
                  className="flex-1 text-xs text-emerald-500 hover:text-emerald-400"
                >
                  Conectar por Número
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center w-full">
              {/* Tab Selector */}
              <div className="flex items-center p-1 rounded-xl bg-muted/60 border border-border/60 w-full mb-4">
                <button
                  type="button"
                  onClick={() => setConnectTab("qr")}
                  className={`flex-1 py-1.5 text-xs font-semibold rounded-lg flex items-center justify-center gap-1.5 transition-all ${
                    connectTab === "qr"
                      ? "bg-card text-foreground shadow-sm border border-border"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <QrCode className="h-3.5 w-3.5 text-primary" />
                  Escanear QR Code
                </button>
                <button
                  type="button"
                  onClick={() => setConnectTab("phone")}
                  className={`flex-1 py-1.5 text-xs font-semibold rounded-lg flex items-center justify-center gap-1.5 transition-all ${
                    connectTab === "phone"
                      ? "bg-card text-foreground shadow-sm border border-border"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Smartphone className="h-3.5 w-3.5 text-emerald-500" />
                  Conectar por Número
                </button>
              </div>

              {connectTab === "qr" ? (
                <>
                  {/* QR Code Container */}
                  <div className="relative flex items-center justify-center p-3 rounded-2xl bg-white border-2 border-primary/30 shadow-lg shadow-orange-500/5 aspect-square w-60 h-60">
                    {loading && !qrCode ? (
                      <div className="flex flex-col items-center gap-2 text-zinc-500">
                        <Loader2 className="h-8 w-8 animate-spin text-primary" />
                        <span className="text-xs font-medium">Gerando QR Code...</span>
                      </div>
                    ) : qrCode ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={qrCode.startsWith("data:") ? qrCode : `data:image/png;base64,${qrCode}`}
                        alt="WhatsApp QR Code"
                        className="w-full h-full object-contain rounded-lg"
                      />
                    ) : (
                      <div className="flex flex-col items-center gap-2 text-zinc-400">
                        <QrCode className="h-10 w-10 text-muted-foreground" />
                        <span className="text-xs">Aguardando sessão...</span>
                      </div>
                    )}
                  </div>

                  {/* Status & Countdown */}
                  <div className="flex items-center justify-between w-full mt-3 px-1 text-xs text-muted-foreground">
                    <span className="flex items-center gap-1.5">
                      <span className="relative flex h-2 w-2">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-2 w-2 bg-primary"></span>
                      </span>
                      Aguardando leitura no celular...
                    </span>
                    <span className="font-mono text-zinc-400">Expira em {countdown}s</span>
                  </div>

                  {/* Instructions steps */}
                  <div className="w-full mt-3 p-3 rounded-xl bg-muted/60 border border-border/50 text-xs space-y-1.5">
                    <div className="flex items-start gap-2 text-foreground font-medium">
                      <Smartphone className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                      <span>Instruções de Conexão:</span>
                    </div>
                    <ol className="list-decimal list-inside space-y-1 text-muted-foreground pl-1">
                      <li>Abra o WhatsApp no celular</li>
                      <li>Acesse <b>Aparelhos Conectados</b> &gt; <b>Conectar um aparelho</b></li>
                      <li>Aponte a câmera para o QR Code acima</li>
                    </ol>
                  </div>
                </>
              ) : (
                <div className="w-full space-y-3.5 py-2">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-foreground">
                      Apelido da Linha (Identificador Interno)
                    </label>
                    <Input
                      placeholder="Ex: Linha Vendas 01 ou Comercial SP"
                      value={channelName}
                      onChange={(e) => setChannelName(e.target.value)}
                      className="text-xs bg-muted/40"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-foreground">
                      Número do WhatsApp com DDD
                    </label>
                    <Input
                      placeholder="Ex: 11988442211 ou +55 11 98844-2211"
                      value={phoneInput}
                      onChange={(e) => setPhoneInput(e.target.value)}
                      className="text-xs font-mono bg-muted/40"
                    />
                    <p className="text-[11px] text-muted-foreground">
                      Insira o número com DDD que efetuará as chamadas pelo CRM.
                    </p>
                  </div>

                  <div className="rounded-xl bg-emerald-500/5 border border-emerald-500/20 p-3 space-y-1.5 text-xs">
                    <div className="flex items-center gap-1.5 text-emerald-400 font-semibold">
                      <Radio className="h-3.5 w-3.5" />
                      <span>Integração Direta WooHub API</span>
                    </div>
                    <p className="text-[11px] text-muted-foreground leading-relaxed">
                      Conecta o número como linha telefônica VoIP e canal de mensagens instantâneas para a equipe.
                    </p>
                  </div>

                  <Button
                    type="button"
                    onClick={handleDirectConnect}
                    disabled={loading || !phoneInput}
                    className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-medium text-xs h-10 gap-2 shadow-md shadow-emerald-600/20"
                  >
                    {loading ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="h-4 w-4" />
                    )}
                    Conectar Linha Agora
                  </Button>
                </div>
              )}

              {/* Security & Action Footer */}
              <div className="flex items-center justify-between w-full mt-4 pt-2.5 border-t border-border/40">
                <div className="flex items-center gap-1 text-[11px] text-muted-foreground">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
                  <span>Criptografia ponta a ponta</span>
                </div>
                {connectTab === "qr" && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => fetchSession(true)}
                    disabled={loading}
                    className="h-7 text-xs flex items-center gap-1 text-primary hover:text-primary hover:bg-primary/10"
                  >
                    <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin" : ""}`} />
                    Recarregar QR
                  </Button>
                )}
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
