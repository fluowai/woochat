'use client';

import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Copy, Download, Loader2, Rocket, Server } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { MaskedDataSource } from '@/lib/resellers/data-source';

interface StackLicenseRow {
  id: string;
  installation_id: string;
  jti: string;
  mode: string;
  valid_until: string;
  grace_period_days: number;
  status: string;
  issued_at: string;
}

interface StackRow {
  installation_id: string;
  mode: string;
  host: string | null;
  last_seen: string;
  status: string;
}

interface StackStateResponse {
  dataSource: MaskedDataSource | null;
  licenses: StackLicenseRow[];
  stacks: StackRow[];
  defaults: { image: string };
}

interface GeneratedBundle {
  installationId: string;
  host: string;
  licenseValidUntil: string;
  stackPassword: string;
  licenseKey: string;
  compose: string;
  env: string;
  readme: string;
  dataSourceStatus: string;
}

function downloadFile(name: string, content: string, type: string): void {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function StackPanel({ canEdit }: { canEdit: boolean }) {
  const t = useTranslations('Reseller.stackPanel');

  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [state, setState] = useState<StackStateResponse | null>(null);
  const [bundle, setBundle] = useState<GeneratedBundle | null>(null);

  const [host, setHost] = useState('');
  const [brandName, setBrandName] = useState('');
  const [validDays, setValidDays] = useState('365');
  const [graceDays, setGraceDays] = useState('7');

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/reseller/stack', { cache: 'no-store' });
      const payload = (await res.json().catch(() => ({}))) as StackStateResponse & {
        error?: string;
      };
      if (!res.ok) {
        toast.error(payload.error ?? t('loadFailed'));
        return;
      }
      setState(payload);
    } catch (err) {
      console.error('[StackPanel] load error:', err);
      toast.error(t('networkError'));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  async function generate() {
    setGenerating(true);
    try {
      const res = await fetch('/api/reseller/stack', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          host: host.trim() || undefined,
          brandName: brandName.trim() || undefined,
          validDays: Number.parseInt(validDays, 10) || undefined,
          gracePeriodDays: Number.parseInt(graceDays, 10) || undefined,
        }),
      });
      const payload = (await res.json().catch(() => ({}))) as GeneratedBundle & {
        error?: string;
        code?: string;
      };
      if (!res.ok) {
        toast.error(payload.error ?? t('generateFailed'));
        return;
      }
      setBundle(payload);
      toast.success(t('generated'));
      void load();
    } catch (err) {
      console.error('[StackPanel] generate error:', err);
      toast.error(t('networkError'));
    } finally {
      setGenerating(false);
    }
  }

  async function copy(value: string, label: string) {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(`${label} ${t('copied')}`);
    } catch {
      toast.error(t('copyFailed'));
    }
  }

  const dataSource = state?.dataSource ?? null;
  const canGenerate = Boolean(dataSource) && canEdit;

  return (
    <Card className="border-border bg-card">
      <CardHeader>
        <div className="flex items-center gap-2">
          <Server className="h-5 w-5 text-primary" />
          <CardTitle className="text-lg">{t('title')}</CardTitle>
        </div>
        <CardDescription>{t('description')}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {loading ? (
          <div className="flex items-center justify-center py-10">
            <Loader2 className="size-6 animate-spin text-primary" />
          </div>
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1">
                <p className="text-muted-foreground text-xs">{t('supabase')}</p>
                <p className="font-mono text-sm break-all text-foreground">
                  {dataSource?.supabaseUrl ?? t('notConfigured')}
                </p>
              </div>
              <div className="space-y-1">
                <p className="text-muted-foreground text-xs">{t('storage')}</p>
                <div className="flex items-center gap-2">
                  <p className="font-mono text-sm break-all text-foreground">
                    {dataSource
                      ? dataSource.storageProvider === 'minio'
                        ? dataSource.minio?.endpoint ?? '—'
                        : t('providerSupabase')
                      : t('notConfigured')}
                  </p>
                  {dataSource ? (
                    <Badge
                      variant="outline"
                      className="text-[10px] uppercase"
                    >
                      {dataSource.status}
                    </Badge>
                  ) : null}
                </div>
              </div>
            </div>

            {!dataSource ? (
              <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-500">
                {t('needDataSource')}
              </p>
            ) : null}

            {canEdit ? (
              <div className="space-y-4 border-t border-border pt-6">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="stack-host">{t('hostLabel')}</Label>
                    <Input
                      id="stack-host"
                      value={host}
                      onChange={(e) => setHost(e.target.value)}
                      placeholder={t('hostPlaceholder')}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="stack-brand">{t('brandLabel')}</Label>
                    <Input
                      id="stack-brand"
                      value={brandName}
                      onChange={(e) => setBrandName(e.target.value)}
                      placeholder={t('brandPlaceholder')}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="stack-valid">{t('validDaysLabel')}</Label>
                    <Input
                      id="stack-valid"
                      type="number"
                      min={1}
                      max={3650}
                      value={validDays}
                      onChange={(e) => setValidDays(e.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="stack-grace">{t('graceDaysLabel')}</Label>
                    <Input
                      id="stack-grace"
                      type="number"
                      min={0}
                      max={365}
                      value={graceDays}
                      onChange={(e) => setGraceDays(e.target.value)}
                    />
                  </div>
                </div>

                <Button
                  onClick={generate}
                  disabled={generating || !canGenerate}
                >
                  {generating ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Rocket className="size-4" />
                  )}
                  {generating ? t('generating') : t('generate')}
                </Button>
              </div>
            ) : null}

            {bundle ? (
              <div className="space-y-4 rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-4">
                <div className="space-y-1">
                  <p className="text-muted-foreground text-xs">{t('installation')}</p>
                  <p className="font-mono text-sm break-all text-foreground">
                    {bundle.installationId}
                  </p>
                </div>

                <div className="space-y-1">
                  <p className="text-muted-foreground text-xs">{t('passwordLabel')}</p>
                  <div className="flex items-center gap-2">
                    <code className="bg-background flex-1 overflow-x-auto rounded border border-border px-2 py-1.5 font-mono text-xs">
                      {bundle.stackPassword}
                    </code>
                    <Button
                      variant="outline"
                      size="icon"
                      aria-label={t('copyPassword')}
                      onClick={() => copy(bundle.stackPassword, t('passwordLabel'))}
                    >
                      <Copy className="size-4" />
                    </Button>
                  </div>
                  <p className="text-muted-foreground text-xs">{t('passwordHint')}</p>
                </div>

                <div className="space-y-1">
                  <p className="text-muted-foreground text-xs">{t('validUntil')}</p>
                  <p className="text-sm text-foreground">
                    {new Date(bundle.licenseValidUntil).toLocaleString()}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="outline"
                    onClick={() =>
                      downloadFile('docker-compose.yml', bundle.compose, 'text/yaml')
                    }
                  >
                    <Download className="size-4" />
                    {t('downloadCompose')}
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => downloadFile('.env', bundle.env, 'text/plain')}
                  >
                    <Download className="size-4" />
                    {t('downloadEnv')}
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() =>
                      downloadFile('README.md', bundle.readme, 'text/markdown')
                    }
                  >
                    <Download className="size-4" />
                    {t('downloadReadme')}
                  </Button>
                </div>
              </div>
            ) : null}

            {state && state.stacks.length > 0 ? (
              <div className="space-y-3 border-t border-border pt-6">
                <h3 className="text-sm font-semibold text-foreground">{t('stacksTitle')}</h3>
                <div className="divide-y divide-border">
                  {state.stacks.map((stack) => (
                    <div
                      key={stack.installation_id}
                      className="flex flex-wrap items-center justify-between gap-2 py-3"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-mono text-sm text-foreground">
                          {stack.installation_id}
                        </p>
                        <p className="text-muted-foreground truncate text-xs">
                          {[stack.mode, stack.host ?? '-', stack.status].join(' · ')}
                        </p>
                      </div>
                      <Badge variant="outline" className="text-[10px] uppercase">
                        {stack.status}
                      </Badge>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </>
        )}
      </CardContent>
    </Card>
  );
}
