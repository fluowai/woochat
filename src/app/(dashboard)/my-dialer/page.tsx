"use client";

import { useState } from "react";
import { useTelephony } from "@/lib/telephony/telephony-context";
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Clock,
  FileText,
  Phone,
  PhoneCall,
  PhoneForwarded,
  PhoneOff,
  Radio,
  SkipForward,
  User,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import type { DialerLead } from "@/types";

export default function MyDialerPage() {
  const { makeCall, activeCall } = useTelephony();

  const [currentLead, setCurrentLead] = useState<DialerLead | null>({
    id: "lead-1",
    campaign_id: "camp-1",
    phone: "+55 11 97766-5544",
    name: "Dr. Marcelo Bittencourt",
    custom_data: { empresa: "Hospital São Lucas", cargo: "Diretor Clínico" },
    status: "pending",
    attempts_count: 1,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  });

  const [notes, setNotes] = useState("");
  const [selectedOutcome, setSelectedOutcome] = useState("");

  const script = "Olá Dr. Marcelo, aqui é da Wootech CRM. Estou entrando em contato referente à solicitação de demonstração da plataforma de atendimento e telefonia...";

  const handleStartCall = () => {
    if (!currentLead) return;
    makeCall(currentLead.phone, "sip", currentLead.name || undefined);
  };

  const handleSaveOutcome = (outcome: string) => {
    if (!currentLead) return;
    toast.success(`Desfecho "${outcome}" registrado com sucesso para ${currentLead.name}!`);

    // Próximo lead simulado
    setCurrentLead({
      id: `lead-${Date.now()}`,
      campaign_id: "camp-1",
      phone: "+55 21 98822-1133",
      name: "Fernanda Albuquerque",
      custom_data: { empresa: "Albuquerque Advogados", cargo: "Sócia" },
      status: "pending",
      attempts_count: 0,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });
    setNotes("");
    setSelectedOutcome("");
  };

  const handleSkip = () => {
    toast.info("Lead adiado para o final da fila.");
    setCurrentLead({
      id: `lead-${Date.now()}`,
      campaign_id: "camp-1",
      phone: "+55 31 99911-2244",
      name: "Carlos Eduardo Nogueira",
      custom_data: { empresa: "Logística Express", cargo: "Gerente Operacional" },
      status: "pending",
      attempts_count: 0,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });
  };

  return (
    <div className="flex-1 space-y-6 p-6">
      {/* Header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              Minha Fila de Discagem
            </h1>
            <span className="rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
              Campanha Ativa: Televendas Propostas
            </span>
          </div>
          <p className="text-sm text-muted-foreground mt-0.5">
            Disque para o próximo contato da lista, siga o roteiro e classifique o desfecho.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleSkip}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-2 text-xs font-medium text-foreground hover:bg-muted"
          >
            <SkipForward className="h-4 w-4" /> Pular Lead
          </button>
        </div>
      </div>

      {currentLead ? (
        <div className="grid gap-6 lg:grid-cols-3">
          {/* Ficha do Contato & Ação de Chamada */}
          <div className="lg:col-span-1 rounded-xl border border-border bg-card p-6 shadow-sm space-y-5">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary font-bold text-lg">
                {currentLead.name ? currentLead.name[0] : "L"}
              </div>
              <div>
                <h2 className="text-base font-bold text-foreground">{currentLead.name}</h2>
                <p className="font-mono text-xs font-semibold text-primary">{currentLead.phone}</p>
              </div>
            </div>

            <div className="rounded-lg bg-muted/40 p-3 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Empresa:</span>
                <span className="font-semibold text-foreground">
                  {(currentLead.custom_data as any)?.empresa || "Não informada"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Cargo:</span>
                <span className="font-semibold text-foreground">
                  {(currentLead.custom_data as any)?.cargo || "Contato Comercial"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Tentativas Anteriores:</span>
                <span className="font-semibold text-foreground">{currentLead.attempts_count}</span>
              </div>
            </div>

            {/* Discar Button */}
            <button
              type="button"
              onClick={handleStartCall}
              className={`w-full flex items-center justify-center gap-2 rounded-xl py-3 text-sm font-bold shadow transition ${
                activeCall
                  ? "bg-amber-600 hover:bg-amber-700 text-white animate-pulse"
                  : "bg-emerald-600 hover:bg-emerald-700 text-white"
              }`}
            >
              <PhoneCall className="h-5 w-5" />
              {activeCall ? "Chamada em Andamento..." : "Ligar para este Lead"}
            </button>
          </div>

          {/* Roteiro e Registro de Desfecho */}
          <div className="lg:col-span-2 rounded-xl border border-border bg-card p-6 shadow-sm space-y-5">
            <div>
              <div className="flex items-center gap-2 mb-2">
                <FileText className="h-4 w-4 text-primary" />
                <h3 className="text-sm font-bold text-foreground">Roteiro Sugerido (Script)</h3>
              </div>
              <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 text-xs text-foreground leading-relaxed italic">
                "{script}"
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-foreground mb-1.5">
                Anotações da Conversa
              </label>
              <textarea
                rows={3}
                placeholder="Insira detalhes combinados com o cliente..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full rounded-lg border border-border bg-background p-3 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
            </div>

            {/* Desfechos da Ligação */}
            <div>
              <span className="block text-xs font-semibold text-foreground mb-2">
                Classificar Resultado do Contato:
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => handleSaveOutcome("Oportunidade Criada")}
                  className="flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-2.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 transition"
                >
                  <CheckCircle2 className="h-4 w-4" /> Venda / Proposta
                </button>

                <button
                  type="button"
                  onClick={() => handleSaveOutcome("Retorno Agendado")}
                  className="flex items-center gap-2 rounded-lg border border-primary/40 bg-primary/10 p-2.5 text-xs font-semibold text-primary hover:bg-primary/20 transition"
                >
                  <Clock className="h-4 w-4" /> Retorno Agendado
                </button>

                <button
                  type="button"
                  onClick={() => handleSaveOutcome("Sem Resposta / Ocupado")}
                  className="flex items-center gap-2 rounded-lg border border-border bg-muted/40 p-2.5 text-xs font-semibold text-muted-foreground hover:bg-muted transition"
                >
                  <PhoneOff className="h-4 w-4" /> Ocupado / Caixa
                </button>

                <button
                  type="button"
                  onClick={() => handleSaveOutcome("Número Inexistente")}
                  className="flex items-center gap-2 rounded-lg border border-border bg-muted/40 p-2.5 text-xs font-semibold text-muted-foreground hover:bg-muted transition"
                >
                  <XCircle className="h-4 w-4" /> Número Inválido
                </button>

                <button
                  type="button"
                  onClick={() => handleSaveOutcome("Não Ligar Mais (Opt-Out)")}
                  className="flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-2.5 text-xs font-semibold text-destructive hover:bg-destructive/20 transition"
                >
                  <AlertCircle className="h-4 w-4" /> Não Perturbe (Opt-Out)
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-card p-12 text-center">
          <CheckCircle2 className="h-12 w-12 text-emerald-500 mb-3" />
          <h3 className="text-base font-semibold text-foreground">Fila de Discagem Concluída!</h3>
          <p className="text-sm text-muted-foreground mt-1 max-w-sm">
            Todos os leads atribuídos à sua fila para esta campanha já foram contatados.
          </p>
        </div>
      )}
    </div>
  );
}

