'use client';

import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Check, Loader2, Store } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { createClient } from '@/lib/supabase/client';
import { useAuth } from '@/hooks/use-auth';
import { listSegments, type SegmentId } from '@/lib/segments';
import { getAccountSegment, setAccountSegment } from '@/lib/segments/seeding';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { SettingsPanelHead } from './settings-panel-head';

/**
 * Sales-segment settings — the account's vertical (imobiliárias, home
 * care, serviços, genérico). The choice lives in `accounts.segment` and
 * drives the funnel the onboarding seeds (stages + custom fields).
 *
 * The `accounts_update` RLS policy (017) restricts the write to admins+,
 * so non-admins see a disabled, read-only control — same gate as the
 * currency setting next door.
 */
export function SegmentSettings() {
  const supabase = createClient();
  const { accountId, canEditSettings } = useAuth();
  const t = useTranslations('Settings.segment');

  const segments = listSegments();

  const [available, setAvailable] = useState(true);
  const [current, setCurrent] = useState<SegmentId | null>(null);
  const [selected, setSelected] = useState<SegmentId | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!accountId) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      const status = await getAccountSegment(supabase, accountId);
      if (cancelled) return;
      setAvailable(status.available);
      setCurrent(status.segmentId);
      setSelected(status.segmentId ?? 'generico');
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [accountId, supabase]);

  const dirty = selected != null && selected !== current;

  async function handleSave() {
    if (!accountId || !selected || !dirty) return;
    setSaving(true);
    const result = await setAccountSegment(supabase, {
      accountId,
      segmentId: selected,
    });
    setSaving(false);
    if (!result.ok) {
      toast.error(t('saveFailed'));
      return;
    }
    setCurrent(selected);
    toast.success(t('saveSuccess', { name: result.segment.name }));
  }

  return (
    <section className="max-w-2xl animate-in fade-in-50 duration-200">
      <SettingsPanelHead title={t('title')} description={t('description')} />

      {!loading && !available ? (
        <Card>
          <CardContent className="py-6">
            <p className="text-sm text-muted-foreground">{t('unavailable')}</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            {segments.map((segment) => {
              const isSelected = selected === segment.id;
              const isCurrent = current === segment.id;
              return (
                <button
                  key={segment.id}
                  type="button"
                  onClick={() => canEditSettings && setSelected(segment.id)}
                  disabled={!canEditSettings || loading}
                  aria-pressed={isSelected}
                  className={cn(
                    'flex flex-col items-start gap-2 rounded-xl border p-4 text-left transition-colors',
                    isSelected
                      ? 'border-primary bg-primary-soft'
                      : 'border-border bg-card hover:border-primary-soft-2 hover:bg-card-2',
                    (!canEditSettings || loading) && 'cursor-not-allowed opacity-70',
                  )}
                >
                  <span className="flex w-full items-center gap-2">
                    <Store
                      className={cn(
                        'size-4 shrink-0',
                        isSelected ? 'text-primary' : 'text-muted-foreground',
                      )}
                    />
                    <span className="flex-1 text-sm font-semibold text-foreground">
                      {segment.name}
                    </span>
                    {isSelected ? <Check className="size-4 text-primary" /> : null}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {t(`list.${segment.id}`)}
                  </span>
                  <span className="text-[11px] font-medium text-muted-foreground">
                    {t('meta', {
                      stages: segment.stages.length,
                      fields: segment.fields.length,
                    })}
                    {isCurrent ? ` · ${t('current')}` : ''}
                  </span>
                </button>
              );
            })}
          </div>

          <p className="text-xs text-muted-foreground">{t('pipelineHint')}</p>

          {!canEditSettings ? (
            <p className="text-xs text-muted-foreground">{t('adminOnlyHint')}</p>
          ) : (
            <Button
              onClick={handleSave}
              disabled={saving || loading || !dirty}
              className="bg-primary text-primary-foreground hover:bg-primary/90"
            >
              {saving ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  {t('saving')}
                </>
              ) : (
                t('save')
              )}
            </Button>
          )}
        </div>
      )}
    </section>
  );
}
