'use client';

import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Database, Loader2, Plug, Save } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import type {
  DataSourceStorageProvider,
  MaskedDataSource,
} from '@/lib/resellers/data-source';

interface InfraPayload {
  supabaseUrl: string;
  supabaseAnonKey: string;
  supabaseServiceRoleKey: string;
  storageProvider: DataSourceStorageProvider;
  minio: {
    endpoint: string;
    region: string;
    bucket: string;
    accessKeyId: string;
    secretAccessKey: string;
  } | null;
}

interface TestPayload {
  error?: string;
  code?: string;
  supabase?: string;
  minio?: string;
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function InfraPanel({ canEdit }: { canEdit: boolean }) {
  const t = useTranslations('Reseller.infra');

  const [loading, setLoading] = useState(canEdit);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [dataSource, setDataSource] = useState<MaskedDataSource | null>(null);

  const [supabaseUrl, setSupabaseUrl] = useState('');
  const [anonKey, setAnonKey] = useState('');
  const [serviceKey, setServiceKey] = useState('');
  const [storageProvider, setStorageProvider] =
    useState<DataSourceStorageProvider>('supabase');
  const [endpoint, setEndpoint] = useState('');
  const [region, setRegion] = useState('');
  const [bucket, setBucket] = useState('');
  const [accessKeyId, setAccessKeyId] = useState('');
  const [secretAccessKey, setSecretAccessKey] = useState('');

  const savedSecretPlaceholder = t('savedSecretPlaceholder');
  const secretPlaceholder = t('secretPlaceholder');

  useEffect(() => {
    if (!canEdit) return;
    let cancelled = false;

    async function load() {
      try {
        const res = await fetch('/api/reseller/infra', { cache: 'no-store' });
        const payload = (await res.json().catch(() => ({}))) as {
          error?: string;
          dataSource?: MaskedDataSource | null;
        };
        if (!res.ok) {
          toast.error(t('loadFailed'), { description: payload.error });
          return;
        }
        if (cancelled) return;

        const next = payload.dataSource ?? null;
        setDataSource(next);
        setSupabaseUrl(next?.supabaseUrl ?? '');
        setStorageProvider(next?.storageProvider ?? 'supabase');
        setEndpoint(next?.minio?.endpoint ?? '');
        setRegion(next?.minio?.region ?? '');
        setBucket(next?.minio?.bucket ?? '');
        setAnonKey('');
        setServiceKey('');
        setAccessKeyId('');
        setSecretAccessKey('');
      } catch (err) {
        console.error('[InfraPanel] load error:', err);
        toast.error(t('networkError'));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [canEdit, reloadKey]);

  function missingField(field: string): null {
    toast.error(
      dataSource ? t('secretRetype', { field }) : t('fieldRequired', { field }),
    );
    return null;
  }

  function buildPayload(): InfraPayload | null {
    if (!supabaseUrl.trim()) return missingField(t('supabaseUrlLabel'));
    if (!anonKey.trim()) return missingField(t('anonKeyLabel'));
    if (!serviceKey.trim()) return missingField(t('serviceKeyLabel'));

    if (storageProvider === 'minio') {
      if (!endpoint.trim()) return missingField(t('minioEndpointLabel'));
      if (!bucket.trim()) return missingField(t('minioBucketLabel'));
      if (!accessKeyId.trim()) return missingField(t('minioAccessLabel'));
      if (!secretAccessKey.trim()) return missingField(t('minioSecretLabel'));
    }

    return {
      supabaseUrl: supabaseUrl.trim(),
      supabaseAnonKey: anonKey.trim(),
      supabaseServiceRoleKey: serviceKey.trim(),
      storageProvider,
      minio:
        storageProvider === 'minio'
          ? {
              endpoint: endpoint.trim(),
              region: region.trim(),
              bucket: bucket.trim(),
              accessKeyId: accessKeyId.trim(),
              secretAccessKey: secretAccessKey.trim(),
            }
          : null,
    };
  }

  async function handleSave() {
    if (!canEdit) {
      toast.error(t('forbidden'));
      return;
    }

    const body = buildPayload();
    if (!body) return;

    setSaving(true);
    try {
      const res = await fetch('/api/reseller/infra', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const payload = (await res.json().catch(() => ({}))) as {
        error?: string;
        code?: string;
        dataSource?: MaskedDataSource;
      };
      if (!res.ok) {
        if (payload.code === 'SSRF_BLOCKED') {
          toast.error(t('ssrfBlocked'), { description: payload.error });
        } else {
          toast.error(t('saveFailed'), { description: payload.error });
        }
        return;
      }
      setDataSource(payload.dataSource ?? null);
      setAnonKey('');
      setServiceKey('');
      setAccessKeyId('');
      setSecretAccessKey('');
      toast.success(t('saved'));
      setReloadKey((key) => key + 1);
    } catch (err) {
      console.error('[InfraPanel] save error:', err);
      toast.error(t('networkError'));
    } finally {
      setSaving(false);
    }
  }

  async function handleTest() {
    if (!canEdit) {
      toast.error(t('forbidden'));
      return;
    }

    setTesting(true);
    try {
      const res = await fetch('/api/reseller/infra/test', { method: 'POST' });
      const payload = (await res.json().catch(() => ({}))) as TestPayload;
      if (!res.ok) {
        if (res.status === 422 || payload.code === 'SSRF_BLOCKED') {
          toast.error(t('ssrfBlocked'), { description: payload.error });
        } else {
          toast.error(t('testFailed'), { description: payload.error });
        }
        return;
      }

      if (payload.supabase === 'ok') {
        toast.success(t('testSupabaseOk'));
      } else {
        toast.error(t('testSupabaseError'));
      }
      if (payload.minio === 'ok') {
        toast.success(t('testMinioOk'));
      } else if (payload.minio === 'error') {
        toast.error(t('testMinioError'));
      }
      setReloadKey((key) => key + 1);
    } catch (err) {
      console.error('[InfraPanel] test error:', err);
      toast.error(t('networkError'));
    } finally {
      setTesting(false);
    }
  }

  if (!canEdit) {
    return (
      <Card className="border-border bg-card">
        <CardHeader>
          <div className="flex items-center gap-2">
            <Database className="h-5 w-5 text-primary" />
            <CardTitle className="text-lg">{t('title')}</CardTitle>
          </div>
          <CardDescription>{t('description')}</CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground rounded-lg border border-border bg-background/50 p-3 text-xs">
            {t('readOnly')}
          </p>
        </CardContent>
      </Card>
    );
  }

  if (loading) {
    return (
      <Card className="border-border bg-card">
        <CardContent className="flex items-center justify-center py-12">
          <Loader2 className="text-primary size-6 animate-spin" />
        </CardContent>
      </Card>
    );
  }

  const minioEnabled = storageProvider === 'minio';

  return (
    <Card className="border-border bg-card">
      <CardHeader>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <Database className="h-5 w-5 text-primary" />
            <CardTitle className="text-lg">{t('title')}</CardTitle>
          </div>
          <div className="flex items-center gap-2">
            <Badge
              className={
                dataSource?.status === 'ok'
                  ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-500'
                  : dataSource?.status === 'error'
                    ? 'border-red-500/20 bg-red-500/10 text-red-500'
                    : 'border-border bg-muted text-muted-foreground'
              }
            >
              {!dataSource
                ? t('statusUnconfigured')
                : dataSource.status === 'ok'
                  ? t('statusOk')
                  : dataSource.status === 'error'
                    ? t('statusError')
                    : t('statusUntested')}
            </Badge>
            {dataSource?.lastTestedAt ? (
              <span className="text-muted-foreground text-xs">
                {t('lastTested', { date: formatDate(dataSource.lastTestedAt) })}
              </span>
            ) : null}
          </div>
        </div>
        <CardDescription>{t('description')}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            void handleSave();
          }}
        >
          <div className="grid gap-x-8 gap-y-5 md:grid-cols-2 xl:grid-cols-3">
            <div className="space-y-1.5">
              <Label className="text-muted-foreground" htmlFor="infra-supabase-url">
                {t('supabaseUrlLabel')}
              </Label>
              <Input
                id="infra-supabase-url"
                value={supabaseUrl}
                placeholder={t('supabaseUrlPlaceholder')}
                disabled={!canEdit}
                onChange={(event) => setSupabaseUrl(event.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-muted-foreground" htmlFor="infra-anon-key">
                {t('anonKeyLabel')}
              </Label>
              <Input
                id="infra-anon-key"
                type="password"
                autoComplete="new-password"
                value={anonKey}
                placeholder={dataSource ? savedSecretPlaceholder : secretPlaceholder}
                disabled={!canEdit}
                onChange={(event) => setAnonKey(event.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-muted-foreground" htmlFor="infra-service-key">
                {t('serviceKeyLabel')}
              </Label>
              <Input
                id="infra-service-key"
                type="password"
                autoComplete="new-password"
                value={serviceKey}
                placeholder={dataSource ? savedSecretPlaceholder : secretPlaceholder}
                disabled={!canEdit}
                onChange={(event) => setServiceKey(event.target.value)}
              />
            </div>
          </div>

          {dataSource ? (
            <p className="text-muted-foreground text-xs">{t('secretsHint')}</p>
          ) : null}

          <div className="space-y-2">
            <Label className="text-muted-foreground">{t('providerLabel')}</Label>
            <RadioGroup
              value={storageProvider}
              onValueChange={(value) =>
                setStorageProvider((value ?? 'supabase') as DataSourceStorageProvider)
              }
              className="flex flex-wrap gap-4"
              disabled={!canEdit}
            >
              <label className="flex cursor-pointer items-center gap-2 text-sm text-foreground">
                <RadioGroupItem value="supabase" id="provider-supabase" />
                {t('providerSupabase')}
              </label>
              <label className="flex cursor-pointer items-center gap-2 text-sm text-foreground">
                <RadioGroupItem value="minio" id="provider-minio" />
                {t('providerMinio')}
              </label>
            </RadioGroup>
          </div>

          <div
            className={`grid gap-x-8 gap-y-5 md:grid-cols-2 xl:grid-cols-3 ${minioEnabled ? '' : 'opacity-50'}`}
          >
            <div className="space-y-1.5">
              <Label className="text-muted-foreground" htmlFor="infra-minio-endpoint">
                {t('minioEndpointLabel')}
              </Label>
              <Input
                id="infra-minio-endpoint"
                value={endpoint}
                placeholder={t('minioEndpointPlaceholder')}
                disabled={!canEdit || !minioEnabled}
                onChange={(event) => setEndpoint(event.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-muted-foreground" htmlFor="infra-minio-region">
                {t('minioRegionLabel')}
              </Label>
              <Input
                id="infra-minio-region"
                value={region}
                placeholder={t('minioRegionPlaceholder')}
                disabled={!canEdit || !minioEnabled}
                onChange={(event) => setRegion(event.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-muted-foreground" htmlFor="infra-minio-bucket">
                {t('minioBucketLabel')}
              </Label>
              <Input
                id="infra-minio-bucket"
                value={bucket}
                placeholder={t('minioBucketPlaceholder')}
                disabled={!canEdit || !minioEnabled}
                onChange={(event) => setBucket(event.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-muted-foreground" htmlFor="infra-minio-access">
                {t('minioAccessLabel')}
              </Label>
              <Input
                id="infra-minio-access"
                type="password"
                autoComplete="new-password"
                value={accessKeyId}
                placeholder={dataSource?.minio ? savedSecretPlaceholder : secretPlaceholder}
                disabled={!canEdit || !minioEnabled}
                onChange={(event) => setAccessKeyId(event.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-muted-foreground" htmlFor="infra-minio-secret">
                {t('minioSecretLabel')}
              </Label>
              <Input
                id="infra-minio-secret"
                type="password"
                autoComplete="new-password"
                value={secretAccessKey}
                placeholder={dataSource?.minio ? savedSecretPlaceholder : secretPlaceholder}
                disabled={!canEdit || !minioEnabled}
                onChange={(event) => setSecretAccessKey(event.target.value)}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit" disabled={!canEdit || saving}>
              {saving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
              {saving ? t('saving') : t('save')}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => void handleTest()}
              disabled={!canEdit || testing}
            >
              {testing ? <Loader2 className="size-4 animate-spin" /> : <Plug className="size-4" />}
              {testing ? t('testing') : t('test')}
            </Button>
            <span className="text-muted-foreground text-xs">{t('testUsesSaved')}</span>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
