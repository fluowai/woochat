"use client";

/**
 * Per-node configuration form, dispatched by node_type.
 *
 * One component, ten branches. Each branch renders the inputs that
 * map onto the node's `config` JSONB shape (text + buttons for
 * send_buttons, prompt + var_key for collect_input, etc.) and forwards
 * edits up via `onUpdateConfig`.
 *
 * Why this lives in src/components/flows/forms/ instead of next to
 * the list editor: PR 2 (canvas editing) needs to mount the same
 * form in a side panel when a user clicks a node on the canvas.
 * Keeping the per-node forms here means there's exactly one place
 * where each form's behaviour and validation lives — drift between
 * "what the list editor shows" and "what the canvas side panel
 * shows" becomes impossible.
 *
 * `showAdvanced` is the disclosure that surfaces internal
 * identifiers (node_key, button reply_id, list row reply_id) — owned
 * by the host (NodeCard / SideSheet) so the toggle is rendered
 * outside this form alongside whatever delete/cancel buttons that
 * host wants. The form just reads the boolean and conditionally
 * renders the advanced rows.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Loader2,
  Paperclip,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { uploadAccountMedia, MEDIA_MAX_BYTES } from "@/lib/storage/upload-media";
import { slugify, type BuilderNode } from "../shared";
import { NextNodeRow, NodeKeySelect, TextRow } from "./fields";

interface NodeConfigFormProps {
  node: BuilderNode;
  allNodes: BuilderNode[];
  showAdvanced: boolean;
  onUpdateConfig: (patch: Record<string, unknown>) => void;
}

export function NodeConfigForm({
  node,
  allNodes,
  showAdvanced,
  onUpdateConfig,
}: NodeConfigFormProps) {
  const t = useTranslations("Flows.builder.form");
  const cfg = node.config;
  switch (node.node_type) {
    case "start":
      return (
        <NextNodeRow
          value={(cfg as { next_node_key?: string }).next_node_key ?? ""}
          allNodes={allNodes}
          currentKey={node.node_key}
          onChange={(v) => onUpdateConfig({ next_node_key: v })}
          label={t("advancesTo")}
        />
      );

    case "send_message":
      return (
        <>
          <TextRow
            label={t("textToCustomer")}
            value={(cfg as { text?: string }).text ?? ""}
            onChange={(v) => onUpdateConfig({ text: v })}
            rows={3}
          />
          <NextNodeRow
            value={(cfg as { next_node_key?: string }).next_node_key ?? ""}
            allNodes={allNodes}
            currentKey={node.node_key}
            onChange={(v) => onUpdateConfig({ next_node_key: v })}
            label={t("advancesTo")}
          />
        </>
      );

    case "send_buttons":
      return (
        <SendButtonsForm
          cfg={cfg as SendButtonsCfg}
          allNodes={allNodes}
          currentKey={node.node_key}
          onUpdateConfig={onUpdateConfig}
          showAdvanced={showAdvanced}
          t={t}
        />
      );

    case "send_list":
      return (
        <SendListForm
          cfg={cfg as SendListCfg}
          allNodes={allNodes}
          currentKey={node.node_key}
          onUpdateConfig={onUpdateConfig}
          showAdvanced={showAdvanced}
          t={t}
        />
      );

    case "send_media":
      return (
        <SendMediaForm
          cfg={cfg as SendMediaCfg}
          allNodes={allNodes}
          currentKey={node.node_key}
          onUpdateConfig={onUpdateConfig}
          t={t}
        />
      );

    case "send_voice":
      return (
        <>
          <TextRow label="Texto para sintetizar" value={(cfg as { text?: string }).text ?? ""} onChange={(v) => onUpdateConfig({ text: v })} rows={3} />
          <div className="grid grid-cols-2 gap-2"><div><label className="mb-1 block text-xs text-muted-foreground">Perfil de voz</label><Input value={(cfg as { voice_profile_id?: string }).voice_profile_id ?? "woochat-consultant-pt"} onChange={(e) => onUpdateConfig({ voice_profile_id: e.target.value })} /></div><div><label className="mb-1 block text-xs text-muted-foreground">Velocidade</label><Input type="number" min="0.5" max="2" step="0.05" value={(cfg as { speed?: number }).speed ?? 1} onChange={(e) => onUpdateConfig({ speed: Number(e.target.value) })} /></div></div>
          <NextNodeRow value={(cfg as { next_node_key?: string }).next_node_key ?? ""} allNodes={allNodes} currentKey={node.node_key} onChange={(v) => onUpdateConfig({ next_node_key: v })} label={t("advancesTo")} />
        </>
      );

    case "collect_input":
      return (
        <>
          <TextRow
            label={t("promptToCustomer")}
            value={(cfg as { prompt_text?: string }).prompt_text ?? ""}
            onChange={(v) => onUpdateConfig({ prompt_text: v })}
            rows={2}
          />
          <div>
            <label className="mb-1 block text-xs text-muted-foreground">
              {t("varKeyLabel")}
            </label>
            <Input
              value={(cfg as { var_key?: string }).var_key ?? ""}
              onChange={(e) =>
                onUpdateConfig({
                  var_key: e.target.value.replace(/[^a-zA-Z0-9_]/g, ""),
                })
              }
              placeholder={t("varKeyPlaceholder")}
              className="bg-muted font-mono text-xs"
            />
            <p className="mt-1 text-[10px] text-muted-foreground">
              {t("varKeyHelp")}{" "}
              <code className="rounded bg-muted px-1">
                {"{{vars."}
                {(cfg as { var_key?: string }).var_key || "name"}
                {"}}"}
              </code>
              .
            </p>
          </div>
          <NextNodeRow
            value={(cfg as { next_node_key?: string }).next_node_key ?? ""}
            allNodes={allNodes}
            currentKey={node.node_key}
            onChange={(v) => onUpdateConfig({ next_node_key: v })}
            label={t("advanceAfterCapture")}
          />
        </>
      );

    case "condition":
      return (
        <ConditionForm
          cfg={cfg as ConditionCfg}
          allNodes={allNodes}
          currentKey={node.node_key}
          onUpdateConfig={onUpdateConfig}
          t={t}
        />
      );

    case "set_tag":
      return (
        <SetTagForm
          cfg={cfg as SetTagCfg}
          allNodes={allNodes}
          currentKey={node.node_key}
          onUpdateConfig={onUpdateConfig}
          t={t}
        />
      );

    case "handoff":
      return (
        <TextRow
          label={t("internalNote")}
          value={(cfg as { note?: string }).note ?? ""}
          onChange={(v) => onUpdateConfig({ note: v })}
          rows={2}
        />
      );

    case "end":
      return (
        <p className="text-xs text-muted-foreground">
          {t("endNodeHelp")}
        </p>
      );

    case "embed":
      return (
        <EmbedForm
          cfg={cfg as any}
          allNodes={allNodes}
          currentKey={node.node_key}
          onUpdateConfig={onUpdateConfig}
          t={t}
        />
      );

    case "collect_number":
    case "collect_email":
    case "collect_phone":
    case "collect_date":
    case "collect_file":
      return (
        <TypedInputForm
          type={node.node_type}
          cfg={cfg as any}
          allNodes={allNodes}
          currentKey={node.node_key}
          onUpdateConfig={onUpdateConfig}
          t={t}
        />
      );

    case "rating":
      return (
        <RatingForm
          cfg={cfg as any}
          allNodes={allNodes}
          currentKey={node.node_key}
          onUpdateConfig={onUpdateConfig}
          t={t}
        />
      );

    case "payment":
      return (
        <PaymentForm
          cfg={cfg as any}
          allNodes={allNodes}
          currentKey={node.node_key}
          onUpdateConfig={onUpdateConfig}
          t={t}
        />
      );

    case "set_variable":
      return (
        <SetVariableForm
          cfg={cfg as any}
          allNodes={allNodes}
          currentKey={node.node_key}
          onUpdateConfig={onUpdateConfig}
          t={t}
        />
      );

    case "wait_delay":
      return (
        <WaitDelayForm
          cfg={cfg as any}
          allNodes={allNodes}
          currentKey={node.node_key}
          onUpdateConfig={onUpdateConfig}
          t={t}
        />
      );

    case "redirect":
      return (
        <RedirectForm
          cfg={cfg as any}
          allNodes={allNodes}
          currentKey={node.node_key}
          onUpdateConfig={onUpdateConfig}
          t={t}
        />
      );

    case "code_script":
      return (
        <CodeScriptForm
          cfg={cfg as any}
          allNodes={allNodes}
          currentKey={node.node_key}
          onUpdateConfig={onUpdateConfig}
          t={t}
        />
      );

    case "webhook":
    case "http_fetch":
      return (
        <WebhookForm
          cfg={cfg as any}
          allNodes={allNodes}
          currentKey={node.node_key}
          onUpdateConfig={onUpdateConfig}
          t={t}
        />
      );

    case "ai_chat":
      return (
        <AiChatForm
          cfg={cfg as any}
          allNodes={allNodes}
          currentKey={node.node_key}
          onUpdateConfig={onUpdateConfig}
          t={t}
        />
      );

    case "crm_lead":
      return (
        <CrmLeadForm
          cfg={cfg as any}
          allNodes={allNodes}
          currentKey={node.node_key}
          onUpdateConfig={onUpdateConfig}
          t={t}
        />
      );

    case "send_email":
      return (
        <SendEmailForm
          cfg={cfg as any}
          allNodes={allNodes}
          currentKey={node.node_key}
          onUpdateConfig={onUpdateConfig}
          t={t}
        />
      );

    case "google_sheets":
      return (
        <GoogleSheetsForm
          cfg={cfg as any}
          allNodes={allNodes}
          currentKey={node.node_key}
          onUpdateConfig={onUpdateConfig}
          t={t}
        />
      );

    case "ab_split":
      return (
        <AbSplitForm
          cfg={cfg as any}
          allNodes={allNodes}
          currentKey={node.node_key}
          onUpdateConfig={onUpdateConfig}
        />
      );

    case "meta_flow":
      return (
        <MetaFlowForm
          cfg={cfg as any}
          allNodes={allNodes}
          currentKey={node.node_key}
          onUpdateConfig={onUpdateConfig}
          t={t}
        />
      );
  }
}

// ============================================================
// send_buttons
// ============================================================

interface SendButtonsCfg {
  text?: string;
  footer_text?: string;
  buttons?: Array<{ reply_id: string; title: string; next_node_key: string }>;
}

function SendButtonsForm({
  cfg,
  allNodes,
  currentKey,
  onUpdateConfig,
  showAdvanced,
  t,
}: {
  cfg: SendButtonsCfg;
  allNodes: BuilderNode[];
  currentKey: string;
  onUpdateConfig: (patch: Record<string, unknown>) => void;
  showAdvanced: boolean;
  t: ReturnType<typeof useTranslations>;
}) {
  const buttons = cfg.buttons ?? [];
  const updateButton = (
    idx: number,
    patch: Partial<NonNullable<SendButtonsCfg["buttons"]>[number]>,
  ) => {
    onUpdateConfig({
      buttons: buttons.map((b, i) => (i === idx ? { ...b, ...patch } : b)),
    });
  };
  const addButton = () =>
    onUpdateConfig({
      buttons: [
        ...buttons,
        {
          reply_id: `btn_${buttons.length + 1}`,
          title: t("defaultOptionTitle"),
          next_node_key: "",
        },
      ],
    });
  const removeButton = (idx: number) =>
    onUpdateConfig({ buttons: buttons.filter((_, i) => i !== idx) });

  return (
    <>
      <TextRow
        label={t("bodyText")}
        value={cfg.text ?? ""}
        onChange={(v) => onUpdateConfig({ text: v })}
        rows={3}
      />
      <TextRow
        label={t("footerText")}
        value={cfg.footer_text ?? ""}
        onChange={(v) => onUpdateConfig({ footer_text: v })}
      />
      <div>
        <div className="mb-2 flex items-center justify-between">
          <label className="text-xs text-muted-foreground">
            {t("buttonsHelp")}
          </label>
        </div>
        <div className="flex flex-col gap-3">
          {buttons.map((b, i) => (
            <div
              key={i}
              className={cn(
                "grid grid-cols-1 gap-2 rounded-md border border-border bg-muted/40 p-3",
                showAdvanced
                  ? "md:grid-cols-[1fr_2fr_2fr_auto]"
                  : "md:grid-cols-[2fr_2fr_auto]",
              )}
            >
              {showAdvanced && (
                <Input
                  value={b.reply_id}
                  onChange={(e) =>
                    updateButton(i, {
                      reply_id: slugify(e.target.value, `btn_${i + 1}`),
                    })
                  }
                  placeholder="reply_id"
                  className="bg-muted font-mono text-xs"
                />
              )}
              <Input
                value={b.title}
                onChange={(e) => updateButton(i, { title: e.target.value })}
                placeholder={t("optionTitlePlaceholder")}
                className="bg-muted"
                maxLength={20}
              />
              <NodeKeySelect
                value={b.next_node_key || null}
                nodes={allNodes}
                excludeKey={currentKey}
                onChange={(v) => updateButton(i, { next_node_key: v ?? "" })}
                placeholder={t("nextNodePlaceholder")}
              />
              <Button
                variant="ghost"
                size="sm"
                onClick={() => removeButton(i)}
                className="text-red-400 hover:bg-red-500/10 hover:text-red-300"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>
          ))}
        </div>
        {buttons.length < 3 && (
          <Button
            variant="ghost"
            size="sm"
            onClick={addButton}
            className="mt-2"
          >
            <Plus className="h-3.5 w-3.5" />
            {t("addButton")}
          </Button>
        )}
      </div>
    </>
  );
}

// ============================================================
// send_list
// ============================================================

interface SendListCfg {
  text?: string;
  button_label?: string;
  footer_text?: string;
  sections?: Array<{
    title?: string;
    rows: Array<{
      reply_id: string;
      title: string;
      description?: string;
      next_node_key: string;
    }>;
  }>;
}

function SendListForm({
  cfg,
  allNodes,
  currentKey,
  onUpdateConfig,
  showAdvanced,
  t,
}: {
  cfg: SendListCfg;
  allNodes: BuilderNode[];
  currentKey: string;
  onUpdateConfig: (patch: Record<string, unknown>) => void;
  showAdvanced: boolean;
  t: ReturnType<typeof useTranslations>;
}) {
  const sections = cfg.sections ?? [];
  const totalRows = sections.reduce((sum, s) => sum + s.rows.length, 0);

  const updateSection = (
    sIdx: number,
    patch: Partial<NonNullable<SendListCfg["sections"]>[number]>,
  ) => {
    onUpdateConfig({
      sections: sections.map((s, i) =>
        i === sIdx ? { ...s, ...patch } : s,
      ),
    });
  };
  const addSection = () =>
    onUpdateConfig({
      sections: [
        ...sections,
        {
          title: "",
          rows: [
            {
              reply_id: `row_${totalRows + 1}`,
              title: t("optionN", { n: totalRows + 1 }),
              next_node_key: "",
            },
          ],
        },
      ],
    });
  const removeSection = (sIdx: number) =>
    onUpdateConfig({ sections: sections.filter((_, i) => i !== sIdx) });
  const updateRow = (
    sIdx: number,
    rIdx: number,
    patch: Partial<
      NonNullable<SendListCfg["sections"]>[number]["rows"][number]
    >,
  ) => {
    onUpdateConfig({
      sections: sections.map((s, i) =>
        i === sIdx
          ? {
              ...s,
              rows: s.rows.map((r, j) => (j === rIdx ? { ...r, ...patch } : r)),
            }
          : s,
      ),
    });
  };
  const addRow = (sIdx: number) =>
    onUpdateConfig({
      sections: sections.map((s, i) =>
        i === sIdx
          ? {
              ...s,
              rows: [
                ...s.rows,
                {
                  reply_id: `row_${totalRows + 1}`,
                  title: t("optionN", { n: totalRows + 1 }),
                  next_node_key: "",
                },
              ],
            }
          : s,
      ),
    });
  const removeRow = (sIdx: number, rIdx: number) =>
    onUpdateConfig({
      sections: sections.map((s, i) =>
        i === sIdx ? { ...s, rows: s.rows.filter((_, j) => j !== rIdx) } : s,
      ),
    });

  return (
    <>
      <TextRow
        label={t("bodyText")}
        value={cfg.text ?? ""}
        onChange={(v) => onUpdateConfig({ text: v })}
        rows={3}
      />
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <TextRow
          label={t("buttonLabel")}
          value={cfg.button_label ?? ""}
          onChange={(v) => onUpdateConfig({ button_label: v })}
        />
        <TextRow
          label={t("footerText")}
          value={cfg.footer_text ?? ""}
          onChange={(v) => onUpdateConfig({ footer_text: v })}
        />
      </div>

      <div className="mt-2">
        <label className="mb-2 block text-xs text-muted-foreground">
          {t("rowsHelp")}
        </label>
        {sections.map((section, sIdx) => (
          <div
            key={sIdx}
            className="mb-3 rounded-md border border-border bg-muted/40 p-3"
          >
            <div className="mb-2 flex items-center gap-2">
              <Input
                value={section.title ?? ""}
                onChange={(e) =>
                  updateSection(sIdx, { title: e.target.value })
                }
                placeholder={t("sectionTitlePlaceholder", { count: sIdx + 1 })}
                className="bg-muted text-xs"
              />
              {sections.length > 1 && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => removeSection(sIdx)}
                  className="shrink-0 text-red-400 hover:bg-red-500/10 hover:text-red-300"
                  aria-label={t("removeSection")}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              )}
            </div>
            {section.rows.map((row, rIdx) => (
              <div
                key={rIdx}
                className={cn(
                  "mb-2 grid grid-cols-1 gap-2",
                  showAdvanced
                    ? "md:grid-cols-[1fr_2fr_2fr_auto]"
                    : "md:grid-cols-[2fr_2fr_auto]",
                )}
              >
                {showAdvanced && (
                  <Input
                    value={row.reply_id}
                    onChange={(e) =>
                      updateRow(sIdx, rIdx, {
                        reply_id: slugify(
                          e.target.value,
                          `row_${rIdx + 1}`,
                        ),
                      })
                    }
                    placeholder="reply_id"
                    className="bg-muted font-mono text-xs"
                  />
                )}
                <Input
                  value={row.title}
                  onChange={(e) =>
                    updateRow(sIdx, rIdx, { title: e.target.value })
                  }
                  placeholder={t("rowTitlePlaceholder")}
                  className="bg-muted"
                  maxLength={24}
                />
                <NodeKeySelect
                  value={row.next_node_key || null}
                  nodes={allNodes}
                  excludeKey={currentKey}
                  onChange={(v) =>
                    updateRow(sIdx, rIdx, { next_node_key: v ?? "" })
                  }
                  placeholder={t("nextNodePlaceholder")}
                />
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => removeRow(sIdx, rIdx)}
                  className="text-red-400 hover:bg-red-500/10 hover:text-red-300"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            ))}
            {totalRows < 10 && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => addRow(sIdx)}
                className="mt-1"
              >
                <Plus className="h-3.5 w-3.5" />
                {t("addRow")}
              </Button>
            )}
          </div>
        ))}
        {/* WhatsApp's interactive-list spec caps sections at 10. Group rows
            by category (Billing / Support / Sales etc.) to give customers a
            scannable menu. */}
        {sections.length < 10 && (
          <Button variant="outline" size="sm" onClick={addSection}>
            <Plus className="h-3.5 w-3.5" />
            {t("addSection")}
          </Button>
        )}
      </div>
    </>
  );
}

