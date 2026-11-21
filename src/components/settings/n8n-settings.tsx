'use client';

// ============================================================
// N8nSettings — Settings → n8n
//
// The customer's own n8n instance, wired into the CRM.
//
// Three cards, in the order the customer needs them:
//
//   1. Connection  — the instance URL + the API key n8n issued
//                    ("a url e a senha"). The key is stored
//                    AES-256-GCM-encrypted; the UI only ever shows a
//                    masked tail, so the field is left blank on
//                    purpose once a key is saved.
//   2. Workflows   — the live list of the customer's workflows, and
//                    which ones Woodesk may trigger ("selecionar os
//                    seus fluxos"). Picking a workflow opens a dialog
//                    where the CRM events it should react to are
//                    chosen.
//   3. Executions  — the dispatch log: what was pushed to n8n, when,
//                    and whether it worked.
//
// Admin+ can change everything; other members see the connection
// status and the log, read-only.
// ============================================================

import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Plug,
  PlugZap,
  RefreshCw,
  Send,
  Trash2,
  Zap,
} from 'lucide-react';
import { useTranslations } from 'next-intl';

import { useAuth } from '@/hooks/use-auth';
import { canEditSettings } from '@/lib/auth/roles';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { SettingsPanelHead } from './settings-panel-head';
import { N8N_EVENTS, type N8nEvent } from '@/lib/n8n/events';

const MASKED_KEY = '••••••••••••••••';

interface N8nConnection {
  id: string;
  baseUrl: string;
  webhookBaseUrl: string | null;
  apiKeyMasked: string;
  hasApiKey: boolean;
  isActive: boolean;
  lastVerifiedAt: string | null;
  lastError: string | null;
  createdAt: string;
}

interface N8nWorkflowRow {
  id: string;
  name: string;
  active: boolean;
  tags: string[];
  triggerType: 'webhook' | 'schedule' | 'manual' | 'other';
  triggerPath: string | null;
  triggerMethod: 'GET' | 'POST';
  dispatchable: boolean;
  selected: boolean;
  selectionId: string | null;
  events: string[];
  isEnabled: boolean;
  lastTriggeredAt: string | null;
  triggerCount: number;
  failureCount: number;
  /**
   * The NAME of the custom header this workflow's webhook asks for.
   * The value is encrypted and never reaches the browser.
   */
  webhookHeaderName: string | null;
  /** The workflow no longer exists on the customer's n8n instance. */
  missing: boolean;
}

interface N8nExecutionRow {
  id: string;
  workflowId: string;
  event: string | null;
  status: 'success' | 'failed';
  statusCode: number | null;
  error: string | null;
  durationMs: number | null;
  createdAt: string;
}

