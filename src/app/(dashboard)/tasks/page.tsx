"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import type { Task } from "@/types";
import { CheckSquare, ClipboardList, Loader2, Plus, Trash2 } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { ptBR, enUS } from "date-fns/locale";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { useTranslations } from "next-intl";
import { getAppLocale } from "@/lib/i18n/translate";

import {
  createTask,
  deleteTask,
  setTaskStatus,
  type TaskPriority,
} from "@/lib/tasks/tasks";

type Filter = "all" | "pending" | "done";

const DATE_LOCALE = getAppLocale() === "pt-BR" ? ptBR : enUS;

const PRIORITY_BADGE: Record<TaskPriority, string> = {
  low: "border-border bg-muted text-muted-foreground",
  normal: "border-primary/30 bg-primary/10 text-primary",
  high: "border-destructive/30 bg-destructive/10 text-destructive",
};

export default function TasksPage() {
  const t = useTranslations("Tasks");
  const { accountId } = useAuth();
  const supabase = createClient();

  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [filter, setFilter] = useState<Filter>("all");

  const [formOpen, setFormOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [dueAt, setDueAt] = useState("");
  const [priority, setPriority] = useState<TaskPriority>("normal");
  const [creating, setCreating] = useState(false);

  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!accountId) return;
    const { data, error: fetchErr } = await supabase
      .from("tasks")
      .select("*")
      .eq("account_id", accountId)
      .order("created_at", { ascending: false })
      .limit(200);
    if (fetchErr) {
      setError(fetchErr.message);
      return;
    }
    setTasks((data ?? []) as Task[]);
  }, [accountId, supabase]);

  useEffect(() => {
    load();
  }, [load]);

  // Realtime — a colleague creating / completing a task shows up live.
  useEffect(() => {
    const channel = supabase
      .channel("tasks-page")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "tasks" },
        (payload) => {
          if (payload.eventType === "INSERT") {
            const row = payload.new as Task;
            setTasks((prev) => {
              if (!prev) return [row];
              if (prev.some((x) => x.id === row.id)) return prev;
              return [row, ...prev];
            });
          } else if (payload.eventType === "UPDATE") {
            const row = payload.new as Task;
            setTasks((prev) =>
              prev?.map((x) => (x.id === row.id ? { ...x, ...row } : x)) ?? prev,
            );
          } else if (payload.eventType === "DELETE") {
            const oldRow = payload.old as Partial<Task>;
            setTasks((prev) => prev?.filter((x) => x.id !== oldRow.id) ?? prev);
          }
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [supabase]);

  const handleToggle = useCallback(
    async (task: Task) => {
      if (!accountId) return;
      const next: Task["status"] = task.status === "done" ? "pending" : "done";
      setBusyId(task.id);
      // Optimistic — the box flips instantly; revert on failure.
      setTasks((prev) =>
        prev?.map((x) =>
          x.id === task.id
            ? { ...x, status: next, completed_at: next === "done" ? new Date().toISOString() : null }
            : x,
        ) ?? prev,
      );
      const ok = await setTaskStatus(supabase, {
        accountId,
        taskId: task.id,
        status: next,
      });
      setBusyId(null);
      if (!ok) {
        toast.error(t("updateFailed"));
        setTasks((prev) =>
          prev?.map((x) => (x.id === task.id ? { ...x, status: task.status } : x)) ?? prev,
        );
      }
    },
    [accountId, supabase, t],
  );

  const handleDelete = useCallback(
    async (task: Task) => {
      if (!accountId) return;
      setBusyId(task.id);
      const removed = task;
      setTasks((prev) => prev?.filter((x) => x.id !== task.id) ?? prev);
      const ok = await deleteTask(supabase, { accountId, taskId: task.id });
      setBusyId(null);
      if (!ok) {
        setTasks((prev) =>
          prev ? [...prev, removed] : [removed],
        );
        toast.error(t("deleteFailed"));
      }
    },
    [accountId, supabase, t],
  );

  const resetForm = () => {
    setTitle("");
    setDueAt("");
    setPriority("normal");
  };

  const handleCreate = useCallback(async () => {
    if (!accountId) return;
    const { data } = await supabase.auth.getUser();
    const user = data.user ?? null;
    if (!user) return;

    setCreating(true);
    try {
      const created = await createTask(supabase, {
        accountId,
        userId: user.id,
        title,
        dueAt: dueAt ? new Date(dueAt).toISOString() : null,
        priority,
      });
      if (created.id) {
        resetForm();
        setFormOpen(false);
        toast.success(t("createdToast"));
        load();
      }
    } catch (err) {
      toast.error((err as { message?: string }).message ?? t("createFailed"));
    } finally {
      setCreating(false);
    }
  }, [accountId, supabase, title, dueAt, priority, t, load]);

  const visibleTasks = tasks?.filter((task) => {
    if (filter === "pending") return task.status === "pending";
    if (filter === "done") return task.status === "done";
    return true;
  }) ?? [];

  const pendingCount = tasks?.filter((x) => x.status === "pending").length ?? 0;

  if (error) {
    return (
      <div className="flex h-64 flex-col items-center justify-center gap-2">
        <p className="text-sm text-destructive">{error}</p>
        <Button variant="outline" onClick={() => window.location.reload()}>
          {t("retry")}
        </Button>
      </div>
    );
  }

  if (tasks === null) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-foreground">{t("title")}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{t("description")}</p>
        </div>
        <Button
          onClick={() => {
            resetForm();
            setFormOpen((v) => !v);
          }}
          className="bg-primary text-primary-foreground hover:bg-primary/90"
        >
          <Plus className="mr-1 h-4 w-4" />
          {t("newTask")}
        </Button>
      </div>

      {formOpen && (
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Label className="text-muted-foreground">{t("titleLabel")}</Label>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={t("titlePlaceholder")}
                className="mt-1.5 bg-muted border-border text-foreground"
                onKeyDown={(e) => {
                  if (e.key === "Enter" && title.trim()) handleCreate();
                }}
              />
            </div>
            <div>
              <Label className="text-muted-foreground">{t("dueLabel")}</Label>
              <Input
                type="datetime-local"
                value={dueAt}
                onChange={(e) => setDueAt(e.target.value)}
                className="mt-1.5 bg-muted border-border text-foreground"
              />
            </div>
            <div>
              <Label className="text-muted-foreground">{t("priorityLabel")}</Label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as TaskPriority)}
                className="mt-1.5 w-full rounded-md border border-input bg-muted px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
              >
                <option value="low">{t("priority.low")}</option>
                <option value="normal">{t("priority.normal")}</option>
                <option value="high">{t("priority.high")}</option>
              </select>
            </div>
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <Button
              variant="outline"
              onClick={() => setFormOpen(false)}
              className="border-border text-muted-foreground hover:bg-muted"
            >
              {t("cancel")}
            </Button>
            <Button
              onClick={handleCreate}
              disabled={creating || !title.trim()}
              className="bg-primary text-primary-foreground hover:bg-primary/90"
            >
              {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {t("createBtn")}
            </Button>
          </div>
        </div>
      )}

      {/* Status filter */}
      <div className="flex items-center gap-2">
        {(["all", "pending", "done"] as const).map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setFilter(f)}
            className={cn(
              "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
              filter === f
                ? "border-primary/40 bg-primary/10 text-primary"
                : "border-border bg-card text-muted-foreground hover:bg-muted",
            )}
          >
            {t(`filter.${f}`)}
            {f === "pending" && pendingCount > 0 ? ` (${pendingCount})` : null}
          </button>
        ))}
      </div>

      {visibleTasks.length === 0 ? (
        <div className="flex h-48 flex-col items-center justify-center rounded-xl border border-dashed border-border bg-muted/40">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10">
            <ClipboardList className="h-6 w-6 text-primary" />
          </div>
          <p className="mt-3 text-sm font-medium text-foreground">
            {filter === "all" ? t("emptyTitle") : t("emptyFiltered")}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">{t("emptyDesc")}</p>
        </div>
      ) : (
        <ul className="space-y-2">
          {visibleTasks.map((task) => {
            const isDone = task.status === "done";
            const overdue =
              !isDone &&
              !!task.due_at &&
              new Date(task.due_at).getTime() < Date.now();
            return (
              <li
                key={task.id}
                className={cn(
                  "flex items-start gap-3 rounded-xl border p-4 transition-colors",
                  isDone ? "border-border bg-card/50" : "border-border bg-card",
                )}
              >
                <Checkbox
                  className="mt-0.5"
                  checked={isDone}
                  disabled={busyId === task.id}
                  onCheckedChange={() => handleToggle(task)}
                  aria-label={t("toggleDone")}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {isDone ? (
                      <CheckSquare className="h-4 w-4 text-primary" />
                    ) : null}
                    <span
                      className={cn(
                        "truncate text-sm font-medium",
                        isDone
                          ? "text-muted-foreground line-through"
                          : "text-foreground",
                      )}
                    >
                      {task.title}
                    </span>
                    <span
                      className={cn(
                        "inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider",
                        PRIORITY_BADGE[task.priority],
                      )}
                    >
                      {t(`priority.${task.priority}`)}
                    </span>
                    {overdue && (
                      <span className="text-[11px] font-medium text-destructive">
                        {t("overdue")}
                      </span>
                    )}
                  </div>
                  {task.notes ? (
                    <p className="mt-0.5 truncate text-xs text-muted-foreground">
                      {task.notes}
                    </p>
                  ) : null}
                  <p className="mt-1 text-[11px] text-muted-foreground/70">
                    {task.due_at
                      ? t("due", {
                          when: formatDistanceToNow(new Date(task.due_at), {
                            addSuffix: true,
                            locale: DATE_LOCALE,
                          }),
                        })
                      : t("noDue")}
                    {" · "}
                    {formatDistanceToNow(new Date(task.created_at), {
                      addSuffix: true,
                      locale: DATE_LOCALE,
                    })}
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={busyId === task.id}
                  onClick={() => handleDelete(task)}
                  className="text-muted-foreground hover:text-destructive"
                  aria-label={t("deleteTask")}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}