// ============================================================
// condition
// ============================================================

interface ConditionCfg {
  subject?: "var" | "tag" | "contact_field";
  subject_key?: string;
  operator?: "equals" | "contains" | "present" | "absent";
  value?: string;
  true_next?: string;
  false_next?: string;
}

interface UserTag {
  id: string;
  name: string;
  color?: string;
}

function ConditionForm({
  cfg,
  allNodes,
  currentKey,
  onUpdateConfig,
  t,
}: {
  cfg: ConditionCfg;
  allNodes: BuilderNode[];
  currentKey: string;
  onUpdateConfig: (patch: Record<string, unknown>) => void;
  t: ReturnType<typeof useTranslations>;
}) {
  const tags = useUserTags();

  const subject = cfg.subject ?? "var";
  const operator = cfg.operator ?? "equals";
  const showValue = operator === "equals" || operator === "contains";

  return (
    <>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <div>
          <label className="mb-1 block text-xs text-muted-foreground">{t("ifLabel")}</label>
          <Select
            value={subject}
            onValueChange={(v) =>
              onUpdateConfig({ subject: v as ConditionCfg["subject"] })
            }
          >
            <SelectTrigger className="bg-muted">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="var">{t("capturedVariable")}</SelectItem>
              <SelectItem value="tag">{t("contactHasTag")}</SelectItem>
              <SelectItem value="contact_field">{t("contactField")}</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="md:col-span-2">
          <label className="mb-1 block text-xs text-muted-foreground">
            {subject === "var"
              ? t("varName")
              : subject === "tag"
                ? t("tagLabel")
                : t("fieldLabel")}
          </label>
          {subject === "tag" && tags.length > 0 ? (
            <Select
              value={cfg.subject_key ?? ""}
              onValueChange={(v) => onUpdateConfig({ subject_key: v })}
            >
              <SelectTrigger className="bg-muted">
                <SelectValue placeholder={t("pickTag")} />
              </SelectTrigger>
              <SelectContent>
                {tags.map((t) => (
                  <SelectItem key={t.id} value={t.id}>
                    {t.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : subject === "contact_field" ? (
            <Select
              value={cfg.subject_key ?? ""}
              onValueChange={(v) => onUpdateConfig({ subject_key: v })}
            >
              <SelectTrigger className="bg-muted">
                <SelectValue placeholder={t("pickField")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="name">name</SelectItem>
                <SelectItem value="email">email</SelectItem>
                <SelectItem value="phone">phone</SelectItem>
                <SelectItem value="company">company</SelectItem>
              </SelectContent>
            </Select>
          ) : (
            <Input
              value={cfg.subject_key ?? ""}
              onChange={(e) =>
                onUpdateConfig({ subject_key: e.target.value })
              }
              placeholder={subject === "var" ? t("varKeyPlaceholder") : t("tagUuidPlaceholder")}
              className="bg-muted font-mono text-xs"
            />
          )}
        </div>
      </div>

      <div
        className={cn(
          "grid grid-cols-1 gap-3",
          showValue ? "md:grid-cols-2" : "",
        )}
      >
        <div>
          <label className="mb-1 block text-xs text-muted-foreground">{t("operatorLabel")}</label>
          <Select
            value={operator}
            onValueChange={(v) =>
              onUpdateConfig({ operator: v as ConditionCfg["operator"] })
            }
          >
            <SelectTrigger className="bg-muted">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="present">{t("isPresent")}</SelectItem>
              <SelectItem value="absent">{t("isAbsent")}</SelectItem>
              <SelectItem value="equals">{t("equals")}</SelectItem>
              <SelectItem value="contains">{t("contains")}</SelectItem>
            </SelectContent>
          </Select>
        </div>
        {showValue && (
          <div>
            <label className="mb-1 block text-xs text-muted-foreground">{t("valueLabel")}</label>
            <Input
              value={cfg.value ?? ""}
              onChange={(e) => onUpdateConfig({ value: e.target.value })}
              className="bg-muted"
            />
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <NextNodeRow
          value={cfg.true_next ?? ""}
          allNodes={allNodes}
          currentKey={currentKey}
          onChange={(v) => onUpdateConfig({ true_next: v })}
          label={t("ifTrueAdvance")}
        />
        <NextNodeRow
          value={cfg.false_next ?? ""}
          allNodes={allNodes}
          currentKey={currentKey}
          onChange={(v) => onUpdateConfig({ false_next: v })}
          label={t("ifFalseAdvance")}
        />
      </div>
    </>
  );
}

// ============================================================
// set_tag
// ============================================================

interface SetTagCfg {
  mode?: "add" | "remove";
  tag_id?: string;
  next_node_key?: string;
}

function SetTagForm({
  cfg,
  allNodes,
  currentKey,
  onUpdateConfig,
  t,
}: {
  cfg: SetTagCfg;
  allNodes: BuilderNode[];
  currentKey: string;
  onUpdateConfig: (patch: Record<string, unknown>) => void;
  t: ReturnType<typeof useTranslations>;
}) {
  const tags = useUserTags();

  return (
    <>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs text-muted-foreground">{t("actionLabel")}</label>
          <Select
            value={cfg.mode ?? "add"}
            onValueChange={(v) =>
              onUpdateConfig({ mode: v as SetTagCfg["mode"] })
            }
          >
            <SelectTrigger className="bg-muted">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="add">{t("addTag")}</SelectItem>
              <SelectItem value="remove">{t("removeTag")}</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div>
          <label className="mb-1 block text-xs text-muted-foreground">{t("tagLabel")}</label>
          {tags.length > 0 ? (
            <Select
              value={cfg.tag_id ?? ""}
              onValueChange={(v) => onUpdateConfig({ tag_id: v })}
            >
              <SelectTrigger className="bg-muted">
                <SelectValue placeholder={t("pickTag")} />
              </SelectTrigger>
              <SelectContent>
                {tags.map((t) => (
                  <SelectItem key={t.id} value={t.id}>
                    {t.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : (
            <Input
              value={cfg.tag_id ?? ""}
              onChange={(e) => onUpdateConfig({ tag_id: e.target.value })}
              placeholder={t("tagUuidPlaceholder")}
              className="bg-muted font-mono text-xs"
            />
          )}
        </div>
      </div>
      <NextNodeRow
        value={cfg.next_node_key ?? ""}
        allNodes={allNodes}
        currentKey={currentKey}
        onChange={(v) => onUpdateConfig({ next_node_key: v })}
        label={t("thenAdvanceTo")}
      />
    </>
  );
}

/**
 * Shared loader for both `condition` (subject=tag) and `set_tag`.
 * Falls back to raw UUID input if the endpoint is absent on older
 * deployments — the form remains authorable in that case.
 */
function useUserTags(): UserTag[] {
  const [tags, setTags] = useState<UserTag[]>([]);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/tags").catch(() => null);
        if (!res || !res.ok) return;
        const json = (await res.json()) as { tags?: UserTag[] };
        if (!cancelled) setTags(json.tags ?? []);
      } catch {
        // Tags endpoint absent — caller falls back to raw input.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);
  return tags;
}

// ============================================================
// send_media
// ============================================================

interface SendMediaCfg {
  media_type?: "image" | "video" | "document";
  media_url?: string;
  caption?: string;
  filename?: string;
  next_node_key?: string;
}

// Mirrors the bucket's allowed_mime_types from migration 016. Kept in
// sync with the storage policy so the picker rejects unsupported files
// before they hit the network rather than failing with a confusing
// Supabase RLS / mime-type error.
const MEDIA_ACCEPT: Record<NonNullable<SendMediaCfg["media_type"]>, string> = {
  image: "image/png,image/jpeg,image/webp",
  video: "video/mp4,video/3gpp",
  document:
    "application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.presentationml.presentation,text/plain",
};

const FLOW_MEDIA_BUCKET = "flow-media";

function SendMediaForm({
  cfg,
  allNodes,
  currentKey,
  onUpdateConfig,
  t,
}: {
  cfg: SendMediaCfg;
  allNodes: BuilderNode[];
  currentKey: string;
  onUpdateConfig: (patch: Record<string, unknown>) => void;
  t: ReturnType<typeof useTranslations>;
}) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  const mediaType = cfg.media_type ?? "image";
  const isDocument = mediaType === "document";
  const displayName =
    cfg.filename ||
    (cfg.media_url ? cfg.media_url.split("/").pop() ?? "" : "");

  const handleFile = useCallback(
    async (file: File) => {
      if (file.size > MEDIA_MAX_BYTES) {
        toast.error(
          t("fileTooLarge", { size: (file.size / 1024 / 1024).toFixed(1) }),
        );
        return;
      }
      setUploading(true);
      try {
        // Account-scoped upload (path `account-<id>/...`) — see
        // uploadAccountMedia + migration 020's flow-media RLS policy.
        const { publicUrl } = await uploadAccountMedia(FLOW_MEDIA_BUCKET, file);
        // Patch all fields in one call so the form doesn't re-render
        // with a half-uploaded state.
        onUpdateConfig({
          media_url: publicUrl,
          filename: file.name,
        });
        toast.success(t("fileUploaded"));
      } catch (err) {
        const msg = err instanceof Error ? err.message : t("uploadFailed");
        toast.error(msg);
      } finally {
        setUploading(false);
      }
    },
    [onUpdateConfig, t],
  );

  const handleClear = () => {
    onUpdateConfig({ media_url: "", filename: "" });
  };

  return (
    <>
      <div>
        <label className="mb-1 block text-xs text-muted-foreground">{t("mediaTypeLabel")}</label>
        <Select
          value={mediaType}
          onValueChange={(v) => {
            // Changing type clears the existing file — the bucket
            // accepts different MIME sets per type and a previously
            // uploaded PDF can't be sent as an image.
            onUpdateConfig({
              media_type: v as NonNullable<SendMediaCfg["media_type"]>,
              media_url: "",
              filename: "",
            });
          }}
        >
          <SelectTrigger className="bg-muted">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="image">{t("imageLabel")}</SelectItem>
            <SelectItem value="video">{t("videoLabel")}</SelectItem>
            <SelectItem value="document">
              {t("documentLabel")}
            </SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div>
        <label className="mb-1 block text-xs text-muted-foreground">{t("fileLabel")}</label>
        {cfg.media_url ? (
          <div className="flex items-center gap-2 rounded-md border border-border bg-muted px-3 py-2 text-xs">
            <Paperclip className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
            <a
              href={cfg.media_url}
              target="_blank"
              rel="noopener noreferrer"
              className="min-w-0 flex-1 truncate text-foreground hover:text-cyan-300"
              title={displayName || cfg.media_url}
            >
              {displayName || cfg.media_url}
            </a>
            <button
              type="button"
              onClick={handleClear}
              className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
              aria-label={t("removeFile")}
              disabled={uploading}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            className="flex w-full items-center justify-center gap-2 rounded-md border border-dashed border-border bg-card px-3 py-4 text-xs text-muted-foreground transition-colors hover:border-border hover:bg-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-60"
          >
            {uploading ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                {t("uploading")}
              </>
            ) : (
              <>
                <Upload className="h-3.5 w-3.5" />
                {t("clickToUpload")}
              </>
            )}
          </button>
        )}
        <input
          ref={fileInputRef}
          type="file"
          accept={MEDIA_ACCEPT[mediaType]}
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void handleFile(f);
            // Reset so picking the same file twice still fires onChange.
            e.target.value = "";
          }}
        />
      </div>

      <TextRow
        label={t("captionLabel")}
        value={cfg.caption ?? ""}
        onChange={(v) => onUpdateConfig({ caption: v })}
        rows={2}
      />

      {isDocument && (
        <div>
          <label className="mb-1 block text-xs text-muted-foreground">
            {t("filenameLabel")}
          </label>
          <Input
            value={cfg.filename ?? ""}
            onChange={(e) => onUpdateConfig({ filename: e.target.value })}
            placeholder={t("filenamePlaceholder")}
            className="bg-muted text-xs"
          />
        </div>
      )}

      <NextNodeRow
        value={cfg.next_node_key ?? ""}
        allNodes={allNodes}
        currentKey={currentKey}
        onChange={(v) => onUpdateConfig({ next_node_key: v })}
        label={t("advanceAfterSending")}
      />
    </>
  );
}

// ============================================================
// Extended Forms (Typebot Full Compatibility)
// ============================================================

function EmbedForm({
  cfg,
  allNodes,
  currentKey,
  onUpdateConfig,
  t,
}: {
  cfg: { url?: string; caption?: string; next_node_key?: string };
  allNodes: BuilderNode[];
  currentKey: string;
  onUpdateConfig: (patch: Record<string, unknown>) => void;
  t: ReturnType<typeof useTranslations>;
}) {
  return (
    <>
      <TextRow
        label="URL do Embed / iFrame"
        value={cfg.url ?? ""}
        onChange={(v) => onUpdateConfig({ url: v })}
      />
      <TextRow
        label="Legenda (opcional)"
        value={cfg.caption ?? ""}
        onChange={(v) => onUpdateConfig({ caption: v })}
      />
      <NextNodeRow
        value={cfg.next_node_key ?? ""}
        allNodes={allNodes}
        currentKey={currentKey}
        onChange={(v) => onUpdateConfig({ next_node_key: v })}
        label={t("advancesTo")}
      />
    </>
  );
}

function TypedInputForm({
  type,
  cfg,
  allNodes,
  currentKey,
  onUpdateConfig,
  t,
}: {
  type: string;
  cfg: { prompt_text?: string; var_key?: string; next_node_key?: string };
  allNodes: BuilderNode[];
  currentKey: string;
  onUpdateConfig: (patch: Record<string, unknown>) => void;
  t: ReturnType<typeof useTranslations>;
}) {
  const typeLabels: Record<string, string> = {
    collect_number: "Pergunta (Número)",
    collect_email: "Pergunta (E-mail)",
    collect_phone: "Pergunta (Telefone / WhatsApp)",
    collect_date: "Pergunta (Data / Agendamento)",
    collect_file: "Instrução de Upload de Arquivo",
  };

  return (
    <>
      <TextRow
        label={typeLabels[type] || t("promptToCustomer")}
        value={cfg.prompt_text ?? ""}
        onChange={(v) => onUpdateConfig({ prompt_text: v })}
        rows={2}
      />
      <div>
        <label className="mb-1 block text-xs text-muted-foreground">
          {t("varKeyLabel")}
        </label>
        <Input
          value={cfg.var_key ?? ""}
          onChange={(e) =>
            onUpdateConfig({
              var_key: e.target.value.replace(/[^a-zA-Z0-9_]/g, ""),
            })
          }
          placeholder="ex: email, telefone, data"
          className="bg-muted font-mono text-xs"
        />
        <p className="mt-1 text-[10px] text-muted-foreground">
          Salvo em{" "}
          <code className="rounded bg-muted px-1">
            {"{{vars."}{cfg.var_key || "campo"}{"}}"}
          </code>
        </p>
      </div>
      <NextNodeRow
        value={cfg.next_node_key ?? ""}
        allNodes={allNodes}
        currentKey={currentKey}
        onChange={(v) => onUpdateConfig({ next_node_key: v })}
        label={t("advanceAfterCapture")}
      />
    </>
  );
}

function RatingForm({
  cfg,
  allNodes,
  currentKey,
  onUpdateConfig,
  t,
}: {
  cfg: { prompt_text?: string; var_key?: string; scale?: string; next_node_key?: string };
  allNodes: BuilderNode[];
  currentKey: string;
  onUpdateConfig: (patch: Record<string, unknown>) => void;
  t: ReturnType<typeof useTranslations>;
}) {
  return (
    <>
      <TextRow
        label="Pergunta da Avaliação"
        value={cfg.prompt_text ?? ""}
        onChange={(v) => onUpdateConfig({ prompt_text: v })}
        rows={2}
      />
      <div>
        <label className="mb-1 block text-xs text-muted-foreground">Escala</label>
        <Select
          value={cfg.scale || "1-5"}
          onValueChange={(v) => onUpdateConfig({ scale: v })}
        >
          <SelectTrigger className="bg-muted text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="1-5">1 a 5 Estrelas</SelectItem>
            <SelectItem value="1-10">1 a 10 (NPS)</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div>
        <label className="mb-1 block text-xs text-muted-foreground">Salvar nota em</label>
        <Input
          value={cfg.var_key ?? "nota"}
          onChange={(e) => onUpdateConfig({ var_key: e.target.value })}
          className="bg-muted font-mono text-xs"
        />
      </div>
      <NextNodeRow
        value={cfg.next_node_key ?? ""}
        allNodes={allNodes}
        currentKey={currentKey}
        onChange={(v) => onUpdateConfig({ next_node_key: v })}
        label={t("advanceAfterCapture")}
      />
    </>
  );
}

function PaymentForm({
  cfg,
  allNodes,
  currentKey,
  onUpdateConfig,
  t,
}: {
  cfg: { text?: string; amount?: number; payment_link_url?: string; var_key?: string; next_node_key?: string };
  allNodes: BuilderNode[];
  currentKey: string;
  onUpdateConfig: (patch: Record<string, unknown>) => void;
  t: ReturnType<typeof useTranslations>;
}) {
  return (
    <>
      <TextRow
        label="Mensagem de Cobrança"
        value={cfg.text ?? ""}
        onChange={(v) => onUpdateConfig({ text: v })}
      />
      <div>
        <label className="mb-1 block text-xs text-muted-foreground">Valor (R$)</label>
        <Input
          type="number"
          value={cfg.amount ?? 100}
          onChange={(e) => onUpdateConfig({ amount: parseFloat(e.target.value) || 0 })}
          className="bg-muted text-xs"
        />
      </div>
      <TextRow
        label="Link de Pagamento / Checkout (Pix, Stripe ou Asaas)"
        value={cfg.payment_link_url ?? ""}
        onChange={(v) => onUpdateConfig({ payment_link_url: v })}
      />
      <NextNodeRow
        value={cfg.next_node_key ?? ""}
        allNodes={allNodes}
        currentKey={currentKey}
        onChange={(v) => onUpdateConfig({ next_node_key: v })}
        label={t("advancesTo")}
      />
    </>
  );
}

function SetVariableForm({
  cfg,
  allNodes,
  currentKey,
  onUpdateConfig,
  t,
}: {
  cfg: { var_key?: string; value?: string; next_node_key?: string };
  allNodes: BuilderNode[];
  currentKey: string;
  onUpdateConfig: (patch: Record<string, unknown>) => void;
  t: ReturnType<typeof useTranslations>;
}) {
  return (
    <>
      <div>
        <label className="mb-1 block text-xs text-muted-foreground">Nome da Variável</label>
        <Input
          value={cfg.var_key ?? ""}
          onChange={(e) => onUpdateConfig({ var_key: e.target.value })}
          placeholder="ex: status_lead, plano_escolhido"
          className="bg-muted font-mono text-xs"
        />
      </div>
      <TextRow
        label="Valor a Atribuir (suporta {{vars.x}})"
        value={cfg.value ?? ""}
        onChange={(v) => onUpdateConfig({ value: v })}
      />
      <NextNodeRow
        value={cfg.next_node_key ?? ""}
        allNodes={allNodes}
        currentKey={currentKey}
        onChange={(v) => onUpdateConfig({ next_node_key: v })}
        label={t("advancesTo")}
      />
    </>
  );
}

function WaitDelayForm({
  cfg,
  allNodes,
  currentKey,
  onUpdateConfig,
  t,
}: {
  cfg: { delay_seconds?: number; show_typing?: boolean; next_node_key?: string };
  allNodes: BuilderNode[];
  currentKey: string;
  onUpdateConfig: (patch: Record<string, unknown>) => void;
  t: ReturnType<typeof useTranslations>;
}) {
  return (
    <>
      <div>
        <label className="mb-1 block text-xs text-muted-foreground">Tempo de Espera (segundos)</label>
        <Input
          type="number"
          min={1}
          max={60}
          value={cfg.delay_seconds ?? 2}
          onChange={(e) => onUpdateConfig({ delay_seconds: parseInt(e.target.value, 10) || 1 })}
          className="bg-muted text-xs"
        />
      </div>
      <div className="flex items-center gap-2 pt-1">
        <input
          type="checkbox"
          id="show_typing"
          checked={cfg.show_typing ?? true}
          onChange={(e) => onUpdateConfig({ show_typing: e.target.checked })}
          className="rounded border-border accent-primary"
        />
        <label htmlFor="show_typing" className="text-xs text-foreground cursor-pointer">
          Simular status &quot;digitando...&quot; durante a pausa
        </label>
      </div>
      <NextNodeRow
        value={cfg.next_node_key ?? ""}
        allNodes={allNodes}
        currentKey={currentKey}
        onChange={(v) => onUpdateConfig({ next_node_key: v })}
        label={t("advancesTo")}
      />
    </>
  );
}

function RedirectForm({
  cfg,
  allNodes,
  currentKey,
  onUpdateConfig,
  t,
}: {
  cfg: { url?: string; open_in_new_tab?: boolean; next_node_key?: string };
  allNodes: BuilderNode[];
  currentKey: string;
  onUpdateConfig: (patch: Record<string, unknown>) => void;
  t: ReturnType<typeof useTranslations>;
}) {
  return (
    <>
      <TextRow
        label="URL de Destino"
        value={cfg.url ?? ""}
        onChange={(v) => onUpdateConfig({ url: v })}
      />
      <div className="flex items-center gap-2 pt-1">
        <input
          type="checkbox"
          id="open_tab"
          checked={cfg.open_in_new_tab ?? true}
          onChange={(e) => onUpdateConfig({ open_in_new_tab: e.target.checked })}
          className="rounded border-border accent-primary"
        />
        <label htmlFor="open_tab" className="text-xs text-foreground cursor-pointer">
          Abrir em nova aba do navegador
        </label>
      </div>
      <NextNodeRow
        value={cfg.next_node_key ?? ""}
        allNodes={allNodes}
        currentKey={currentKey}
        onChange={(v) => onUpdateConfig({ next_node_key: v })}
        label={t("advancesTo")}
      />
    </>
  );
}

function CodeScriptForm({
  cfg,
  allNodes,
  currentKey,
  onUpdateConfig,
  t,
}: {
  cfg: { code?: string; output_var?: string; next_node_key?: string };
  allNodes: BuilderNode[];
  currentKey: string;
  onUpdateConfig: (patch: Record<string, unknown>) => void;
  t: ReturnType<typeof useTranslations>;
}) {
  return (
    <>
      <TextRow
        label="Código JavaScript Customizado"
        value={cfg.code ?? ""}
        onChange={(v) => onUpdateConfig({ code: v })}
        rows={4}
      />
      <div>
        <label className="mb-1 block text-xs text-muted-foreground">Gravar retorno em</label>
        <Input
          value={cfg.output_var ?? "script_result"}
          onChange={(e) => onUpdateConfig({ output_var: e.target.value })}
          className="bg-muted font-mono text-xs"
        />
      </div>
      <NextNodeRow
        value={cfg.next_node_key ?? ""}
        allNodes={allNodes}
        currentKey={currentKey}
        onChange={(v) => onUpdateConfig({ next_node_key: v })}
        label={t("advancesTo")}
      />
    </>
  );
}

function WebhookForm({
  cfg,
  allNodes,
  currentKey,
  onUpdateConfig,
  t,
}: {
  cfg: {
    url?: string;
    method?: string;
    headers?: Array<{ key: string; value: string }>;
    body_json?: string;
    next_node_key?: string;
  };
  allNodes: BuilderNode[];
  currentKey: string;
  onUpdateConfig: (patch: Record<string, unknown>) => void;
  t: ReturnType<typeof useTranslations>;
}) {
  return (
    <>
      <div className="grid grid-cols-3 gap-2">
        <div>
          <label className="mb-1 block text-xs text-muted-foreground">Método</label>
          <Select
            value={cfg.method || "POST"}
            onValueChange={(v) => onUpdateConfig({ method: v })}
          >
            <SelectTrigger className="bg-muted text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="POST">POST</SelectItem>
              <SelectItem value="GET">GET</SelectItem>
              <SelectItem value="PUT">PUT</SelectItem>
              <SelectItem value="PATCH">PATCH</SelectItem>
              <SelectItem value="DELETE">DELETE</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="col-span-2">
          <TextRow
            label="URL do Endpoint"
            value={cfg.url ?? ""}
            onChange={(v) => onUpdateConfig({ url: v })}
          />
        </div>
      </div>
      <TextRow
        label="Corpo da Requisição JSON (suporta {{vars.x}})"
        value={cfg.body_json ?? "{\n  \"lead\": \"{{name}}\"\n}"}
        onChange={(v) => onUpdateConfig({ body_json: v })}
        rows={4}
      />
      <NextNodeRow
        value={cfg.next_node_key ?? ""}
        allNodes={allNodes}
        currentKey={currentKey}
        onChange={(v) => onUpdateConfig({ next_node_key: v })}
        label={t("advancesTo")}
      />
    </>
  );
}

function AiChatForm({
  cfg,
  allNodes,
  currentKey,
  onUpdateConfig,
  t,
}: {
  cfg: {
    system_prompt?: string;
    user_prompt?: string;
    model?: string;
    save_to_var?: string;
    next_node_key?: string;
  };
  allNodes: BuilderNode[];
  currentKey: string;
  onUpdateConfig: (patch: Record<string, unknown>) => void;
  t: ReturnType<typeof useTranslations>;
}) {
  const [creditInfo, setCreditInfo] = useState<{
    usePlatformCredits: boolean;
    remainingTokens?: number;
    allocatedTokens?: number;
    provider?: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/ai/config')
      .then((res) => res.json())
      .then((data) => {
        if (!active || !data) return;
        const usePlatform = !!data.use_platform_credits;
        const remaining = data.freellm_credits?.remainingTokens;
        setCreditInfo({
          usePlatformCredits: usePlatform,
          remainingTokens: remaining,
          allocatedTokens: data.freellm_credits?.allocatedTokens,
          provider: data.provider,
        });
        if (!cfg.model || cfg.model === 'gpt-4o') {
          if (usePlatform || data.provider === 'freellm') {
            onUpdateConfig({ model: 'freellm' });
          }
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  return (
    <>
      {creditInfo?.usePlatformCredits && (
        <div className="flex items-center gap-1.5 rounded-lg border border-primary/30 bg-primary/10 px-2.5 py-1.5 text-xs text-primary">
          <Sparkles className="size-3.5 shrink-0" />
          <span>
            <strong>Créditos Mega Admin Ativos:</strong>{' '}
            {creditInfo.remainingTokens != null
              ? `${creditInfo.remainingTokens.toLocaleString('pt-BR')} tokens disponíveis`
              : 'Pool da Plataforma Liberado'}
          </span>
        </div>
      )}
      <div>
        <label className="mb-1 block text-xs text-muted-foreground">Modelo de IA</label>
        <Select
          value={cfg.model || "freellm"}
          onValueChange={(v) => onUpdateConfig({ model: v })}
        >
          <SelectTrigger className="bg-muted text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="freellm">⭐ WooTech FreeLLM (Créditos da Plataforma / auto)</SelectItem>
            <SelectItem value="freellm:chat">WooTech FreeLLM — Chat (/v1/chat/completions)</SelectItem>
            <SelectItem value="freellm:responses">WooTech FreeLLM — Respostas (/v1/responses)</SelectItem>
            <SelectItem value="freellm:messages">WooTech FreeLLM — Mensagens Claude (/v1/messages)</SelectItem>
            <SelectItem value="gpt-4o">OpenAI GPT-4o (Mais Preciso)</SelectItem>
            <SelectItem value="gpt-4o-mini">OpenAI GPT-4o Mini (Rápido)</SelectItem>
            <SelectItem value="gemini-1.5-flash">Google Gemini 1.5 Flash</SelectItem>
            <SelectItem value="gemini-1.5-pro">Google Gemini 1.5 Pro</SelectItem>
            <SelectItem value="claude-3-5-sonnet">Anthropic Claude 3.5 Sonnet</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <TextRow
        label="Prompt de Sistema (Instruções e Personalidade da IA)"
        value={cfg.system_prompt ?? ""}
        onChange={(v) => onUpdateConfig({ system_prompt: v })}
        rows={3}
      />
      <TextRow
        label="Mensagem de Entrada (padrão: {{last_user_message}})"
        value={cfg.user_prompt ?? "{{last_user_message}}"}
        onChange={(v) => onUpdateConfig({ user_prompt: v })}
      />
      <div>
        <label className="mb-1 block text-xs text-muted-foreground">Salvar Resposta da IA em</label>
        <Input
          value={cfg.save_to_var ?? "resposta_ia"}
          onChange={(e) => onUpdateConfig({ save_to_var: e.target.value })}
          className="bg-muted font-mono text-xs"
        />
      </div>
      <NextNodeRow
        value={cfg.next_node_key ?? ""}
        allNodes={allNodes}
        currentKey={currentKey}
        onChange={(v) => onUpdateConfig({ next_node_key: v })}
        label={t("advancesTo")}
      />
    </>
  );
}

function CrmLeadForm({
  cfg,
  allNodes,
  currentKey,
  onUpdateConfig,
  t,
}: {
  cfg: { deal_title?: string; value?: number; next_node_key?: string };
  allNodes: BuilderNode[];
  currentKey: string;
  onUpdateConfig: (patch: Record<string, unknown>) => void;
  t: ReturnType<typeof useTranslations>;
}) {
  return (
    <>
      <TextRow
        label="Título do Negócio no CRM (ex: Lead: {{name}})"
        value={cfg.deal_title ?? "Lead Funil: {{name}}"}
        onChange={(v) => onUpdateConfig({ deal_title: v })}
      />
      <div>
        <label className="mb-1 block text-xs text-muted-foreground">Valor Estimado do Negócio (R$)</label>
        <Input
          type="number"
          value={cfg.value ?? 0}
          onChange={(e) => onUpdateConfig({ value: parseFloat(e.target.value) || 0 })}
          className="bg-muted text-xs"
        />
      </div>
      <NextNodeRow
        value={cfg.next_node_key ?? ""}
        allNodes={allNodes}
        currentKey={currentKey}
        onChange={(v) => onUpdateConfig({ next_node_key: v })}
        label={t("advancesTo")}
      />
    </>
  );
}

function SendEmailForm({
  cfg,
  allNodes,
  currentKey,
  onUpdateConfig,
  t,
}: {
  cfg: { to_email?: string; subject?: string; body_text?: string; next_node_key?: string };
  allNodes: BuilderNode[];
  currentKey: string;
  onUpdateConfig: (patch: Record<string, unknown>) => void;
  t: ReturnType<typeof useTranslations>;
}) {
  return (
    <>
      <TextRow
        label="Destinatário do E-mail"
        value={cfg.to_email ?? ""}
        onChange={(v) => onUpdateConfig({ to_email: v })}
      />
      <TextRow
        label="Assunto do E-mail"
        value={cfg.subject ?? ""}
        onChange={(v) => onUpdateConfig({ subject: v })}
      />
      <TextRow
        label="Corpo da Mensagem (suporta {{vars.x}})"
        value={cfg.body_text ?? ""}
        onChange={(v) => onUpdateConfig({ body_text: v })}
        rows={3}
      />
      <NextNodeRow
        value={cfg.next_node_key ?? ""}
        allNodes={allNodes}
        currentKey={currentKey}
        onChange={(v) => onUpdateConfig({ next_node_key: v })}
        label={t("advancesTo")}
      />
    </>
  );
}

function GoogleSheetsForm({
  cfg,
  allNodes,
  currentKey,
  onUpdateConfig,
  t,
}: {
  cfg: { spreadsheet_id?: string; sheet_name?: string; action?: string; next_node_key?: string };
  allNodes: BuilderNode[];
  currentKey: string;
  onUpdateConfig: (patch: Record<string, unknown>) => void;
  t: ReturnType<typeof useTranslations>;
}) {
  return (
    <>
      <TextRow
        label="ID ou URL da Planilha Google"
        value={cfg.spreadsheet_id ?? ""}
        onChange={(v) => onUpdateConfig({ spreadsheet_id: v })}
      />
      <TextRow
        label="Nome da Aba (ex: Página1 ou Leads)"
        value={cfg.sheet_name ?? "Página1"}
        onChange={(v) => onUpdateConfig({ sheet_name: v })}
      />
      <div>
        <label className="mb-1 block text-xs text-muted-foreground">Ação</label>
        <Select
          value={cfg.action || "append_row"}
          onValueChange={(v) => onUpdateConfig({ action: v })}
        >
          <SelectTrigger className="bg-muted text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="append_row">Adicionar Nova Linha</SelectItem>
            <SelectItem value="update_row">Atualizar Linha Existente</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <NextNodeRow
        value={cfg.next_node_key ?? ""}
        allNodes={allNodes}
        currentKey={currentKey}
        onChange={(v) => onUpdateConfig({ next_node_key: v })}
        label={t("advancesTo")}
      />
    </>
  );
}

function AbSplitForm({
  cfg,
  allNodes,
  currentKey,
  onUpdateConfig,
}: {
  cfg: {
    split_percentage?: number;
    branch_a_label?: string;
    branch_a_next_node_key?: string;
    branch_b_label?: string;
    branch_b_next_node_key?: string;
  };
  allNodes: BuilderNode[];
  currentKey: string;
  onUpdateConfig: (patch: Record<string, unknown>) => void;
}) {
  const split = typeof cfg.split_percentage === "number" ? cfg.split_percentage : 50;

  return (
    <div className="flex flex-col gap-4">
      <div>
        <div className="flex items-center justify-between text-xs mb-1.5">
          <span className="font-medium text-foreground">Distribuição de Tráfego</span>
          <span className="font-mono text-primary font-bold">{split}% A / {100 - split}% B</span>
        </div>
        <div className="flex items-center gap-3">
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={split}
            onChange={(e) => onUpdateConfig({ split_percentage: Number(e.target.value) })}
            className="w-full accent-primary h-2 bg-muted rounded-lg cursor-pointer"
          />
        </div>
        <div className="w-full h-2.5 rounded-full bg-muted overflow-hidden flex mt-2 border border-border/50">
          <div
            className="bg-primary transition-all duration-150"
            style={{ width: `${split}%` }}
          />
          <div
            className="bg-muted-foreground/30 transition-all duration-150"
            style={{ width: `${100 - split}%` }}
          />
        </div>
      </div>

      {/* Branch A */}
      <div className="p-3 rounded-xl border border-primary/30 bg-primary/5 flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-primary">Ramificação A ({split}%)</span>
        </div>
        <TextRow
          label="Identificador / Rótulo da Variante A"
          value={cfg.branch_a_label ?? "Variante A (Oferta Direta)"}
          onChange={(v) => onUpdateConfig({ branch_a_label: v })}
        />
        <NextNodeRow
          value={cfg.branch_a_next_node_key ?? ""}
          allNodes={allNodes}
          currentKey={currentKey}
          onChange={(v) => onUpdateConfig({ branch_a_next_node_key: v })}
          label="Avançar para o bloco"
        />
      </div>

      {/* Branch B */}
      <div className="p-3 rounded-xl border border-border/60 bg-muted/20 flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-foreground">Ramificação B ({100 - split}%)</span>
        </div>
        <TextRow
          label="Identificador / Rótulo da Variante B"
          value={cfg.branch_b_label ?? "Variante B (Storytelling)"}
          onChange={(v) => onUpdateConfig({ branch_b_label: v })}
        />
        <NextNodeRow
          value={cfg.branch_b_next_node_key ?? ""}
          allNodes={allNodes}
          currentKey={currentKey}
          onChange={(v) => onUpdateConfig({ branch_b_next_node_key: v })}
          label="Avançar para o bloco"
        />
      </div>
    </div>
  );
}

function MetaFlowForm({
  cfg,
  allNodes,
  currentKey,
  onUpdateConfig,
  t,
}: {
  cfg: {
    flow_id?: string;
    flow_cta?: string;
    body_text?: string;
    screen_id?: string;
    next_node_key?: string;
    title?: string;
    description?: string;
    submit_label?: string;
    success_message?: string;
    fields?: Array<{
      id: string;
      label: string;
      type: string;
      required?: boolean;
      placeholder?: string;
      map_to_contact_field?: string;
    }>;
  };
  allNodes: BuilderNode[];
  currentKey: string;
  onUpdateConfig: (patch: Record<string, unknown>) => void;
  t: ReturnType<typeof useTranslations>;
}) {
  const fields = cfg.fields || [];

  const addField = () => {
    const nextIdx = fields.length + 1;
    const newField = {
      id: `campo_${nextIdx}`,
      label: `Pergunta ${nextIdx}`,
      type: "text",
      required: true,
      placeholder: "",
    };
    onUpdateConfig({ fields: [...fields, newField] });
  };

  const updateField = (index: number, patch: Partial<(typeof fields)[number]>) => {
    const next = [...fields];
    next[index] = { ...next[index], ...patch };
    onUpdateConfig({ fields: next });
  };

  const removeField = (index: number) => {
    onUpdateConfig({ fields: fields.filter((_, i) => i !== index) });
  };

  return (
    <>
      <TextRow
        label="Texto da Mensagem no WhatsApp (com link do formulário)"
        value={cfg.body_text ?? "Por favor, preencha o formulário abaixo para prosseguirmos:"}
        onChange={(v) => onUpdateConfig({ body_text: v })}
        rows={3}
      />
      <TextRow
        label="Texto do Botão CTA (ex: Abrir Formulário)"
        value={cfg.flow_cta ?? "Preencher Formulário"}
        onChange={(v) => onUpdateConfig({ flow_cta: v })}
      />

      <div className="pt-2 pb-1 border-t border-slate-100 dark:border-zinc-800">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              Campos do Formulário Webview (WooChat API & Meta)
            </h4>
            <p className="text-[11px] text-slate-500">
              Campos interativos exibidos na tela do celular do cliente.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={addField}
            className="h-7 text-xs gap-1 border-primary/40 text-primary hover:bg-primary/5"
          >
            <Plus className="w-3.5 h-3.5" />
            Adicionar Campo
          </Button>
        </div>

        {fields.length === 0 ? (
          <div className="p-4 rounded-xl border border-dashed border-slate-200 dark:border-zinc-800 text-center space-y-1">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Nenhum campo personalizado adicionado.
            </p>
            <Button
              type="button"
              variant="link"
              size="sm"
              onClick={addField}
              className="text-xs text-primary"
            >
              + Adicionar primeiro campo
            </Button>
          </div>
        ) : (
          <div className="space-y-3">
            {fields.map((f, idx) => (
              <div
                key={f.id || idx}
                className="p-3 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50/50 dark:bg-zinc-900/40 space-y-2.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex-1">
                    <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                      Rótulo da Pergunta
                    </label>
                    <Input
                      value={f.label}
                      onChange={(e) => updateField(idx, { label: e.target.value })}
                      className="h-8 text-xs mt-1"
                      placeholder="ex: Qual é o seu nome completo?"
                    />
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => removeField(idx)}
                    className="h-8 w-8 p-0 text-slate-400 hover:text-red-500 mt-5 shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                      Tipo de Campo
                    </label>
                    <Select
                      value={f.type || "text"}
                      onValueChange={(v) => updateField(idx, { type: v || "text" })}
                    >
                      <SelectTrigger className="h-8 text-xs mt-1">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="text">Texto Curto</SelectItem>
                        <SelectItem value="email">E-mail</SelectItem>
                        <SelectItem value="phone">Celular (WhatsApp)</SelectItem>
                        <SelectItem value="cpf_cnpj">CPF / CNPJ</SelectItem>
                        <SelectItem value="number">Número</SelectItem>
                        <SelectItem value="date">Data (Agendamento)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div>
                    <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                      Mapear para Contato
                    </label>
                    <Select
                      value={f.map_to_contact_field || "none"}
                      onValueChange={(v) =>
                        updateField(idx, {
                          map_to_contact_field: !v || v === "none" ? undefined : v,
                        })
                      }
                    >
                      <SelectTrigger className="h-8 text-xs mt-1">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">Variável Apenas</SelectItem>
                        <SelectItem value="name">Nome do Contato</SelectItem>
                        <SelectItem value="email">E-mail do Contato</SelectItem>
                        <SelectItem value="phone">Telefone do Contato</SelectItem>
                        <SelectItem value="company">Empresa do Contato</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="checkbox"
                    id={`req_${idx}`}
                    checked={f.required ?? true}
                    onChange={(e) => updateField(idx, { required: e.target.checked })}
                    className="rounded border-slate-300 text-primary focus:ring-primary h-3.5 w-3.5"
                  />
                  <label htmlFor={`req_${idx}`} className="text-[11px] text-slate-600 dark:text-slate-400 cursor-pointer">
                    Campo de preenchimento obrigatório
                  </label>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="pt-2 border-t border-slate-100 dark:border-zinc-800 space-y-3">
        <TextRow
          label="Título da Página do Formulário"
          value={cfg.title ?? "Formulário de Atendimento"}
          onChange={(v) => onUpdateConfig({ title: v })}
        />
        <TextRow
          label="Texto do Botão de Envio"
          value={cfg.submit_label ?? "Enviar Informações"}
          onChange={(v) => onUpdateConfig({ submit_label: v })}
        />
        <TextRow
          label="Mensagem no WhatsApp após envio (opcional)"
          value={cfg.success_message ?? "Obrigado! Seus dados foram recebidos com sucesso."}
          onChange={(v) => onUpdateConfig({ success_message: v })}
        />
      </div>

      <NextNodeRow
        value={cfg.next_node_key ?? ""}
        allNodes={allNodes}
        currentKey={currentKey}
        onChange={(v) => onUpdateConfig({ next_node_key: v })}
        label={t("advancesTo")}
      />
    </>
  );
}
