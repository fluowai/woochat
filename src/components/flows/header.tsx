"use client";

/**
 * Editor toolbar — flow name / description, status chip, dirty
 * indicator, and the action buttons (Save, Activate/Pause, Delete,
 * View runs, Back).
 *
 * Restyled to the Flow Builder design handoff: a single compact
 * toolbar row (back · icon · inline-editable name · status chip ·
 * edited dot on the left; Runs · Delete · Activate · Save on the
 * right) followed by a subtle, full-width description "note" line.
 * Replaces the old three-row stack so the editor reads as one app
 * chrome bar above the canvas/list stage.
 *
 * Lifted out of flow-builder.tsx so the same toolbar renders above
 * both views in FlowEditorShell. Without this, canvas users had no
 * way to save without toggling to list view.
 *
 * Reads everything from the editor context (`useFlowEditor`) so it
 * stays in sync with whichever view is mutating state, and routes
 * router navigation locally (back to /flows, View runs to
 * /flows/[id]/runs) — those don't belong in the hook.
 */

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  ArrowLeft,
  CircleDot,
  Download,
  GitBranch,
  History,
  Loader2,
  PauseCircle,
  PlayCircle,
  Save,
  Share2,
  Sparkles,
  Trash2,
  UploadCloud,
  Workflow,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  useFlowEditor,
  type BuilderState,
} from "./flow-editor-state";
import { exportToTypebot } from "@/lib/flows/typebot-converter";
import { slugify, type BuilderNode } from "./shared";
import { AiGenerateModal } from "./ai-generate-modal";
import { TypebotImportModal } from "./typebot-import-modal";

interface EditorHeaderProps {
  onOpenTestChat?: () => void;
  onOpenShare?: () => void;
  onOpenPipeline?: () => void;
}

