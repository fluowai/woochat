'use client';

import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Copy, KeyRound, Loader2, Plus, Server, ShieldAlert } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { RelativeTime } from '@/components/licensing/relative-time';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  normalizeLicenseStatus,
  shortJti,
  type LicenseDisplayStatus,
} from '@/lib/licensing/license-status';
import { createClient } from '@/lib/supabase/client';

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const MAX_INSTALLATION_LEN = 128;
const MAX_GRACE_DAYS = 365;

type LicenseMode = 'hosted' | 'self_hosted';

interface LicenseRow {
  id: string;
  reseller_id: string;
  installation_id: string;
  jti: string;
  mode: string;
  valid_until: string;
  grace_period_days: number;
  status: string;
  issued_at: string;
  revoked_at: string | null;
  status_calculated?: string;
}

interface StackRow {
  installation_id: string;
  reseller_id: string;
  mode: string;
  app_version: string | null;
  host: string | null;
  last_seen: string;
  status: string;
}

interface ResellerOption {
  id: string;
  name: string;
}

interface IssuedLicense {
  license_key: string;
  jti: string;
  installation_id: string;
  valid_until: string;
}

function shortId(id: string): string {
  const value = id.trim();
  if (value.length <= 12) return value;
  return `${value.slice(0, 8)}…`;
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function statusTone(status: LicenseDisplayStatus): string {
  if (status === 'active') return 'border-emerald-500/20 bg-emerald-500/10 text-emerald-500';
  if (status === 'grace') return 'border-amber-500/20 bg-amber-500/10 text-amber-500';
  if (status === 'revoked') return 'border-red-500/20 bg-red-500/10 text-red-500';
  return 'border-border bg-muted text-muted-foreground';
}

function stackStatusTone(status: string): string {
  if (status === 'active') return 'border-emerald-500/20 bg-emerald-500/10 text-emerald-500';
  if (status === 'locked') return 'border-red-500/20 bg-red-500/10 text-red-500';
  return 'border-border bg-muted text-muted-foreground';
}

export function LicensesStacksPanel({ canIssue }: { canIssue: boolean }) {
  const t = useTranslations('Platform.licenses');
  const tStacks = useTranslations('Platform.stacks');
  const tLicense = useTranslations('License');
  const tStack = useTranslations('Stacks');

  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);
  const [licenses, setLicenses] = useState<LicenseRow[]>([]);
  const [stacks, setStacks] = useState<StackRow[]>([]);
  const [resellers, setResellers] = useState<ResellerOption[]>([]);
  const [pendingRevoke, setPendingRevoke] = useState<LicenseRow | null>(null);
  const [revoking, setRevoking] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const [licensesRes, stacksRes] = await Promise.all([
          fetch('/api/platform/licenses', { cache: 'no-store' }),
          fetch('/api/platform/stacks', { cache: 'no-store' }),
        ]);

        if (licensesRes.ok) {
          const payload = (await licensesRes.json()) as { licenses: LicenseRow[] };
          if (!cancelled) setLicenses(payload.licenses);
        } else {
          const payload = (await licensesRes.json().catch(() => ({}))) as {
            error?: string;
          };
          toast.error(t('loadFailed'), { description: payload.error });
        }

        if (stacksRes.ok) {
          const payload = (await stacksRes.json()) as { stacks: StackRow[] };
          if (!cancelled) setStacks(payload.stacks);
        } else {
          const payload = (await stacksRes.json().catch(() => ({}))) as {
            error?: string;
          };
          toast.error(tStacks('loadFailed'), { description: payload.error });
        }
      } catch (err) {
        console.error('[LicensesStacksPanel] load error:', err);
        toast.error(t('networkError'));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  useEffect(() => {
    let cancelled = false;

    async function loadResellers() {
      try {
        const supabase = createClient();
        const { data, error } = await supabase
          .from('resellers')
          .select('id, name')
          .order('name', { ascending: true });
        if (error) {
          console.error('[LicensesStacksPanel] resellers error:', error);
          return;
        }
        if (!cancelled && data) setResellers(data as ResellerOption[]);
      } catch (err) {
        console.error('[LicensesStacksPanel] resellers error:', err);
      }
    }

    void loadResellers();
    return () => {
      cancelled = true;
    };
  }, []);

  function resellerLabel(resellerId: string): string {
    const match = resellers.find((option) => option.id === resellerId);
    return match ? match.name : shortId(resellerId);
  }

  async function handleRevoke() {
    const target = pendingRevoke;
    if (!target) return;

    setRevoking(true);
    try {
      const res = await fetch('/api/platform/licenses/revoke', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jti: target.jti }),
      });
      const payload = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        toast.error(t('revokeFailed'), { description: payload.error });
        return;
      }
      toast.success(t('revokeSuccess'));
      setPendingRevoke(null);
      setReloadKey((key) => key + 1);
    } catch (err) {
      console.error('[LicensesStacksPanel] revoke error:', err);
      toast.error(t('networkError'));
    } finally {
      setRevoking(false);
    }
  }

  return (
    <Card className="border-border bg-card">
      <CardHeader>
        <div className="flex items-center gap-2">
          <KeyRound className="h-5 w-5 text-primary" />
          <CardTitle className="text-lg">{t('title')}</CardTitle>
        </div>
        <CardDescription>{t('description')}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {canIssue ? (
          <IssueForm
            resellers={resellers}
            onIssued={() => setReloadKey((key) => key + 1)}
          />
        ) : (
          <p className="text-muted-foreground rounded-lg border border-border bg-background/50 p-3 text-xs">
            {t('issueForbidden')}
          </p>
        )}

        {loading ? (
          <div className="flex items-center justify-center py-10">
            <Loader2 className="text-primary size-6 animate-spin" />
          </div>
        ) : licenses.length === 0 ? (
          <div className="py-8 text-center text-sm text-muted-foreground">{t('empty')}</div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-border">
            <Table>
              <TableHeader>
                <TableRow className="border-border hover:bg-transparent">
                  <TableHead className="text-muted-foreground">
                    {t('columns.reseller')}
                  </TableHead>
                  <TableHead className="text-muted-foreground">
                    {t('columns.installation')}
                  </TableHead>
                  <TableHead className="hidden text-muted-foreground md:table-cell">
                    {t('columns.mode')}
                  </TableHead>
                  <TableHead className="hidden text-muted-foreground lg:table-cell">
                    {t('columns.validUntil')}
                  </TableHead>
                  <TableHead className="hidden text-muted-foreground lg:table-cell">
                    {t('columns.grace')}
                  </TableHead>
                  <TableHead className="text-muted-foreground">{t('columns.status')}</TableHead>
                  <TableHead className="hidden text-muted-foreground xl:table-cell">
                    {t('columns.jti')}
                  </TableHead>
                  <TableHead className="text-right text-muted-foreground">
                    {t('columns.actions')}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {licenses.map((license) => {
                  const status = normalizeLicenseStatus(
                    license.status_calculated ?? license.status,
                  );
                  const revokable = canIssue && status !== 'revoked';
                  return (
                    <TableRow key={license.id} className="border-border">
                      <TableCell className="font-medium text-foreground">
                        <span className="block max-w-[160px] truncate">
                          {resellerLabel(license.reseller_id)}
                        </span>
                      </TableCell>
                      <TableCell className="font-mono text-xs text-foreground/80">
                        {license.installation_id}
                      </TableCell>
                      <TableCell className="hidden md:table-cell">
                        <Badge
                          variant="outline"
                          className="border-border bg-muted text-muted-foreground text-[10px] uppercase"
                        >
                          {license.mode === 'self_hosted'
                            ? tLicense('modeSelfHosted')
                            : tLicense('modeHosted')}
                        </Badge>
                      </TableCell>
                      <TableCell className="hidden text-muted-foreground lg:table-cell">
                        {formatDate(license.valid_until)}
                      </TableCell>
                      <TableCell className="hidden text-muted-foreground lg:table-cell">
                        {tLicense('graceDays', { days: license.grace_period_days })}
                      </TableCell>
                      <TableCell>
                        <Badge className={`text-[10px] uppercase ${statusTone(status)}`}>
                          {status === 'active'
                            ? tLicense('statusActive')
                            : status === 'grace'
                              ? tLicense('statusGrace')
                              : status === 'revoked'
                                ? tLicense('statusRevoked')
                                : status === 'expired'
                                  ? tLicense('statusExpired')
                                  : tLicense('statusInvalid')}
                        </Badge>
                      </TableCell>
                      <TableCell className="hidden font-mono text-xs text-muted-foreground xl:table-cell">
                        <span title={license.jti}>{shortJti(license.jti)}</span>
                      </TableCell>
                      <TableCell className="text-right">
                        {revokable ? (
                          <Button
                            variant="outline"
                            size="sm"
                            className="border-red-500/40 bg-red-500/10 text-red-500 hover:border-red-500/60 hover:bg-red-500/20 hover:text-red-400"
                            onClick={() => setPendingRevoke(license)}
                          >
                            {t('revoke')}
                          </Button>
                        ) : (
                          <span className="text-muted-foreground text-xs">-</span>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}

        <div className="space-y-3 border-t border-border pt-6">
          <div className="flex items-center gap-2">
            <Server className="h-4 w-4 text-primary" />
            <h3 className="text-sm font-semibold text-foreground">{tStacks('title')}</h3>
          </div>
          <p className="text-muted-foreground text-xs">{tStacks('description')}</p>

          {loading ? (
            <div className="flex items-center justify-center py-6">
              <Loader2 className="text-primary size-5 animate-spin" />
            </div>
          ) : stacks.length === 0 ? (
            <div className="py-6 text-center text-sm text-muted-foreground">
              {tStacks('empty')}
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-border">
              <Table>
                <TableHeader>
                  <TableRow className="border-border hover:bg-transparent">
                    <TableHead className="text-muted-foreground">
                      {tStack('columns.installation')}
                    </TableHead>
                    <TableHead className="hidden text-muted-foreground md:table-cell">
                      {tStack('columns.reseller')}
                    </TableHead>
                    <TableHead className="hidden text-muted-foreground lg:table-cell">
                      {tStack('columns.mode')}
                    </TableHead>
                    <TableHead className="hidden text-muted-foreground xl:table-cell">
                      {tStack('columns.version')}
                    </TableHead>
                    <TableHead className="hidden text-muted-foreground xl:table-cell">
                      {tStack('columns.host')}
                    </TableHead>
                    <TableHead className="text-muted-foreground">
                      {tStack('columns.lastSeen')}
                    </TableHead>
                    <TableHead className="text-muted-foreground">
                      {tStack('columns.status')}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {stacks.map((stack) => (
                    <TableRow key={stack.installation_id} className="border-border">
                      <TableCell className="font-mono text-xs text-foreground">
                        {stack.installation_id}
                      </TableCell>
                      <TableCell className="hidden md:table-cell">
                        <span className="block max-w-[160px] truncate text-foreground/80">
                          {resellerLabel(stack.reseller_id)}
                        </span>
                      </TableCell>
                      <TableCell className="hidden text-muted-foreground lg:table-cell">
                        {stack.mode === 'self_hosted'
                          ? tLicense('modeSelfHosted')
                          : tLicense('modeHosted')}
                      </TableCell>
                      <TableCell className="hidden font-mono text-xs text-muted-foreground xl:table-cell">
                        {stack.app_version ?? '-'}
                      </TableCell>
                      <TableCell className="hidden max-w-[200px] truncate font-mono text-xs text-muted-foreground xl:table-cell">
                        {stack.host ?? '-'}
                      </TableCell>
                      <TableCell className="text-muted-foreground text-xs">
                        <RelativeTime value={stack.last_seen} />
                      </TableCell>
                      <TableCell>
                        <Badge
                          className={`text-[10px] uppercase ${stackStatusTone(stack.status)}`}
                        >
                          {stack.status === 'active'
                            ? tStack('status.active')
                            : stack.status === 'locked'
                              ? tStack('status.locked')
                              : tStack('status.unknown')}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </div>
      </CardContent>

      <Dialog open={!!pendingRevoke} onOpenChange={(open) => !open && setPendingRevoke(null)}>
        <DialogContent className="border-border bg-popover sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-popover-foreground">{t('revokeTitle')}</DialogTitle>
            <DialogDescription className="text-muted-foreground">
              {t('revokeDesc', { installation: pendingRevoke?.installation_id ?? '' })}
            </DialogDescription>
          </DialogHeader>
          <div className="flex items-start gap-2 rounded-lg border border-red-500/30 bg-red-500/10 p-3">
            <ShieldAlert className="mt-0.5 size-4 shrink-0 text-red-500" />
            <p className="text-xs text-red-500">{t('revokeWarning')}</p>
          </div>
          <DialogFooter>
            <Button
              variant="ghost"
              onClick={() => setPendingRevoke(null)}
              disabled={revoking}
            >
              {t('cancel')}
            </Button>
            <Button
              variant="destructive"
              onClick={() => void handleRevoke()}
              disabled={revoking}
            >
              {revoking ? <Loader2 className="size-4 animate-spin" /> : null}
              {t('revokeConfirm')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

function IssueForm({
  resellers,
  onIssued,
}: {
  resellers: ResellerOption[];
  onIssued: () => void;
}) {
  const t = useTranslations('Platform.licenses');
  const tLicense = useTranslations('License');

  const [resellerId, setResellerId] = useState('');
  const [installationId, setInstallationId] = useState('');
  const [mode, setMode] = useState<LicenseMode>('hosted');
  const [validUntil, setValidUntil] = useState('');
  const [grace, setGrace] = useState('7');
  const [issuing, setIssuing] = useState(false);
  const [issued, setIssued] = useState<IssuedLicense | null>(null);

  const today = new Date().toISOString().slice(0, 10);

  function reset() {
    setResellerId('');
    setInstallationId('');
    setMode('hosted');
    setValidUntil('');
    setGrace('7');
    setIssued(null);
  }

  async function handleSubmit() {
    const installation = installationId.trim();
    if (resellers.length > 0) {
      if (!resellerId) {
        toast.error(t('resellerRequired'));
        return;
      }
    } else if (!UUID_PATTERN.test(resellerId.trim())) {
      toast.error(t('resellerInvalidUuid'));
      return;
    }

    if (!installation) {
      toast.error(t('installationRequired'));
      return;
    }
    if (installation.length > MAX_INSTALLATION_LEN) {
      toast.error(t('installationTooLong', { max: MAX_INSTALLATION_LEN }));
      return;
    }

    if (!validUntil) {
      toast.error(t('validUntilRequired'));
      return;
    }

    const validUntilDate = new Date(`${validUntil}T23:59:59`);
    if (Number.isNaN(validUntilDate.getTime()) || validUntilDate.getTime() <= Date.now()) {
      toast.error(t('validUntilFuture'));
      return;
    }

    const graceDays = Number(grace);
    if (!Number.isInteger(graceDays) || graceDays < 0 || graceDays > MAX_GRACE_DAYS) {
      toast.error(t('graceInvalid', { max: MAX_GRACE_DAYS }));
      return;
    }

    setIssuing(true);
    try {
      const res = await fetch('/api/platform/licenses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reseller_id: resellerId.trim(),
          installation_id: installation,
          mode,
          valid_until: validUntilDate.toISOString(),
          grace_period_days: graceDays,
        }),
      });
      const payload = (await res.json().catch(() => ({}))) as {
        error?: string;
        license_key?: string;
        jti?: string;
        installation_id?: string;
        valid_until?: string;
      };
      if (!res.ok || !payload.license_key) {
        toast.error(t('issueFailed'), { description: payload.error });
        return;
      }
      setIssued({
        license_key: payload.license_key,
        jti: payload.jti ?? '',
        installation_id: payload.installation_id ?? installation,
        valid_until: payload.valid_until ?? validUntilDate.toISOString(),
      });
      setInstallationId('');
      setValidUntil('');
      toast.success(t('issuedSuccess'));
      onIssued();
    } catch (err) {
      console.error('[IssueForm] issue error:', err);
      toast.error(t('networkError'));
    } finally {
      setIssuing(false);
    }
  }

  async function handleCopy() {
    if (!issued) return;
    try {
      await navigator.clipboard.writeText(issued.license_key);
      toast.success(t('copySuccess'));
    } catch {
      toast.error(t('copyFailed'));
    }
  }

  if (issued) {
    return (
      <div className="space-y-3 rounded-lg border border-amber-500/30 bg-amber-500/10 p-4">
        <div className="space-y-1">
          <h3 className="text-sm font-semibold text-foreground">{t('issuedTitle')}</h3>
          <p className="text-xs text-amber-600 dark:text-amber-500">{t('issuedDesc')}</p>
        </div>
        <Label className="text-muted-foreground" htmlFor="issued-license-key">
          {t('issuedKeyLabel')}
        </Label>
        <div className="flex gap-2">
          <Input
            id="issued-license-key"
            readOnly
            value={issued.license_key}
            className="font-mono text-xs"
            onFocus={(event) => event.currentTarget.select()}
          />
          <Button type="button" variant="outline" onClick={() => void handleCopy()}>
            <Copy className="size-4" />
            {t('copy')}
          </Button>
        </div>
        <p className="text-muted-foreground font-mono text-xs">
          {`${issued.installation_id} · ${formatDate(issued.valid_until)}`}
        </p>
        <Button type="button" variant="outline" onClick={reset}>
          <Plus className="size-4" />
          {t('issueAnother')}
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-4 rounded-lg border border-border bg-background/50 p-4">
      <div className="space-y-1">
        <h3 className="text-sm font-semibold text-foreground">{t('issueTitle')}</h3>
        <p className="text-muted-foreground text-xs">{t('issueDesc')}</p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-1.5">
          <Label className="text-muted-foreground">{t('resellerLabel')}</Label>
          {resellers.length > 0 ? (
            <Select
              value={resellerId || null}
              onValueChange={(value) => setResellerId(value ?? '')}
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder={t('resellerPlaceholder')} />
              </SelectTrigger>
              <SelectContent>
                {resellers.map((reseller) => (
                  <SelectItem key={reseller.id} value={reseller.id}>
                    {reseller.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : (
            <Input
              value={resellerId}
              placeholder={t('resellerUuidPlaceholder')}
              className="font-mono text-xs"
              onChange={(event) => setResellerId(event.target.value)}
            />
          )}
        </div>

        <div className="space-y-1.5">
          <Label className="text-muted-foreground" htmlFor="license-installation">
            {t('installationLabel')}
          </Label>
          <Input
            id="license-installation"
            value={installationId}
            maxLength={MAX_INSTALLATION_LEN}
            placeholder={t('installationPlaceholder')}
            onChange={(event) => setInstallationId(event.target.value)}
          />
        </div>

        <div className="space-y-1.5">
          <Label className="text-muted-foreground">{t('modeLabel')}</Label>
          <Select
            value={mode}
            onValueChange={(value) => setMode((value ?? 'hosted') as LicenseMode)}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="hosted">{tLicense('modeHosted')}</SelectItem>
              <SelectItem value="self_hosted">{tLicense('modeSelfHosted')}</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label className="text-muted-foreground" htmlFor="license-valid-until">
            {t('validUntilLabel')}
          </Label>
          <Input
            id="license-valid-until"
            type="date"
            value={validUntil}
            min={today}
            onChange={(event) => setValidUntil(event.target.value)}
          />
        </div>

        <div className="space-y-1.5">
          <Label className="text-muted-foreground" htmlFor="license-grace">
            {t('graceLabel')}
          </Label>
          <Input
            id="license-grace"
            type="number"
            min={0}
            max={MAX_GRACE_DAYS}
            step={1}
            value={grace}
            onChange={(event) => setGrace(event.target.value)}
          />
        </div>
      </div>

      <Button type="button" onClick={() => void handleSubmit()} disabled={issuing}>
        {issuing ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}
        {issuing ? t('issuing') : t('issue')}
      </Button>
    </div>
  );
}
