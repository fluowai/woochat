'use client';

import { useEffect, useState } from 'react';
import { KeyRound, Loader2, Server } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { RelativeTime } from '@/components/licensing/relative-time';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { normalizeLicenseStatus, shortJti } from '@/lib/licensing/license-status';

interface LicenseView {
  jti: string;
  installation_id: string;
  mode: string;
  valid_until: string;
  grace_period_days: number;
  status: string;
  issued_at: string;
  status_calculated: string;
}

interface StackView {
  installation_id: string;
  mode: string;
  app_version: string | null;
  host: string | null;
  last_seen: string;
  status: string;
}

function statusTone(status: string): string {
  if (status === 'active') return 'border-emerald-500/20 bg-emerald-500/10 text-emerald-500';
  if (status === 'grace') return 'border-amber-500/20 bg-amber-500/10 text-amber-500';
  if (status === 'revoked') return 'border-red-500/20 bg-red-500/10 text-red-500';
  return 'border-border bg-muted text-muted-foreground';
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function LicensePanel({ canView }: { canView: boolean }) {
  const t = useTranslations('Reseller.licensePanel');
  const tLicense = useTranslations('License');
  const tStack = useTranslations('Stacks');

  const [loading, setLoading] = useState(canView);
  const [error, setError] = useState<string | null>(null);
  const [license, setLicense] = useState<LicenseView | null>(null);
  const [stacks, setStacks] = useState<StackView[]>([]);

  useEffect(() => {
    if (!canView) return;
    let cancelled = false;

    async function load() {
      try {
        const res = await fetch('/api/reseller/license', { cache: 'no-store' });
        const payload = (await res.json().catch(() => ({}))) as {
          error?: string;
          license?: LicenseView | null;
          stacks?: StackView[];
        };
        if (cancelled) return;
        if (!res.ok) {
          setError(payload.error ?? t('loadFailed'));
          return;
        }
        setLicense(payload.license ?? null);
        setStacks(payload.stacks ?? []);
      } catch (err) {
        console.error('[LicensePanel] load error:', err);
        if (!cancelled) setError(t('networkError'));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [canView]);

  if (!canView) {
    return (
      <Card className="border-border bg-card">
        <CardHeader>
          <div className="flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-primary" />
            <CardTitle className="text-lg">{t('title')}</CardTitle>
          </div>
          <CardDescription>{t('description')}</CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground rounded-lg border border-border bg-background/50 p-3 text-xs">
            {t('superAdminOnly')}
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

  const status = license ? normalizeLicenseStatus(license.status_calculated) : null;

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
        {error ? (
          <p className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-500">
            {error}
          </p>
        ) : null}

        {!error && !license ? (
          <div className="space-y-1 py-6 text-center">
            <p className="text-sm text-foreground">{t('empty')}</p>
            <p className="text-muted-foreground text-xs">{t('emptyHint')}</p>
          </div>
        ) : null}

        {!error && license && status ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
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
              <span className="font-mono text-xs text-muted-foreground" title={license.jti}>
                {shortJti(license.jti)}
              </span>
            </div>

            <dl className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1">
                <dt className="text-muted-foreground text-xs">{t('installation')}</dt>
                <dd className="font-mono text-sm text-foreground">
                  {license.installation_id}
                </dd>
              </div>
              <div className="space-y-1">
                <dt className="text-muted-foreground text-xs">{t('mode')}</dt>
                <dd className="text-sm text-foreground">
                  {license.mode === 'self_hosted'
                    ? tLicense('modeSelfHosted')
                    : tLicense('modeHosted')}
                </dd>
              </div>
              <div className="space-y-1">
                <dt className="text-muted-foreground text-xs">{t('validUntil')}</dt>
                <dd className="text-sm text-foreground">
                  {formatDate(license.valid_until)}
                </dd>
              </div>
              <div className="space-y-1">
                <dt className="text-muted-foreground text-xs">{t('grace')}</dt>
                <dd className="text-sm text-foreground">
                  {tLicense('graceDays', { days: license.grace_period_days })}
                </dd>
              </div>
            </dl>
          </div>
        ) : null}

        <div className="space-y-3 border-t border-border pt-6">
          <div className="flex items-center gap-2">
            <Server className="h-4 w-4 text-primary" />
            <h3 className="text-sm font-semibold text-foreground">{t('stacksTitle')}</h3>
          </div>

          {stacks.length === 0 ? (
            <p className="py-4 text-center text-sm text-muted-foreground">
              {t('stacksEmpty')}
            </p>
          ) : (
            <div className="divide-y divide-border">
              {stacks.map((stack) => (
                <div
                  key={stack.installation_id}
                  className="flex flex-wrap items-center justify-between gap-2 py-3"
                >
                  <div className="min-w-0">
                    <p className="truncate font-mono text-sm text-foreground">
                      {stack.installation_id}
                    </p>
                    <p className="text-muted-foreground truncate text-xs">
                      {[
                        stack.mode === 'self_hosted'
                          ? tLicense('modeSelfHosted')
                          : tLicense('modeHosted'),
                        stack.app_version ?? '-',
                        stack.host ?? '-',
                      ].join(' · ')}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-muted-foreground text-xs">
                      <RelativeTime value={stack.last_seen} />
                    </span>
                    <Badge className={`text-[10px] uppercase ${statusTone(stack.status)}`}>
                      {stack.status === 'active'
                        ? tStack('status.active')
                        : stack.status === 'locked'
                          ? tStack('status.locked')
                          : tStack('status.unknown')}
                    </Badge>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