export function EditorHeader({ onOpenTestChat, onOpenShare, onOpenPipeline }: EditorHeaderProps = {}) {
  const router = useRouter();
  const t = useTranslations("Flows.header");
  const {
    flow,
    state,
    setState,
    dirty,
    saving,
    activating,
    canActivate,
    save,
    setStatus,
    deleteFlow,
  } = useFlowEditor();

  const [openAiModal, setOpenAiModal] = useState(false);
  const [openImportModal, setOpenImportModal] = useState(false);

  const handleApplyFlow = (imported: {
    name: string;
    trigger_config?: any;
    nodes: BuilderNode[];
  }) => {
    setState((prev) => ({
      ...prev,
      name: imported.name || prev.name,
      trigger_config: imported.trigger_config || prev.trigger_config,
      nodes: imported.nodes,
      entry_node_id: imported.nodes[0]?.node_key || prev.entry_node_id,
    }));
  };

  const handleExportTypebot = () => {
    const schema = exportToTypebot(flow, state.nodes);
    const blob = new Blob([JSON.stringify(schema, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${slugify(state.name || "funil", "funil")}-typebot.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Arquivo Typebot (.json) baixado com sucesso!");
  };

  return (
    <div className="flex flex-col gap-1.5 px-6 pt-5">
      <div className="flex flex-wrap items-center gap-3">
        {/* ---- left: back · icon · name · status · edited ---- */}
        <button
          type="button"
          onClick={() => router.push("/flows")}
          title={t("backToFlows")}
          aria-label={t("backToFlows")}
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
        </button>
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary">
          <Workflow className="h-[18px] w-[18px]" />
        </span>
        <input
          value={state.name}
          onChange={(e) => setState((s) => ({ ...s, name: e.target.value }))}
          placeholder={t("namePlaceholder")}
          spellCheck={false}
          aria-label={t("namePlaceholder")}
          className="min-w-[120px] max-w-[340px] rounded-lg border border-transparent bg-transparent px-2 py-1 text-lg font-bold leading-tight tracking-tight text-foreground outline-none transition-colors hover:bg-muted focus:border-primary focus:bg-transparent focus:shadow-[0_0_0_3px_var(--primary-soft)]"
        />
        <StatusChip status={state.status} />
        {dirty && (
          <span
            className="inline-flex shrink-0 items-center gap-1.5 text-[10px] font-medium uppercase tracking-wide text-amber-300"
            title={t("unsavedHint")}
            aria-live="polite"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
            {t("edited")}
          </span>
        )}

        {/* ---- right: runs · delete · activate · save ---- */}
        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          {onOpenPipeline && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onOpenPipeline}
              className="gap-1.5 border-primary/40 text-primary hover:bg-primary/10 text-xs shadow-xs"
              title="Vincular instância WhatsApp e Pipeline do CRM (geração de cards)"
            >
              <GitBranch className="h-3.5 w-3.5" />
              <span>Conexão & CRM</span>
              {Boolean(state.trigger_config?.pipeline_id || state.trigger_config?.channel_id) && (
                <span className="size-1.5 rounded-full bg-primary animate-pulse" />
              )}
            </Button>
          )}

          {onOpenTestChat && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onOpenTestChat}
              className="gap-1.5 border-emerald-500/40 text-emerald-400 hover:bg-emerald-500/10 text-xs shadow-xs"
              title="Testar funil em tempo real (Chat Interativo)"
            >
              <PlayCircle className="h-3.5 w-3.5" />
              <span>Testar</span>
            </Button>
          )}

          {onOpenShare && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onOpenShare}
              className="gap-1.5 border-primary/40 text-primary hover:bg-primary/10 text-xs shadow-xs"
              title="Compartilhar link público do funil"
            >
              <Share2 className="h-3.5 w-3.5" />
              <span>Compartilhar</span>
            </Button>
          )}

          {/* AI Generator Button */}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setOpenAiModal(true)}
            className="gap-1.5 border-primary/40 text-primary hover:bg-primary/10 text-xs shadow-xs"
            title="Gerar arquitetura completa do funil com IA"
          >
            <Sparkles className="h-3.5 w-3.5 text-primary" />
            <span>Gerar com IA</span>
          </Button>

          {/* Typebot Import Button */}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setOpenImportModal(true)}
            className="gap-1.5 border-border/60 hover:bg-muted text-xs shadow-xs"
            title="Importar funil nativo do Typebot (.json)"
          >
            <UploadCloud className="h-3.5 w-3.5" />
            <span>Importar Typebot</span>
          </Button>

          {/* Typebot Export Button */}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleExportTypebot}
            className="gap-1.5 border-border/60 hover:bg-muted text-xs shadow-xs"
            title="Exportar funil no formato Typebot (.json)"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Exportar</span>
          </Button>

          <Button
            variant="ghost"
            size="sm"
            onClick={() => router.push(`/flows/${flow.id}/runs`)}
          >
            <History className="h-3.5 w-3.5" />
            {t("runs")}
            <span className="ml-0.5 rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">
              {flow.execution_count}
            </span>
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => void deleteFlow()}
            className="text-red-400 hover:bg-red-500/10 hover:text-red-300"
          >
            <Trash2 className="h-3.5 w-3.5" />
            {t("delete")}
          </Button>
          {state.status === "active" ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() => void setStatus("draft")}
              disabled={activating}
            >
              {activating ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <PauseCircle className="h-3.5 w-3.5" />
              )}
              {t("pause")}
            </Button>
          ) : (
            <Button
              variant="outline"
              size="sm"
              onClick={() => void setStatus("active")}
              disabled={activating || !canActivate}
              title={
                !canActivate ? t("fixIssues") : undefined
              }
            >
              {activating ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <PlayCircle className="h-3.5 w-3.5" />
              )}
              {t("activate")}
            </Button>
          )}
          <Button onClick={() => void save()} disabled={saving} size="sm">
            {saving ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Save className="h-3.5 w-3.5" />
            )}
            {t("save")}
          </Button>
        </div>
      </div>

      {/* ---- description note (subtle, inline-editable) ---- */}
      <input
        value={state.description}
        onChange={(e) =>
          setState((s) => ({ ...s, description: e.target.value }))
        }
        placeholder={t("descriptionPlaceholder")}
        aria-label={t("descriptionLabel")}
        className="w-full max-w-[78ch] rounded-md border border-transparent bg-transparent px-2 py-1 text-[13px] text-muted-foreground outline-none transition-colors placeholder:text-muted-foreground/60 hover:bg-muted/50 focus:border-primary focus:bg-transparent focus:text-foreground"
      />

      {/* AI Funnel Generator Modal */}
      <AiGenerateModal
        open={openAiModal}
        onOpenChange={setOpenAiModal}
        onFlowGenerated={handleApplyFlow}
      />

      {/* Typebot Import Modal */}
      <TypebotImportModal
        open={openImportModal}
        onOpenChange={setOpenImportModal}
        onFlowImported={handleApplyFlow}
      />
    </div>
  );
}

function StatusChip({ status }: { status: BuilderState["status"] }) {
  // Status labels live with the flows list so the chip and the list
  // badge can never drift apart.
  const t = useTranslations("Flows.list");
  const cfg = {
    draft: {
      // Neutral, not amber — amber is reserved for the adjacent
      // "Edited" dirty signal, so the two don't read as the same alert.
      cls: "border-border bg-muted text-muted-foreground",
      label: t("statusDraft"),
    },
    active: {
      cls: "border-emerald-600/40 bg-emerald-500/10 text-emerald-300",
      label: t("statusActive"),
    },
    archived: {
      cls: "border-border bg-muted/50 text-muted-foreground",
      label: t("statusArchived"),
    },
  }[status];
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11.5px] font-medium",
        cfg.cls,
      )}
    >
      <CircleDot className="h-3 w-3" />
      {cfg.label}
    </span>
  );
}
