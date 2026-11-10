"use client";

import { useState } from "react";
import { useTelephony } from "@/lib/telephony/telephony-context";
import {
  ArrowRightLeft,
  ChevronDown,
  ChevronUp,
  Delete,
  Mic,
  MicOff,
  Pause,
  Phone,
  PhoneCall,
  PhoneForwarded,
  PhoneIncoming,
  PhoneOff,
  Play,
  Radio,
  Volume2,
  X,
  Disc,
} from "lucide-react";
import { toast } from "sonner";

export function SoftphoneDock() {
  const {
    activeCall,
    isOpen,
    isMinimized,
    capabilities,
    closeSoftphone,
    toggleMinimize,
    makeCall,
    answerCall,
    hangupCall,
    toggleMute,
    toggleHold,
    transferCall,
  } = useTelephony();

  const [dialNumber, setDialNumber] = useState("");
  const [provider, setProvider] = useState<"sip" | "wacalls">("sip");
  const [transferTarget, setTransferTarget] = useState("");
  const [showTransferInput, setShowTransferInput] = useState(false);

  if (!isOpen) return null;

  const handleDigit = (digit: string) => {
    setDialNumber((prev) => prev + digit);
  };

  const handleBackspace = () => {
    setDialNumber((prev) => prev.slice(0, -1));
  };

  const handleCall = () => {
    if (!dialNumber) {
      toast.error("Digite o número para discar.");
      return;
    }
    makeCall(dialNumber, provider);
  };

  const formatDuration = (seconds: number) => {
    const m = Math.floor(seconds / 60).toString().padStart(2, "0");
    const s = (seconds % 60).toString().padStart(2, "0");
    return `${m}:${s}`;
  };

  // Se minimizado, mostra apenas uma pílula compacta no canto inferior
  if (isMinimized) {
    return (
      <div className="fixed bottom-4 right-4 z-50 flex items-center gap-3 rounded-full border border-border bg-card px-4 py-2.5 shadow-2xl backdrop-blur-md">
        <div className="flex items-center gap-2">
          {activeCall ? (
            <>
              <span className="relative flex h-3 w-3">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500"></span>
              </span>
              <span className="text-xs font-semibold text-foreground">
                Em chamada: {formatDuration(activeCall.durationSeconds)}
              </span>
            </>
          ) : (
            <>
              <Phone className="h-4 w-4 text-primary" />
              <span className="text-xs font-semibold text-foreground">Softphone Pronto</span>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={toggleMinimize}
          className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
          title="Expandir"
        >
          <ChevronUp className="h-4 w-4" />
        </button>
      </div>
    );
  }

  return (
    <div className="fixed bottom-4 right-4 z-50 w-80 rounded-2xl border border-border bg-card shadow-2xl overflow-hidden animate-in slide-in-from-bottom-5">
      {/* Dock Header */}
      <div className="flex items-center justify-between border-b border-border bg-muted/40 px-4 py-2.5">
        <div className="flex items-center gap-2">
          <div className="flex h-6 w-6 items-center justify-center rounded bg-primary text-primary-foreground">
            <Phone className="h-3.5 w-3.5" />
          </div>
          <span className="text-xs font-bold text-foreground">Softphone Wootech</span>
          <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[9px] font-semibold text-primary uppercase">
            {activeCall ? activeCall.provider : provider}
          </span>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={toggleMinimize}
            className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
            title="Minimizar"
          >
            <ChevronDown className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={closeSoftphone}
            className="rounded p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
            title="Fechar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Chamada Ativa em Curso */}
      {activeCall ? (
        <div className="p-5 space-y-4">
          <div className="text-center space-y-1">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">
              <Disc className="h-3.5 w-3.5 animate-spin" />
              {activeCall.status === "ringing" && "Chamando..."}
              {activeCall.status === "answered" && "Chamada Conectada"}
              {activeCall.status === "held" && "Em Espera (Hold)"}
              {activeCall.status === "ended" && "Encerrada"}
            </div>

            <h3 className="text-base font-bold text-foreground mt-2">
              {activeCall.contactName || activeCall.number}
            </h3>
            {activeCall.contactName && (
              <p className="text-xs font-mono text-muted-foreground">{activeCall.number}</p>
            )}

            <div className="mt-1 font-mono text-2xl font-bold tracking-tight text-primary">
              {formatDuration(activeCall.durationSeconds)}
            </div>
            <div className="text-[10px] text-muted-foreground flex items-center justify-center gap-1">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              Gravação ativa (LGPD Compliance)
            </div>
          </div>

          {/* Transfer Target Input */}
          {showTransferInput && (
            <div className="rounded-lg border border-border p-3 bg-muted/20 space-y-2">
              <label className="text-[11px] font-semibold text-foreground">
                Transferir para o ramal:
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Ex: 102"
                  value={transferTarget}
                  onChange={(e) => setTransferTarget(e.target.value)}
                  className="w-full rounded border border-border bg-background px-2.5 py-1 text-xs text-foreground focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (transferTarget) transferCall(transferTarget);
                    setShowTransferInput(false);
                  }}
                  className="rounded bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground"
                >
                  Ok
                </button>
              </div>
            </div>
          )}

          {/* Action Buttons */}
          <div className="grid grid-cols-4 gap-2 pt-2 border-t border-border">
            <button
              type="button"
              onClick={toggleMute}
              className={`flex flex-col items-center justify-center rounded-xl p-2.5 text-xs transition-colors ${
                activeCall.isMuted
                  ? "bg-destructive/10 text-destructive font-bold"
                  : "bg-muted text-muted-foreground hover:text-foreground"
              }`}
              title="Mudo"
            >
              {activeCall.isMuted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              <span className="text-[10px] mt-1">Mudo</span>
            </button>

            <button
              type="button"
              disabled={!capabilities.canHold}
              onClick={toggleHold}
              className={`flex flex-col items-center justify-center rounded-xl p-2.5 text-xs transition-colors disabled:opacity-40 ${
                activeCall.isHeld
                  ? "bg-amber-500/10 text-amber-600 font-bold"
                  : "bg-muted text-muted-foreground hover:text-foreground"
              }`}
              title="Espera"
            >
              {activeCall.isHeld ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
              <span className="text-[10px] mt-1">Espera</span>
            </button>

            <button
              type="button"
              disabled={!capabilities.canTransfer}
              onClick={() => setShowTransferInput((prev) => !prev)}
              className="flex flex-col items-center justify-center rounded-xl bg-muted p-2.5 text-xs text-muted-foreground hover:text-foreground disabled:opacity-40"
              title="Transferir"
            >
              <ArrowRightLeft className="h-4 w-4" />
              <span className="text-[10px] mt-1">Transferir</span>
            </button>

            <button
              type="button"
              onClick={hangupCall}
              className="flex flex-col items-center justify-center rounded-xl bg-destructive p-2.5 text-xs font-bold text-destructive-foreground hover:bg-destructive/90 shadow"
              title="Encerrar Ligação"
            >
              <PhoneOff className="h-4 w-4" />
              <span className="text-[10px] mt-1">Desligar</span>
            </button>
          </div>
        </div>
      ) : (
        /* Modo Teclado e Discagem Manual */
        <div className="p-4 space-y-3">
          {/* Channel Selector */}
          <div className="flex rounded-lg border border-border p-1 bg-muted/30 text-xs">
            <button
              type="button"
              onClick={() => setProvider("sip")}
              className={`flex-1 rounded-md py-1 font-semibold transition-colors ${
                provider === "sip"
                  ? "bg-card text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Tronco SIP
            </button>
            <button
              type="button"
              onClick={() => setProvider("wacalls")}
              className={`flex-1 rounded-md py-1 font-semibold transition-colors ${
                provider === "wacalls"
                  ? "bg-card text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              WhatsApp Voice
            </button>
          </div>

          {/* Number Display */}
          <div className="flex items-center justify-between rounded-lg border border-border bg-background px-3 py-2">
            <input
              type="text"
              placeholder="Digite o número ou ramal..."
              value={dialNumber}
              onChange={(e) => setDialNumber(e.target.value)}
              className="w-full bg-transparent font-mono text-sm font-semibold text-foreground focus:outline-none"
            />
            {dialNumber && (
              <button
                type="button"
                onClick={handleBackspace}
                className="text-muted-foreground hover:text-foreground"
              >
                <Delete className="h-4 w-4" />
              </button>
            )}
          </div>

          {/* Keypad */}
          <div className="grid grid-cols-3 gap-2 pt-1">
            {["1", "2", "3", "4", "5", "6", "7", "8", "9", "*", "0", "#"].map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => handleDigit(key)}
                className="h-10 rounded-xl border border-border/80 bg-background font-mono text-sm font-bold text-foreground hover:bg-muted active:scale-95 transition"
              >
                {key}
              </button>
            ))}
          </div>

          {/* Call Trigger */}
          <button
            type="button"
            onClick={handleCall}
            className="w-full flex items-center justify-center gap-2 rounded-xl bg-emerald-600 py-2.5 text-sm font-bold text-white shadow hover:bg-emerald-700 transition"
          >
            <Phone className="h-4 w-4" />
            Ligar Agora
          </button>
        </div>
      )}
    </div>
  );
}
