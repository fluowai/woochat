"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import type {
  ActiveCall,
  CallStatus,
  TelephonyCapabilities,
  TelephonyProviderType,
} from "./types";
import { toast } from "sonner";

interface TelephonyContextType {
  activeCall: ActiveCall | null;
  isOpen: boolean;
  isMinimized: boolean;
  capabilities: TelephonyCapabilities;
  openSoftphone: (initialNumber?: string) => void;
  closeSoftphone: () => void;
  toggleMinimize: () => void;
  makeCall: (number: string, provider?: TelephonyProviderType, name?: string) => void;
  answerCall: () => void;
  hangupCall: () => void;
  toggleMute: () => void;
  toggleHold: () => void;
  transferCall: (targetExtension: string) => void;
}

const TelephonyContext = createContext<TelephonyContextType | null>(null);

export function TelephonyProvider({ children }: { children: React.ReactNode }) {
  const [activeCall, setActiveCall] = useState<ActiveCall | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);

  // Capacidades baseadas no provedor da chamada
  const capabilities: TelephonyCapabilities = {
    canCall: true,
    canHold: activeCall?.provider === "sip",
    canTransfer: activeCall?.provider === "sip",
    canConference: activeCall?.provider === "sip",
    canRecord: true,
    canStreamAudio: true,
  };

  // Timer de duração da chamada quando atendida
  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (activeCall && activeCall.status === "answered") {
      interval = setInterval(() => {
        setActiveCall((prev) =>
          prev ? { ...prev, durationSeconds: prev.durationSeconds + 1 } : null
        );
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [activeCall?.status]);

  const openSoftphone = (initialNumber?: string) => {
    setIsOpen(true);
    setIsMinimized(false);
    if (initialNumber && !activeCall) {
      makeCall(initialNumber);
    }
  };

  const closeSoftphone = () => {
    if (activeCall && activeCall.status !== "ended" && activeCall.status !== "idle") {
      if (!confirm("Existe uma chamada ativa. Deseja encerrar a chamada e fechar o softphone?")) {
        return;
      }
      hangupCall();
    }
    setIsOpen(false);
  };

  const toggleMinimize = () => {
    setIsMinimized((prev) => !prev);
  };

  const makeCall = (
    number: string,
    provider: TelephonyProviderType = "sip",
    contactName?: string
  ) => {
    const cleanNumber = number.replace(/\D/g, "");
    if (!cleanNumber) {
      toast.error("Informe um número de telefone válido.");
      return;
    }

    const newCall: ActiveCall = {
      id: `call-${Date.now()}`,
      number,
      contactName,
      direction: "outbound",
      provider,
      status: "ringing",
      startedAt: new Date(),
      durationSeconds: 0,
      isMuted: false,
      isHeld: false,
      recordingEnabled: true,
    };

    setActiveCall(newCall);
    setIsOpen(true);
    setIsMinimized(false);
    toast.info(`Discando para ${contactName || number} via ${provider.toUpperCase()}...`);

    // Simulação de transição para atendido após 3 segundos
    setTimeout(() => {
      setActiveCall((prev) => {
        if (!prev || prev.status !== "ringing") return prev;
        return {
          ...prev,
          status: "answered",
          answeredAt: new Date(),
        };
      });
      toast.success("Chamada conectada!");
    }, 3000);
  };

  const answerCall = () => {
    if (!activeCall) return;
    setActiveCall((prev) =>
      prev
        ? {
            ...prev,
            status: "answered",
            answeredAt: new Date(),
          }
        : null
    );
    toast.success("Chamada atendida.");
  };

  const hangupCall = () => {
    if (!activeCall) return;
    const duration = activeCall.durationSeconds;
    setActiveCall((prev) => (prev ? { ...prev, status: "ended" } : null));

    setTimeout(() => {
      setActiveCall(null);
    }, 1500);

    toast.info(`Chamada encerrada. Duração: ${Math.floor(duration / 60)}m ${duration % 60}s`);
  };

  const toggleMute = () => {
    setActiveCall((prev) =>
      prev ? { ...prev, isMuted: !prev.isMuted } : null
    );
  };

  const toggleHold = () => {
    if (!capabilities.canHold) {
      toast.warning("Espera não suportada por este canal.");
      return;
    }
    setActiveCall((prev) => {
      if (!prev) return null;
      const nextHold = !prev.isHeld;
      return {
        ...prev,
        isHeld: nextHold,
        status: nextHold ? "held" : "answered",
      };
    });
  };

  const transferCall = (targetExtension: string) => {
    if (!capabilities.canTransfer) {
      toast.warning("Transferência física de áudio não suportada por este canal.");
      return;
    }
    toast.info(`Transferindo chamada para o ramal ${targetExtension}...`);
    setTimeout(() => {
      hangupCall();
      toast.success("Chamada transferida com sucesso.");
    }, 1500);
  };

  return (
    <TelephonyContext.Provider
      value={{
        activeCall,
        isOpen,
        isMinimized,
        capabilities,
        openSoftphone,
        closeSoftphone,
        toggleMinimize,
        makeCall,
        answerCall,
        hangupCall,
        toggleMute,
        toggleHold,
        transferCall,
      }}
    >
      {children}
    </TelephonyContext.Provider>
  );
}

export function useTelephony() {
  const context = useContext(TelephonyContext);
  if (!context) {
    throw new Error("useTelephony must be used within a TelephonyProvider");
  }
  return context;
}
