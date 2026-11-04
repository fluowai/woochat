'use client';

import { useState, useEffect, useCallback } from 'react';
import {
  Phone,
  PhoneOff,
  Mic,
  MicOff,
  Volume2,
  Minimize2,
  Maximize2,
  Activity,
  CheckCircle2,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import type { WhatsAppCall, CallStatus } from '@/lib/whatsapp/calls/types';

export function WhatsAppSoftphone() {
  const [activeCall, setActiveCall] = useState<WhatsAppCall | null>(null);
  const [minimized, setMinimized] = useState(false);
  const [duration, setDuration] = useState(0);
  const [isMuted, setIsMuted] = useState(false);

  // Timer effect for connected calls
  useEffect(() => {
    let interval: NodeJS.Timeout | null = null;
    if (activeCall && activeCall.status === 'in_progress') {
      interval = setInterval(() => {
        setDuration((prev) => prev + 1);
      }, 1000);
    } else {
      setDuration(0);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [activeCall]);

  // Simulate ringing -> connected transition if running in bridge mode
  useEffect(() => {
    if (activeCall && activeCall.status === 'ringing') {
      const ringTimer = setTimeout(() => {
        setActiveCall((prev) => (prev ? { ...prev, status: 'in_progress' } : null));
        toast.success(`Chamada conectada com ${activeCall.contactName}`);
      }, 3500);
      return () => clearTimeout(ringTimer);
    }
  }, [activeCall]);

  // Listen for global custom events to trigger calls from any screen
  useEffect(() => {
    const handleStartCall = (e: CustomEvent<{ phone: string; name?: string }>) => {
      const { phone, name } = e.detail;
      startCall(phone, name || phone);
    };

    window.addEventListener('woodesk:start-call' as any, handleStartCall as EventListener);
    return () => {
      window.removeEventListener('woodesk:start-call' as any, handleStartCall as EventListener);
    };
  }, []);

  const startCall = async (phone: string, name: string) => {
    try {
      setActiveCall({
        id: `call_${Date.now()}`,
        contactName: name,
        contactPhone: phone,
        direction: 'outbound',
        status: 'initiating',
        durationSeconds: 0,
        isMuted: false,
      });
      setMinimized(false);

      const res = await fetch('/api/whatsapp/calls', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'initiate',
          phone,
          contactName: name,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        if (data.call) {
          setActiveCall(data.call);
        }
      }
    } catch (err) {
      toast.error('Erro ao iniciar chamada pelo WhatsApp');
      setActiveCall(null);
    }
  };

  const handleHangup = async () => {
    if (!activeCall) return;
    try {
      await fetch('/api/whatsapp/calls', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'hangup',
          callId: activeCall.id,
        }),
      });
    } catch {
      // quiet fallback
    }

    setActiveCall((prev) => (prev ? { ...prev, status: 'ended' } : null));
    setTimeout(() => {
      setActiveCall(null);
      setDuration(0);
    }, 1500);
  };

  const toggleMute = async () => {
    if (!activeCall) return;
    const nextMute = !isMuted;
    setIsMuted(nextMute);
    try {
      await fetch('/api/whatsapp/calls', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'mute',
          callId: activeCall.id,
          muted: nextMute,
        }),
      });
    } catch {}
  };

  if (!activeCall) return null;

  const formatDuration = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const s = sec % 60;
    return `${mins.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  return (
    <div
      className={`fixed z-50 transition-all duration-300 shadow-2xl rounded-2xl border border-white/10 backdrop-blur-xl bg-slate-950/90 text-white ${
        minimized
          ? 'bottom-6 right-6 w-72 p-3'
          : 'bottom-8 right-8 w-88 p-5 ring-1 ring-emerald-500/30'
      }`}
    >
      {/* Header Bar */}
      <div className="flex items-center justify-between pb-3 border-b border-white/10">
        <div className="flex items-center gap-2">
          <span className="relative flex h-2.5 w-2.5">
            <span
              className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                activeCall.status === 'in_progress' ? 'bg-emerald-400' : 'bg-amber-400'
              }`}
            ></span>
            <span
              className={`relative inline-flex rounded-full h-2.5 w-2.5 ${
                activeCall.status === 'in_progress' ? 'bg-emerald-500' : 'bg-amber-500'
              }`}
            ></span>
          </span>
          <span className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
            WhatsApp Softphone
          </span>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={() => setMinimized(!minimized)}
            className="p-1 rounded text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
          >
            {minimized ? <Maximize2 className="h-4 w-4" /> : <Minimize2 className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Main Content */}
      <div className="mt-4 flex flex-col items-center text-center">
        {/* Contact Info */}
        <div className="h-14 w-14 rounded-full bg-gradient-to-tr from-emerald-600 to-teal-400 flex items-center justify-center font-bold text-lg text-white shadow-lg ring-4 ring-emerald-500/20">
          {activeCall.contactName.charAt(0).toUpperCase()}
        </div>
        <h4 className="mt-3 font-semibold text-base text-slate-100">{activeCall.contactName}</h4>
        <p className="text-xs text-slate-400">{activeCall.contactPhone}</p>

        {/* Call Status & Timer */}
        <div className="mt-3">
          {activeCall.status === 'ringing' && (
            <span className="text-xs text-amber-400 font-medium animate-pulse">
              Chamando WhatsApp...
            </span>
          )}
          {activeCall.status === 'initiating' && (
            <span className="text-xs text-slate-400 font-medium">Iniciando conexão WebRTC...</span>
          )}
          {activeCall.status === 'in_progress' && (
            <div className="flex items-center gap-2">
              <span className="text-xs font-mono font-bold text-emerald-400 bg-emerald-950/60 px-2.5 py-0.5 rounded-full border border-emerald-500/30">
                {formatDuration(duration)}
              </span>
              <span className="flex items-center gap-0.5 text-emerald-400">
                <span className="h-1.5 w-0.5 bg-emerald-400 animate-pulse"></span>
                <span className="h-3 w-0.5 bg-emerald-400 animate-pulse delay-75"></span>
                <span className="h-2 w-0.5 bg-emerald-400 animate-pulse delay-150"></span>
              </span>
            </div>
          )}
          {activeCall.status === 'ended' && (
            <span className="text-xs text-rose-400 font-medium">Chamada finalizada</span>
          )}
        </div>

        {/* Action Controls */}
        <div className="mt-5 flex items-center justify-center gap-4 w-full">
          {/* Mute Button */}
          <Button
            size="icon"
            variant="ghost"
            onClick={toggleMute}
            className={`h-11 w-11 rounded-full transition-all ${
              isMuted
                ? 'bg-amber-500/20 text-amber-400 hover:bg-amber-500/30'
                : 'bg-white/10 text-slate-200 hover:bg-white/20'
            }`}
          >
            {isMuted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
          </Button>

          {/* Hangup Button */}
          <Button
            size="icon"
            onClick={handleHangup}
            className="h-12 w-12 rounded-full bg-rose-600 hover:bg-rose-700 text-white shadow-lg shadow-rose-600/30 transition-transform active:scale-95"
          >
            <PhoneOff className="h-6 w-6" />
          </Button>
        </div>
      </div>
    </div>
  );
}

/**
 * Global helper to trigger a WhatsApp call from anywhere in the app.
 */
export function callWhatsAppContact(phone: string, name?: string) {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('woodesk:start-call', {
        detail: { phone, name },
      })
    );
  }
}