function fmtDate(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function N8nSettings() {
  const { accountId, accountRole, profileLoading } = useAuth();
  const canEdit = accountRole ? canEditSettings(accountRole) : false;
  const t = useTranslations('Settings.n8n');

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [syncing, setSyncing] = useState(false);

  const [connection, setConnection] = useState<N8nConnection | null>(null);
  const [baseUrl, setBaseUrl] = useState('');
  const [webhookBaseUrl, setWebhookBaseUrl] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [keyEdited, setKeyEdited] = useState(false);

  const [workflows, setWorkflows] = useState<N8nWorkflowRow[]>([]);
  const [executions, setExecutions] = useState<N8nExecutionRow[]>([]);

  const [dialogWorkflow, setDialogWorkflow] = useState<N8nWorkflowRow | null>(
    null
  );

  // Guard keyed on the account so an in-place account switch refetches
  // instead of showing the previous account's instance.
  const loadedAccountIdRef = useRef<string | null>(null);

  const loadConnection = useCallback(async () => {
    const res = await fetch('/api/n8n/connection', { cache: 'no-store' });
    if (!res.ok) {
      const payload = await res.json().catch(() => ({}));
      toast.error(payload.error || t('loadFailed'));
      return null;
    }
    const data = (await res.json()) as { connection: N8nConnection | null };
    setConnection(data.connection);
    if (data.connection) {
      setBaseUrl(data.connection.baseUrl);
      setWebhookBaseUrl(data.connection.webhookBaseUrl ?? '');
      setApiKey(MASKED_KEY);
      setKeyEdited(false);
    } else {
      setBaseUrl('');
      setWebhookBaseUrl('');
      setApiKey('');
      setKeyEdited(false);
    }
    return data.connection;
  }, [t]);

  const loadWorkflows = useCallback(async () => {
    const res = await fetch('/api/n8n/workflows', { cache: 'no-store' });
    if (!res.ok) {
      // A missing connection (400) or a role below admin (403) is a
      // normal state, not an error worth a toast.
      if (res.status !== 400 && res.status !== 403) {
        const payload = await res.json().catch(() => ({}));
        toast.error(payload.error || t('workflowsLoadFailed'));
      }
      setWorkflows([]);
      return;
    }
    const data = (await res.json()) as { workflows: N8nWorkflowRow[] };
    setWorkflows(data.workflows);
  }, [t]);

  const loadExecutions = useCallback(async () => {
    const res = await fetch('/api/n8n/executions?limit=20', {
      cache: 'no-store',
    });
    if (!res.ok) return;
    const data = (await res.json()) as { executions: N8nExecutionRow[] };
    setExecutions(data.executions);
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const conn = await loadConnection();
      // The workflow list is admin-only (it calls the customer's n8n
      // instance with the stored key), so a member below admin simply
      // doesn't get it. Only load if a connection is configured.
      if (canEdit && conn) await loadWorkflows();
      await loadExecutions();
    } catch {
      toast.error(t('loadFailed'));
    } finally {
      setLoading(false);
    }
  }, [canEdit, loadConnection, loadWorkflows, loadExecutions, t]);

  useEffect(() => {
    if (!accountId || loadedAccountIdRef.current === accountId) return;
    loadedAccountIdRef.current = accountId;
    void loadAll();
  }, [accountId, loadAll]);

  const handleTest = async () => {
    if (!baseUrl.trim()) {
      toast.error(t('baseUrlRequired'));
      return;
    }
    if (!connection && (!apiKey.trim() || !keyEdited)) {
      toast.error(t('apiKeyRequired'));
      return;
    }
    setTesting(true);
    try {
      const res = await fetch('/api/n8n/connection/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          baseUrl: baseUrl.trim(),
          ...(keyEdited ? { apiKey: apiKey.trim() } : {}),
        }),
      });
      const payload = await res.json().catch(() => ({}));
      if (res.ok) toast.success(payload.message || t('testSuccess'));
      else toast.error(payload.error || t('testFailed'));
    } catch {
      toast.error(t('testFailed'));
    } finally {
      setTesting(false);
    }
  };

  const handleSave = async () => {
    if (!baseUrl.trim()) {
      toast.error(t('baseUrlRequired'));
      return;
    }
    if (!connection && !keyEdited) {
      toast.error(t('apiKeyRequired'));
      return;
    }
    setSaving(true);
    try {
      const res = await fetch('/api/n8n/connection', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          baseUrl: baseUrl.trim(),
          webhookBaseUrl: webhookBaseUrl.trim() || null,
          ...(keyEdited ? { apiKey: apiKey.trim() } : {}),
        }),
      });
      const payload = await res.json().catch(() => ({}));
      if (res.ok) {
        toast.success(t('saveSuccess'));
        if (payload.warning) toast.warning(payload.warning);
        await loadAll();
      } else {
        toast.error(payload.error || t('saveFailed'));
      }
    } catch {
      toast.error(t('saveFailed'));
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveConnection = async () => {
    setRemoving(true);
    try {
      const res = await fetch('/api/n8n/connection', { method: 'DELETE' });
      if (res.ok) {
        toast.success(t('removeSuccess'));
        setConnection(null);
        setBaseUrl('');
        setWebhookBaseUrl('');
        setApiKey('');
        setKeyEdited(false);
        setWorkflows([]);
        await loadExecutions();
      } else {
        const payload = await res.json().catch(() => ({}));
        toast.error(payload.error || t('removeFailed'));
      }
    } catch {
      toast.error(t('removeFailed'));
    } finally {
      setRemoving(false);
    }
  };

  const handleSync = async () => {
    setSyncing(true);
    try {
      await loadWorkflows();
      toast.success(t('syncSuccess'));
    } finally {
      setSyncing(false);
    }
  };

  const handleToggle = async (row: N8nWorkflowRow, enabled: boolean) => {
    if (!row.selectionId) return;
    const res = await fetch(`/api/n8n/workflows/${row.selectionId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isEnabled: enabled }),
    });
    if (!res.ok) {
      const payload = await res.json().catch(() => ({}));
      toast.error(payload.error || t('updateFailed'));
      return;
    }
    setWorkflows((prev) =>
      prev.map((w) => (w.id === row.id ? { ...w, isEnabled: enabled } : w))
    );
  };

  const handleRemoveSelection = async (row: N8nWorkflowRow) => {
    if (!row.selectionId) return;
    const res = await fetch(`/api/n8n/workflows/${row.selectionId}`, {
      method: 'DELETE',
    });
    if (!res.ok) {
      const payload = await res.json().catch(() => ({}));
      toast.error(payload.error || t('removeFailed'));
      return;
    }
    toast.success(t('workflowRemoved'));
    await loadWorkflows();
  };

  const handleRun = async (row: N8nWorkflowRow) => {
    if (!row.selectionId) return;
    const res = await fetch(`/api/n8n/workflows/${row.selectionId}/run`, {
      method: 'POST',
    });
    const payload = await res.json().catch(() => ({}));
    if (res.ok) toast.success(t('runSuccess'));
    else toast.error(payload.error || t('runFailed'));
    await loadExecutions();
  };

  if (loading || profileLoading) {
    return (
      <div className="text-muted-foreground flex items-center justify-center py-16">
        <Loader2 className="mr-2 size-4 animate-spin" /> {t('loading')}
      </div>
    );
  }

  return (
    <section className="animate-in fade-in-50 space-y-6 duration-200">
      <SettingsPanelHead title={t('title')} description={t('description')} />

      {!canEdit && (
        <p className="border-border bg-muted/40 text-muted-foreground rounded-md border px-3 py-2 text-sm">
          {t('adminOnly')}
        </p>
      )}

      {/* ---------------------------------------------------------- */}
      {/* 1. Connection                                               */}
      {/* ---------------------------------------------------------- */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Plug className="text-primary size-4" /> {t('connectionTitle')}
          </CardTitle>
          <CardDescription>{t('connectionDesc')}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {connection?.lastError && (
            <div className="border-destructive/40 bg-destructive/10 text-destructive flex items-start gap-2 rounded-md border px-3 py-2 text-sm">
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              <span className="min-w-0 break-words">
                {connection.lastError}
              </span>
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="n8n-base-url">{t('baseUrlLabel')}</Label>
            <Input
              id="n8n-base-url"
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              placeholder="https://n8n.suaempresa.com.br"
              disabled={!canEdit}
              autoComplete="off"
            />
            <p className="text-muted-foreground text-xs">{t('baseUrlHint')}</p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="n8n-api-key">{t('apiKeyLabel')}</Label>
            <Input
              id="n8n-api-key"
              type="password"
              value={apiKey}
              onChange={(e) => {
                setApiKey(e.target.value);
                setKeyEdited(true);
              }}
              onFocus={() => {
                if (!keyEdited && connection?.hasApiKey) {
                  setApiKey('');
                  setKeyEdited(true);
                }
              }}
              placeholder="n8n_api_..."
              disabled={!canEdit}
              autoComplete="off"
            />
            <p className="text-muted-foreground text-xs">{t('apiKeyHint')}</p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="n8n-webhook-base-url">
              {t('webhookBaseUrlLabel')}{' '}
              <span className="text-muted-foreground font-normal">
                {t('optional')}
              </span>
            </Label>
            <Input
              id="n8n-webhook-base-url"
              value={webhookBaseUrl}
              onChange={(e) => setWebhookBaseUrl(e.target.value)}
              placeholder="https://webhooks.suaempresa.com.br"
              disabled={!canEdit}
              autoComplete="off"
            />
            <p className="text-muted-foreground text-xs">
              {t('webhookBaseUrlHint')}
            </p>
          </div>

          {connection?.lastVerifiedAt && (
            <p className="text-muted-foreground text-xs">
              {t('lastVerified', { date: fmtDate(connection.lastVerifiedAt) })}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              onClick={handleTest}
              disabled={!canEdit || testing || !baseUrl.trim()}
            >
              {testing ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <CheckCircle2 className="size-4" />
              )}
              {t('testConnection')}
            </Button>
            <Button onClick={handleSave} disabled={!canEdit || saving}>
              {saving && <Loader2 className="size-4 animate-spin" />}
              {t('save')}
            </Button>
            {connection && (
              <Button
                variant="ghost"
                onClick={handleRemoveConnection}
                disabled={!canEdit || removing}
                className="text-destructive hover:text-destructive"
              >
                {removing ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Trash2 className="size-4" />
                )}
                {t('remove')}
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* ---------------------------------------------------------- */}
      {/* 2. Workflows                                                */}
      {/* ---------------------------------------------------------- */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <PlugZap className="text-primary size-4" /> {t('workflowsTitle')}
          </CardTitle>
          <CardDescription>{t('workflowsDesc')}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {!connection ? (
            <p className="text-muted-foreground text-sm">
              {t('notConfigured')}
            </p>
          ) : !canEdit ? (
            // The workflow list calls the customer's n8n instance with
            // the stored key, so it is admin-only.
            <p className="text-muted-foreground text-sm">{t('adminOnly')}</p>
          ) : (
            <>
              <div className="flex items-center justify-between gap-3">
                <p className="text-muted-foreground text-sm">
                  {t('workflowsCount', { count: workflows.length })}
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleSync}
                  disabled={!canEdit || syncing}
                >
                  {syncing ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <RefreshCw className="size-4" />
                  )}
                  {t('sync')}
                </Button>
              </div>

              {workflows.length === 0 ? (
                <p className="text-muted-foreground py-6 text-center text-sm">
                  {t('noWorkflows')}
                </p>
              ) : (
                <ul className="border-border divide-y rounded-md border">
                  {workflows.map((wf) => (
                    <li
                      key={wf.id}
                      className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:gap-4"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-foreground truncate text-sm font-medium">
                            {wf.name}
                          </span>
                          <Badge
                            className={
                              wf.active
                                ? 'border-emerald-500/40 bg-emerald-500/10 text-[10px] text-emerald-400'
                                : 'border-border bg-muted text-muted-foreground text-[10px]'
                            }
                          >
                            {wf.active ? t('active') : t('inactive')}
                          </Badge>
                          <Badge className="border-border bg-muted text-muted-foreground text-[10px]">
                            {t(`triggers.${wf.triggerType}`)}
                          </Badge>
                          {wf.missing && (
                            <Badge className="border-amber-500/40 bg-amber-500/10 text-[10px] text-amber-500">
                              {t('missing')}
                            </Badge>
                          )}
                        </div>

                        {wf.triggerPath && (
                          <p className="text-muted-foreground mt-0.5 font-mono text-xs">
                            /webhook/{wf.triggerPath}
                          </p>
                        )}

                        {wf.selected && wf.events.length > 0 && (
                          <div className="mt-1.5 flex flex-wrap gap-1">
                            {wf.events.map((ev) => (
                              <Badge
                                key={ev}
                                className="border-border bg-muted text-muted-foreground text-[10px]"
                              >
                                {t(`events.${ev}`)}
                              </Badge>
                            ))}
                          </div>
                        )}

                        {wf.missing ? (
                          <p className="mt-1 text-xs text-amber-500/90">
                            {t('missingHint')}
                          </p>
                        ) : (
                          wf.selected &&
                          !wf.dispatchable && (
                            <p className="mt-1 text-xs text-amber-500/90">
                              {t('notDispatchable')}
                            </p>
                          )
                        )}
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-2 sm:justify-end">
                        {wf.selected && (
                          <>
                            <div className="flex items-center gap-2">
                              <Label
                                htmlFor={`n8n-enabled-${wf.id}`}
                                className="text-muted-foreground text-xs"
                              >
                                {t('enabled')}
                              </Label>
                              <Switch
                                id={`n8n-enabled-${wf.id}`}
                                checked={wf.isEnabled}
                                onCheckedChange={(checked) =>
                                  handleToggle(wf, checked)
                                }
                                disabled={!canEdit}
                              />
                            </div>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleRun(wf)}
                              disabled={!canEdit || !wf.dispatchable}
                            >
                              <Send className="size-4" />
                              {t('runNow')}
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleRemoveSelection(wf)}
                              disabled={!canEdit}
                              className="text-destructive hover:text-destructive"
                            >
                              <Trash2 className="size-4" />
                            </Button>
                          </>
                        )}

                        <Button
                          variant={wf.selected ? 'outline' : 'default'}
                          size="sm"
                          onClick={() => setDialogWorkflow(wf)}
                          disabled={!canEdit || !wf.dispatchable}
                        >
                          <Zap className="size-4" />
                          {wf.selected ? t('editEvents') : t('select')}
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </CardContent>
      </Card>

      {/* ---------------------------------------------------------- */}
      {/* 3. Executions                                              */}
      {/* ---------------------------------------------------------- */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t('executionsTitle')}</CardTitle>
          <CardDescription>{t('executionsDesc')}</CardDescription>
        </CardHeader>
        <CardContent>
          {executions.length === 0 ? (
            <p className="text-muted-foreground py-4 text-center text-sm">
              {t('noExecutions')}
            </p>
          ) : (
            <ul className="border-border divide-y rounded-md border">
              {executions.map((ex) => (
                <li
                  key={ex.id}
                  className="flex items-center justify-between gap-3 px-4 py-2.5"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    {ex.status === 'success' ? (
                      <CheckCircle2 className="size-4 shrink-0 text-emerald-500" />
                    ) : (
                      <AlertCircle className="text-destructive size-4 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <p className="text-foreground truncate text-sm">
                        {ex.event ? t(`events.${ex.event}`) : t('manualRun')}
                      </p>
                      <p className="text-muted-foreground text-xs">
                        {ex.workflowId}
                        {ex.statusCode ? ` · ${ex.statusCode}` : ''}
                        {ex.durationMs != null ? ` · ${ex.durationMs}ms` : ''}
                      </p>
                      {ex.error && (
                        <p className="text-destructive mt-0.5 text-xs break-words">
                          {ex.error}
                        </p>
                      )}
                    </div>
                  </div>
                  <span className="text-muted-foreground shrink-0 text-xs">
                    {fmtDate(ex.createdAt)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <SelectEventsDialog
        workflow={dialogWorkflow}
        onClose={() => setDialogWorkflow(null)}
        onSaved={async () => {
          setDialogWorkflow(null);
          await loadWorkflows();
          await loadExecutions();
        }}
      />
    </section>
  );
}

// ------------------------------------------------------------
// Select-events dialog — pick which CRM events a workflow reacts to.
// ------------------------------------------------------------

function SelectEventsDialog({
  workflow,
  onClose,
  onSaved,
}: {
  workflow: N8nWorkflowRow | null;
  onClose: () => void;
  onSaved: () => void | Promise<void>;
}) {
  const t = useTranslations('Settings.n8n');
  const [events, setEvents] = useState<N8nEvent[]>([]);
  const [headerName, setHeaderName] = useState('');
  const [headerValue, setHeaderValue] = useState('');
  const [saving, setSaving] = useState(false);
  const loadedIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!workflow) {
      // Closed — forget which workflow the form was seeded from, so
      // reopening it starts from the stored state again.
      loadedIdRef.current = null;
      return;
    }
    if (loadedIdRef.current === workflow.id) return;
    loadedIdRef.current = workflow.id;
    setEvents((workflow.events as N8nEvent[]) ?? []);
    // The header NAME is not a secret — show it, so editing the events
    // of a workflow that requires header authentication does not look
    // like it drops the header. The VALUE is never sent to the
    // browser, so the field stays empty.
    setHeaderName(workflow.webhookHeaderName ?? '');
    setHeaderValue('');
  }, [workflow]);

  const toggle = (event: N8nEvent, checked: boolean) => {
    setEvents((prev) =>
      checked ? [...prev, event] : prev.filter((e) => e !== event)
    );
  };

  const handleSave = async () => {
    if (!workflow) return;
    if (events.length === 0) {
      toast.error(t('eventsRequired'));
      return;
    }
    setSaving(true);
    try {
      const trimmedValue = headerValue.trim();
      const res = await fetch('/api/n8n/workflows', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          workflowId: workflow.id,
          events,
          // Editing the events of an already-selected workflow must
          // not silently re-enable a workflow the customer paused.
          isEnabled: workflow.selected ? workflow.isEnabled : true,
          // An empty name clears the header; a filled one keeps or
          // renames it. The value is only sent when the customer
          // typed one — the stored secret is never shown, so an empty
          // field means "leave it as it is".
          webhookHeaderName: headerName.trim() || null,
          ...(trimmedValue ? { webhookHeaderValue: trimmedValue } : {}),
        }),
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(payload.error || t('selectFailed'));
        return;
      }
      toast.success(t('selectSuccess'));
      await onSaved();
    } catch {
      toast.error(t('selectFailed'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={!!workflow} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="border-border bg-popover sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-popover-foreground">
            {t('selectTitle')}
          </DialogTitle>
          <DialogDescription>
            {workflow?.name ? t('selectDesc', { name: workflow.name }) : ''}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-2">
            <Label>{t('eventsLabel')}</Label>
            <div className="border-border space-y-2 rounded-md border p-3">
              {N8N_EVENTS.map((event) => (
                <label
                  key={event}
                  className="flex cursor-pointer items-start gap-2.5"
                >
                  <Checkbox
                    checked={events.includes(event)}
                    onCheckedChange={(checked) =>
                      toggle(event, checked === true)
                    }
                    className="mt-0.5"
                  />
                  <span className="min-w-0">
                    <span className="text-foreground block text-xs font-medium">
                      {t(`events.${event}`)}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="n8n-header-name">
              {t('headerNameLabel')}{' '}
              <span className="text-muted-foreground font-normal">
                {t('optional')}
              </span>
            </Label>
            <Input
              id="n8n-header-name"
              value={headerName}
              onChange={(e) => setHeaderName(e.target.value)}
              placeholder="X-Webhook-Token"
              autoComplete="off"
            />
            <Input
              id="n8n-header-value"
              value={headerValue}
              onChange={(e) => setHeaderValue(e.target.value)}
              placeholder={
                workflow?.webhookHeaderName
                  ? t('headerValueStored')
                  : t('headerValuePlaceholder')
              }
              autoComplete="off"
            />
            <p className="text-muted-foreground text-xs">{t('headerHint')}</p>
          </div>
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={onClose}
            className="border-border text-muted-foreground hover:bg-muted"
          >
            {t('cancel')}
          </Button>
          <Button onClick={handleSave} disabled={saving}>
            {saving && <Loader2 className="size-4 animate-spin" />}
            {t('save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
