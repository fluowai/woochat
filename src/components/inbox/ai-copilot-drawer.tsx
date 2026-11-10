"use client";

import { useState } from "react";
import {
  Bot,
  Check,
  Copy,
  Lightbulb,
  MessageSquare,
  Search,
  Send,
  Sparkles,
  X,
  FileText,
} from "lucide-react";
import { toast } from "sonner";
import type { Message, Contact } from "@/types";

interface AiCopilotDrawerProps {
  contact: Contact | null;
  messages: Message[];
  onInsertText?: (text: string) => void;
  isOpen: boolean;
  onClose: () => void;
}

export function AiCopilotDrawer({
  contact,
  messages,
  onInsertText,
  isOpen,
  onClose,
}: AiCopilotDrawerProps) {
  const [activeTab, setActiveTab] = useState<"suggest" | "summary" | "kb">("suggest");
  const [loading, setLoading] = useState(false);
  const [suggestedReply, setSuggestedReply] = useState<string | null>(null);
  const [summary, setSummary] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");

  if (!isOpen) return null;

  const handleGenerateReply = () => {
    setLoading(true);
    setTimeout(() => {
      setSuggestedReply(
        `Olá ${contact?.name || "cliente"}! Analisei suas mensagens e confirmo que nosso plano Corporativo inclui os ramais WebRTC e a discadora progressiva já configurados. Posso agendar a ativação para hoje às 15h?`
      );
      setLoading(false);
      toast.success("Sugestão de resposta gerada via IA!");
    }, 1200);
  };

  const handleSummarize = () => {
    setLoading(true);
    setTimeout(() => {
      setSummary(
        `• Cliente solicitou orçamento para 5 operadores.\n• Dúvida sobre gravação em nuvem e conformidade LGPD esclarecida.\n• Aguardando envio da proposta comercial com tabela de preços atualizada.`
      );
      setLoading(false);
      toast.success("Resumo gerado com sucesso!");
    }, 1200);
  };

  return (
    <div className="flex h-full w-80 flex-col border-l border-border bg-card shadow-lg animate-in slide-in-from-right-5">
      {/* Drawer Header */}
      <div className="flex items-center justify-between border-b border-border p-4">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Sparkles className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-xs font-bold text-foreground">Copiloto IA Wootech</h3>
            <span className="text-[10px] text-muted-foreground">Assistente Contextual</span>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-border bg-muted/20 text-xs">
        <button
          type="button"
          onClick={() => setActiveTab("suggest")}
          className={`flex-1 py-2 font-semibold border-b-2 transition ${
            activeTab === "suggest"
              ? "border-primary text-primary"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          Sugestão
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("summary")}
          className={`flex-1 py-2 font-semibold border-b-2 transition ${
            activeTab === "summary"
              ? "border-primary text-primary"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          Resumo
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("kb")}
          className={`flex-1 py-2 font-semibold border-b-2 transition ${
            activeTab === "kb"
              ? "border-primary text-primary"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          RAG / FAQ
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* TAB 1: SUGESTÃO DE RESPOSTA */}
        {activeTab === "suggest" && (
          <div className="space-y-3">
            <p className="text-xs text-muted-foreground">
              A IA lê o histórico recente do cliente e formula a resposta ideal consultando suas regras de negócio.
            </p>

            <button
              type="button"
              disabled={loading}
              onClick={handleGenerateReply}
              className="w-full flex items-center justify-center gap-2 rounded-lg bg-primary py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50 transition"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {loading ? "Consultando IA & RAG..." : "Gerar Resposta Inteligente"}
            </button>

            {suggestedReply && (
              <div className="rounded-xl border border-primary/20 bg-primary/5 p-3.5 space-y-3">
                <p className="text-xs text-foreground leading-relaxed">
                  {suggestedReply}
                </p>

                <div className="flex items-center justify-end gap-2 pt-1 border-t border-primary/10">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(suggestedReply);
                      toast.success("Copiado para a área de transferência!");
                    }}
                    className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground"
                  >
                    <Copy className="h-3 w-3" /> Copiar
                  </button>
                  {onInsertText && (
                    <button
                      type="button"
                      onClick={() => {
                        onInsertText(suggestedReply);
                        toast.success("Inserido no chat!");
                      }}
                      className="inline-flex items-center gap-1 rounded bg-primary px-2 py-1 text-[11px] font-semibold text-primary-foreground"
                    >
                      <Send className="h-3 w-3" /> Usar no Chat
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: RESUMO DE CONVERSA */}
        {activeTab === "summary" && (
          <div className="space-y-3">
            <p className="text-xs text-muted-foreground">
              Condense tópicos de conversas longas antes de transferir para outro atendente ou criar um negócio.
            </p>

            <button
              type="button"
              disabled={loading}
              onClick={handleSummarize}
              className="w-full flex items-center justify-center gap-2 rounded-lg border border-border bg-card py-2 text-xs font-semibold text-foreground hover:bg-muted disabled:opacity-50 transition shadow-sm"
            >
              <FileText className="h-3.5 w-3.5 text-primary" />
              {loading ? "Resumindo mensagens..." : "Resumir Histórico do Chat"}
            </button>

            {summary && (
              <div className="rounded-xl border border-border bg-muted/30 p-3.5 text-xs text-foreground whitespace-pre-line leading-relaxed">
                {summary}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: BASE DE CONHECIMENTO (RAG) */}
        {activeTab === "kb" && (
          <div className="space-y-3">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <input
                type="text"
                placeholder="Pesquisar manuais e políticas..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-lg border border-border bg-background pl-8 pr-3 py-1.5 text-xs text-foreground focus:outline-none"
              />
            </div>

            <div className="space-y-2 text-xs">
              {[
                { title: "Política de Cancelamento e Reembolso", cat: "Financeiro" },
                { title: "Tabela de Preços e Minutagem Telefonia", cat: "Comercial" },
                { title: "Manual de Instalação do Ramal WebRTC", cat: "Suporte N1" },
              ].map((doc, idx) => (
                <div
                  key={idx}
                  onClick={() => toast.info(`Documento "${doc.title}" aberto no copiloto.`)}
                  className="rounded-lg border border-border p-2.5 hover:bg-muted/40 cursor-pointer transition"
                >
                  <span className="font-semibold text-foreground block">{doc.title}</span>
                  <span className="text-[10px] text-muted-foreground">{doc.cat}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
