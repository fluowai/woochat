"use client";

import { useEffect, useState } from "react";
import {
  WaCallsManager,
  type ActiveCall,
} from "@/lib/calls/wacalls-client";
import { Button } from "@/components/ui/button";
import {
  Mic,
  MicOff,
  PhoneOff,
  Pause,
  Play,
  Volume2,
  ShieldCheck,
  User,
} from "lucide-react";
import { WootechMark } from "@/components/brand/wootech-logo";

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
}

export function SoftphoneDrawer() {
  const [call, setCall] = useState<ActiveCall | null>(null);

  useEffect(() => {
    const manager = WaCallsManager.getInstance();
    const unsubscribe = manager.subscribe(setCall);
    return unsubscribe;
  }, []);

  if (!call) return null;

  const manager = WaCallsManager.getInstance();

  return (
    <div className="fixed bottom-20 sm:bottom-6 left-4 right-4 sm:left-auto sm:right-6 sm:w-80 z-50 flex flex-col items-center rounded-2xl border-2 border-primary/40 bg-zinc-950/95 text-white p-5 shadow-2xl backdrop-blur-xl animate-in slide-in-from-bottom-5 duration-300 ring-1 ring-primary/20">
      {/* Header with Wootech Mark */}
      <div className="flex items-center justify-between w-full border-b border-zinc-800 pb-3 mb-4">
        <div className="flex items-center gap-2">
          <div className="h-5 w-6">
            <WootechMark />
          </div>
          <span className="text-xs font-black tracking-wider uppercase text-zinc-300">
            Wootech <span className="text-primary font-bold">Phone</span>
          </span>
        </div>
        <div className="flex items-center gap-1 text-[10px] text-emerald-400 font-medium">
          <ShieldCheck className="h-3 w-3" />
          <span>Voz Segura</span>
        </div>
      </div>

      {/* Avatar & Contact info */}
      <div className="flex flex-col items-center text-center space-y-1 mb-4">
        <div className="relative flex h-16 w-16 items-center justify-center rounded-full bg-zinc-800 text-zinc-300 ring-4 ring-primary/20">
          <User className="h-8 w-8" />
          {call.state === "connected" && (
            <span className="absolute bottom-0 right-0 flex h-4 w-4 items-center justify-center rounded-full bg-emerald-500 ring-2 ring-zinc-950">
              <Volume2 className="h-2.5 w-2.5 text-black" />
            </span>
          )}
        </div>
        <h4 className="text-base font-bold text-zinc-100 mt-2 truncate max-w-[240px]">
          {call.contactName}
        </h4>
        <p className="text-xs text-zinc-400 font-mono">{call.phone}</p>
        {call.fromPhone && (
          <span className="inline-flex items-center gap-1 text-[10px] text-emerald-400/90 font-mono bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20 mt-1">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400"></span>
            Linha: {call.fromPhone}
          </span>
        )}
      </div>

      {/* State & Timer Visualizer */}
      <div className="flex flex-col items-center justify-center w-full py-2 mb-4 rounded-xl bg-zinc-900/60 border border-zinc-800">
        <span className="text-xs font-medium text-primary uppercase tracking-wider mb-0.5">
          {call.state === "calling"
            ? "Conectando..."
            : call.state === "ringing"
            ? "Chamando cliente..."
            : call.state === "connected"
            ? (call.isOnHold ? "Chamada em Espera" : "Em Atendimento")
            : call.state === "ended"
            ? "Chamada Finalizada"
            : "Erro na Chamada"}
        </span>

        {call.state === "connected" && (
          <div className="flex items-center gap-2">
            <span className="text-lg font-mono font-bold text-zinc-100">
              {formatDuration(call.durationSeconds)}
            </span>
            {/* Visualizer audio bars */}
            <div className="flex items-center gap-0.5 h-3">
              <span className="w-1 bg-primary rounded-full animate-[pulse_0.6s_ease-in-out_infinite] h-2"></span>
              <span className="w-1 bg-primary rounded-full animate-[pulse_0.8s_ease-in-out_infinite] h-3"></span>
              <span className="w-1 bg-primary rounded-full animate-[pulse_0.5s_ease-in-out_infinite] h-1.5"></span>
              <span className="w-1 bg-primary rounded-full animate-[pulse_0.7s_ease-in-out_infinite] h-2.5"></span>
            </div>
          </div>
        )}
      </div>

      {/* Control Buttons */}
      <div className="flex items-center justify-center gap-4 w-full pt-1">
        {/* Mute button */}
        <Button
          type="button"
          size="icon"
          variant="outline"
          onClick={() => manager.toggleMute()}
          disabled={call.state !== "connected"}
          className={`h-11 w-11 rounded-full border-zinc-700 ${
            call.isMuted
              ? "bg-amber-500/20 text-amber-400 border-amber-500/40"
              : "bg-zinc-800 text-zinc-200 hover:bg-zinc-700"
          }`}
          title={call.isMuted ? "Ativar microfone" : "Silenciar microfone"}
        >
          {call.isMuted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
        </Button>

        {/* End Call Button */}
        <Button
          type="button"
          size="icon"
          onClick={() => manager.endCall()}
          className="h-14 w-14 rounded-full bg-red-600 hover:bg-red-700 text-white shadow-lg shadow-red-600/30 hover:scale-105 transition-transform"
          title="Encerrar ligação"
        >
          <PhoneOff className="h-6 w-6" />
        </Button>

        {/* Hold Button */}
        <Button
          type="button"
          size="icon"
          variant="outline"
          onClick={() => manager.toggleHold()}
          disabled={call.state !== "connected"}
          className={`h-11 w-11 rounded-full border-zinc-700 ${
            call.isOnHold
              ? "bg-primary/20 text-primary border-primary/40"
              : "bg-zinc-800 text-zinc-200 hover:bg-zinc-700"
          }`}
          title={call.isOnHold ? "Retomar chamada" : "Colocar em espera"}
        >
          {call.isOnHold ? <Play className="h-5 w-5 fill-current" /> : <Pause className="h-5 w-5" />}
        </Button>
      </div>
    </div>
  );
}
