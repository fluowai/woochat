"use client";

import { useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { useTelephony } from "@/lib/telephony/telephony-context";
import { canEditSettings } from "@/lib/auth/roles";
import {
  CheckCircle2,
  Clock,
  Disc,
  Download,
  Filter,
  Headphones,
  HelpCircle,
  Phone,
  PhoneCall,
  PhoneIncoming,
  PhoneOutgoing,
  Play,
  Plus,
  Radio,
  Search,
  Server,
  Shield,
  Trash2,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import type { TelephonyExtension, CallSession } from "@/types";

export default function TelephonyPage() {
  const { accountRole } = useAuth();
  const { openSoftphone } = useTelephony();
  const [activeTab, setActiveTab] = useState<"extensions" | "calls" | "gateways">("extensions");
  const [waCallingEnabled, setWaCallingEnabled] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);

  const canEdit = accountRole ? canEditSettings(accountRole) : true;

  // Mock extensions
  const [extensions, setExtensions] = useState<TelephonyExtension[]>([
    {
      id: "ext-1",
      account_id: "acc-1",
      extension_number: "101",
      sip_username: "ana.santos",
      sip_domain: "sip.wootech.com.br",
      caller_id: "+55 11 4004-9800",
      webrtc_enabled: true,
      status: "busy",
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
    {
      id: "ext-2",
      account_id: "acc-1",
      extension_number: "102",
      sip_username: "carlos.lima",
      sip_domain: "sip.wootech.com.br",
      caller_id: "+55 11 4004-9800",
      webrtc_enabled: true,
      status: "available",
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
    {
      id: "ext-3",
      account_id: "acc-1",
      extension_number: "103",
      sip_username: "mariana.costa",
      sip_domain: "sip.wootech.com.br",
      caller_id: "+55 11 4004-9800",
      webrtc_enabled: true,
      status: "offline",
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
  ]);

  // Mock call history
  const [calls] = useState<CallSession[]>([
    {
      id: "cs-1",
      account_id: "acc-1",
      caller_number: "+55 11 98877-6655",
      callee_number: "101",
      direction: "inbound",
      provider: "sip",
      status: "answered",
      started_at: "Hoje, 11:20",
      duration_seconds: 245,
      recording_url: "https://storage.wootech.com.br/recordings/cs-1.mp3",
      transcription: "Cliente solicitou envio de proposta para 10 ramais adicionais...",
      outcome: "Oportunidade gerada",
      created_at: new Date().toISOString(),
    },
    {
      id: "cs-2",
      account_id: "acc-1",
      caller_number: "102",
      callee_number: "+55 21 99887-3322",
      direction: "outbound",
      provider: "sip",
      status: "answered",
      started_at: "Hoje, 10:45",
      duration_seconds: 180,
      recording_url: "https://storage.wootech.com.br/recordings/cs-2.mp3",
      transcription: "Confirmação de agendamento de treinamento para segunda-feira.",
      outcome: "Resolvido",
      created_at: new Date().toISOString(),
    },
  ]);

  return (
    <div className="flex-1 space-y-6 p-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Telefonia Corporativa & Ramais
          </h1>
          <p className="text-sm text-muted-foreground">
            Gerencie troncos SIP, ramais WebRTC de atendentes e histórico de gravações.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => openSoftphone()}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow hover:bg-emerald-700 transition"
          >
            <PhoneCall className="h-4 w-4" />
            Abrir Softphone
          </button>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-2 border-b border-border pb-px">
        <button
          type="button"
          onClick={() => setActiveTab("extensions")}
          className={`border-b-2 px-4 py-2 text-xs font-semibold transition-colors ${
            activeTab === "extensions"
              ? "border-primary text-primary"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          Ramais dos Operadores ({extensions.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("calls")}
          className={`border-b-2 px-4 py-2 text-xs font-semibold transition-colors ${
            activeTab === "calls"
              ? "border-primary text-primary"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          Histórico de Chamadas & Gravações
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("gateways")}
          className={`border-b-2 px-4 py-2 text-xs font-semibold transition-colors ${
            activeTab === "gateways"
              ? "border-primary text-primary"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          Configurações de Gateways & PBX
        </button>
      </div>

      {/* TAB 1: RAMAIS */}
      {activeTab === "extensions" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted-foreground">
              Ramais provisionados para atendimento no navegador via WebRTC RFC 3711/7118.
            </span>
            {canEdit && (
              <button
                type="button"
                onClick={() => toast.info("Formulário de novo ramal...")}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted"
              >
                <Plus className="h-3.5 w-3.5" /> Adicionar Ramal
              </button>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {extensions.map((ext) => (
              <div
                key={ext.id}
                className="rounded-xl border border-border bg-card p-5 shadow-sm space-y-3"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary font-bold text-sm">
                      {ext.extension_number}
                    </div>
                    <div>
                      <h3 className="font-semibold text-sm text-foreground">{ext.sip_username}</h3>
                      <p className="text-[11px] text-muted-foreground font-mono">{ext.sip_domain}</p>
                    </div>
                  </div>

                  {ext.status === "available" && (
                    <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                      Disponível
                    </span>
                  )}
                  {ext.status === "busy" && (
                    <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary">
                      Em Chamada
                    </span>
                  )}
                  {ext.status === "offline" && (
                    <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">
                      Offline
                    </span>
                  )}
                </div>

                <div className="border-t border-border pt-2 text-xs space-y-1 text-muted-foreground">
                  <div className="flex justify-between">
                    <span>BINA / Caller ID:</span>
                    <span className="font-medium text-foreground">{ext.caller_id}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>WebRTC Nativo:</span>
                    <span className="text-emerald-600 font-medium">Habilitado</span>
                  </div>
                </div>

                <div className="border-t border-border pt-3 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => openSoftphone(ext.extension_number)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
                  >
                    <Phone className="h-3 w-3" /> Chamar Ramal
                  </button>
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => toast.success("Credenciais do ramal resetadas.")}
                      className="text-xs text-muted-foreground hover:text-foreground"
                    >
                      Editar
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 2: HISTÓRICO DE GRAVAÇÕES */}
      {activeTab === "calls" && (
        <div className="rounded-xl border border-border bg-card shadow-sm overflow-hidden">
          <div className="p-5 border-b border-border">
            <h3 className="font-semibold text-foreground">Gravações e Transcrições</h3>
            <p className="text-xs text-muted-foreground">
              Áudios armazenados com conformidade LGPD e transcrições para pesquisa.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-muted/50 text-xs font-medium text-muted-foreground border-b border-border">
                <tr>
                  <th className="px-5 py-3">Direção / Data</th>
                  <th className="px-5 py-3">Origem</th>
                  <th className="px-5 py-3">Destino</th>
                  <th className="px-5 py-3">Duração</th>
                  <th className="px-5 py-3">Desfecho</th>
                  <th className="px-5 py-3">Áudio & Transcrição</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {calls.map((c) => (
                  <tr key={c.id} className="hover:bg-muted/30 transition-colors">
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-2">
                        {c.direction === "inbound" ? (
                          <PhoneIncoming className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                        ) : (
                          <PhoneOutgoing className="h-4 w-4 text-primary" />
                        )}
                        <div>
                          <span className="font-medium text-xs text-foreground block capitalize">{c.direction}</span>
                          <span className="text-[11px] text-muted-foreground">{c.started_at}</span>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3.5 font-mono text-xs text-foreground">{c.caller_number}</td>
                    <td className="px-5 py-3.5 font-mono text-xs text-foreground">{c.callee_number}</td>
                    <td className="px-5 py-3.5 text-xs font-mono text-foreground">
                      {Math.floor(c.duration_seconds / 60)}m {c.duration_seconds % 60}s
                    </td>
                    <td className="px-5 py-3.5">
                      <span className="rounded bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
                        {c.outcome}
                      </span>
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => toast.info("Reproduzindo gravação da chamada...")}
                          className="flex h-7 w-7 items-center justify-center rounded bg-primary text-primary-foreground hover:bg-primary/90"
                          title="Ouvir Gravação"
                        >
                          <Play className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => alert(`Transcrição da Chamada:\n\n${c.transcription}`)}
                          className="rounded border border-border px-2 py-1 text-xs text-foreground hover:bg-muted"
                        >
                          Ver Transcrição
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: GATEWAYS & CONFIG */}
      {activeTab === "gateways" && (
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Tronco SIP Corporativo */}
          <div className="rounded-xl border border-border bg-card p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Server className="h-5 w-5 text-primary" />
                <h2 className="text-base font-bold text-foreground">Tronco SIP Corporativo (PSTN / E1)</h2>
              </div>
              <span className="rounded bg-emerald-500/10 px-2 py-0.5 text-xs font-bold text-emerald-600 dark:text-emerald-400">
                Homologado
              </span>
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Tronco de alta disponibilidade para telefonia fixa, celular e 0800 com suporte a URA e transferência.
            </p>

            <div className="space-y-3 pt-2 text-xs">
              <div className="flex justify-between border-b border-border pb-2">
                <span className="text-muted-foreground">Servidor SIP:</span>
                <span className="font-mono font-medium text-foreground">sip.wootech.com.br:5060</span>
              </div>
              <div className="flex justify-between border-b border-border pb-2">
                <span className="text-muted-foreground">Transporte:</span>
                <span className="font-mono font-medium text-foreground">TLS / SRTP (Criptografado)</span>
              </div>
              <div className="flex justify-between border-b border-border pb-2">
                <span className="text-muted-foreground">Codecs Suportados:</span>
                <span className="font-mono font-medium text-foreground">Opus, G.711a, G.711u</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Canais Simultâneos:</span>
                <span className="font-medium text-foreground">30 canais</span>
              </div>
            </div>
          </div>

          {/* WaCalls WhatsApp Calling Experimental */}
          <div className="rounded-xl border border-border bg-card p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Radio className="h-5 w-5 text-amber-500" />
                <h2 className="text-base font-bold text-foreground">WhatsApp Voice 1:1 (WaCalls Sidecar)</h2>
              </div>
              <span className="rounded bg-amber-500/10 px-2 py-0.5 text-xs font-bold text-amber-600 dark:text-amber-400">
                Experimental
              </span>
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Chamadas de voz 1:1 diretamente para contatos do WhatsApp via WebRTC e Pion. Requer conector isolado.
            </p>

            <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-xs text-amber-800 dark:text-amber-300">
              ⚠️ Não suporta URA ou conferência múltipla. Destinado para testes controlados com clientes específicos.
            </div>

            <div className="flex items-center justify-between pt-2">
              <span className="text-xs font-medium text-foreground">Ativar WhatsApp Calling (Feature Flag):</span>
              <button
                type="button"
                onClick={() => {
                  setWaCallingEnabled(!waCallingEnabled);
                  toast.success(
                    waCallingEnabled
                      ? "WhatsApp Calling desativado."
                      : "WhatsApp Calling ativado sob feature flag experimental."
                  );
                }}
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                  waCallingEnabled ? "bg-primary" : "bg-muted"
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                    waCallingEnabled ? "translate-x-6" : "translate-x-1"
                  }`}
                />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
