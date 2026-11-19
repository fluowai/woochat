"use client";

/**
 * View-switcher + chrome for the flow editor.
 *
 * Provides flow layout with top bar, sub-tabs,
 * block sidebar, real-time live test simulator drawer, and
 * public share modal with link and embed code generation.
 */

import { useEffect, useState } from "react";
import { GitFork, List, Share2, Play } from "lucide-react";

import { FlowBuilder } from "./flow-builder";
import { FlowCanvas } from "./flow-canvas";
import { FlowEditorProvider, useFlowEditor } from "./flow-editor-state";
import { EditorHeader } from "./header";
import { ValidationPanel } from "./validation-panel";
import { NODE_META, nodeColors, type NodeType } from "./shared";
import { ShareModal } from "./share-modal";
import { TestChatDrawer } from "./test-chat-drawer";
import { PipelineDestinationModal } from "./pipeline-destination-modal";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { FlowRow, FlowNodeRow } from "@/lib/flows/types";
import { useTranslations } from "next-intl";

const MOBILE_BREAKPOINT = "(max-width: 767px)";

type View = "canvas" | "list";

const STORAGE_KEY = "woodesk.flowEditor.view";

const LEGEND_TYPES = Object.keys(NODE_META) as NodeType[];

interface Props {
  initialFlow: FlowRow;
  initialNodes: FlowNodeRow[];
}

export function FlowEditorShell({ initialFlow, initialNodes }: Props) {
  return (
    <FlowEditorProvider initialFlow={initialFlow} initialNodes={initialNodes}>
      <FlowEditorInner initialFlow={initialFlow} />
    </FlowEditorProvider>
  );
}

function FlowEditorInner({ initialFlow }: { initialFlow: FlowRow }) {
  const t = useTranslations("Flows.builder");
  const { flow, state, setState } = useFlowEditor();

  const [showTestChat, setShowTestChat] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [showPipelineModal, setShowPipelineModal] = useState(false);

  const [view, setView] = useState<View>(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === "canvas" || saved === "list") return saved;
    } catch {
      // Private browsing / disabled storage — fall through to default.
    }
    return "canvas";
  });

  const isMobile = useMatchMedia(MOBILE_BREAKPOINT);
  const effectiveView: View = isMobile ? "list" : view;

  const choose = (next: View) => {
    setView(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ignore
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <EditorHeader
        onOpenTestChat={() => setShowTestChat(true)}
        onOpenShare={() => setShowShareModal(true)}
        onOpenPipeline={() => setShowPipelineModal(true)}
      />

      {/* ---- mode row: view toggle + quick share + node-type legend ---- */}
      {!isMobile && (
        <div className="flex items-center gap-3 px-4 sm:px-5 py-2">
          <div
            role="group"
            aria-label={t("editorView")}
            className="inline-flex gap-0.5 rounded-lg border border-border bg-muted p-0.5"
          >
            <SegButton
              active={effectiveView === "canvas"}
              onClick={() => choose("canvas")}
              icon={<GitFork className="h-3.5 w-3.5" />}
              label="Construtor Visual"
            />
            <SegButton
              active={effectiveView === "list"}
              onClick={() => choose("list")}
              icon={<List className="h-3.5 w-3.5" />}
              label="Visão em Lista"
            />
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setShowPipelineModal(true)}
            className="h-8 gap-1.5 text-xs border-blue-500/30 text-blue-400 hover:bg-blue-500/10 rounded-lg shadow-2xs"
            title="Conectar WhatsApp específico e definir funil de destino no CRM"
          >
            <GitFork className="h-3.5 w-3.5 rotate-90" />
            <span>Conexão & CRM</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setShowShareModal(true)}
            className="h-8 gap-1.5 text-xs border-primary/30 text-primary hover:bg-primary/10 rounded-lg shadow-2xs"
          >
            <Share2 className="h-3.5 w-3.5" />
            <span>Compartilhar Link Público</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setShowTestChat(true)}
            className="h-8 gap-1.5 text-xs border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/10 rounded-lg shadow-2xs"
          >
            <Play className="h-3.5 w-3.5 fill-emerald-500/20" />
            <span>Testar Chat</span>
          </Button>

          <div className="ml-auto hidden flex-wrap items-center gap-x-3.5 gap-y-1.5 lg:flex">
            {LEGEND_TYPES.map((t_type) => (
              <span
                key={t_type}
                className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground"
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ background: nodeColors(t_type).solid }}
                />
                {t(`nodes.${t_type}.label`)}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* ---- stage: the active view, owning its own overflow ---- */}
      <div className="relative mx-3 sm:mx-4 min-h-0 flex-1 overflow-hidden rounded-xl border border-border bg-card-2 shadow-sm">
        {effectiveView === "canvas" ? (
          <FlowCanvas />
        ) : (
          <div className="absolute inset-0 overflow-y-auto">
            <FlowBuilder />
          </div>
        )}
      </div>

      {/* ---- validation / activate-readiness bar ---- */}
      <div className="px-3 sm:px-4 pb-3 pt-2">
        <ValidationPanel />
      </div>

      {/* Real-time Simulator Test Chat Drawer */}
      <TestChatDrawer
        open={showTestChat}
        onOpenChange={setShowTestChat}
        flowName={state.name || flow.name}
        nodes={state.nodes}
        entryNodeId={state.entry_node_id}
      />

      {/* Share Modal with Public Link, QR Code, and Embed */}
      <ShareModal
        open={showShareModal}
        onOpenChange={setShowShareModal}
        flow={flow}
      />

      {/* Pipeline & WhatsApp Instance Destination Selector Modal */}
      <PipelineDestinationModal
        open={showPipelineModal}
        onOpenChange={setShowPipelineModal}
        flowId={flow.id}
        initialPipelineId={(state.trigger_config?.pipeline_id as string) || undefined}
        initialStageId={(state.trigger_config?.stage_id as string) || undefined}
        initialChannelId={(state.trigger_config?.channel_id as string) || undefined}
        initialAutoCreateDeal={
          state.trigger_config?.auto_create_deal !== undefined
            ? Boolean(state.trigger_config?.auto_create_deal)
            : true
        }
        onSave={(settings) => {
          setState((prev) => ({
            ...prev,
            trigger_config: {
              ...prev.trigger_config,
              pipeline_id: settings.pipelineId,
              stage_id: settings.stageId,
              channel_id: settings.channelId,
              auto_create_deal: settings.autoCreateDeal,
            },
          }));
        }}
      />
    </div>
  );
}

function useMatchMedia(query: string): boolean {
  const [matches, setMatches] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return window.matchMedia(query).matches;
  });
  useEffect(() => {
    if (typeof window === "undefined") return;
    const mql = window.matchMedia(query);
    const handler = (e: MediaQueryListEvent) => setMatches(e.matches);
    mql.addEventListener("change", handler);
    return () => mql.removeEventListener("change", handler);
  }, [query]);
  return matches;
}

function SegButton({
  active,
  onClick,
  icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-all",
        active
          ? "bg-background text-foreground shadow-xs ring-1 ring-border/80"
          : "text-muted-foreground hover:text-foreground",
      )}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}
