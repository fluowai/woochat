'use client';

import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Loader2, RotateCcw, Sparkles } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { useAuth } from '@/hooks/use-auth';
import { resolveSegment, type SegmentId } from '@/lib/segments';
import type { EffectiveAccountModule, ModuleCode } from '@/lib/saas/modules';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { NichePicker } from '@/components/onboarding/niche-picker';
import { SettingsPanelHead } from './settings-panel-head';

const CATEGORY_ORDER = [
  'core',
  'vertical',
  'sales',
  'engagement',
  'ai',
  'channels',
  'analytics',
  'platform',
] as const;

const CATEGORY_LABELS: Record<string, string> = {
  core: 'Atendimento & CRM',
  vertical: 'Módulos do Nicho',
  sales: 'Prospecção & Vendas B2B',
  engagement: 'Automação, Funis & Campanhas',
  ai: 'Inteligência Artificial',
  channels: 'Canais & Voz',
  analytics: 'Relatórios',
  platform: 'API & Plataforma',
};

/**
 * Nicho & Módulos settings — lets admins switch their business niche
 * (optionally applying its preset modules + funnel seed) and toggle
 * individual optional modules within their plan's entitlements.
 */
export function SegmentSettings() {
  const {
    accountId,
    canEditSettings,
    accountSegment,
    accountModules,
    modulesLoading,
    refreshProfile,
    refreshModules,
  } = useAuth();
  const t = useTranslations('Settings.segment');

  const [selected, setSelected] = useState<SegmentId>(accountSegment);
  const [applyPresetOnSave, setApplyPresetOnSave] = useState(true);
  const [saving, setSaving] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [togglingCode, setTogglingCode] = useState<ModuleCode | null>(null);

  useEffect(() => {
    setSelected(accountSegment);
  }, [accountSegment]);

  const dirty = selected !== accountSegment;

  const groupedModules = useMemo(() => {
    const groups = new Map<string, EffectiveAccountModule[]>();
    for (const mod of accountModules) {
      const list = groups.get(mod.category) ?? [];
      list.push(mod);
      groups.set(mod.category, list);
    }
    return CATEGORY_ORDER.filter((cat) => (groups.get(cat)?.length ?? 0) > 0).map((cat) => ({
      category: cat,
      label: CATEGORY_LABELS[cat] ?? cat,
      items: groups.get(cat)!,
    }));
  }, [accountModules]);

  async function handleSaveNiche() {
    if (!accountId || !dirty) return;
    setSaving(true);
    try {
      const res = await fetch('/api/account/modules', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          segment: selected,
          applyPreset: applyPresetOnSave,
          completeOnboarding: true,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || t('saveFailed'));
      }
      await Promise.all([refreshProfile(), refreshModules()]);
      toast.success(t('saveSuccess', { name: resolveSegment(selected).name }));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('saveFailed'));
    } finally {
      setSaving(false);
    }
  }

  async function handleRestorePreset() {
    if (!accountId) return;
    setRestoring(true);
    try {
      const res = await fetch('/api/account/modules', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          segment: accountSegment,
          applyPreset: true,
          completeOnboarding: true,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Não foi possível restaurar o padrão.');
      }
      await refreshModules();
      toast.success(`Módulos restaurados para o padrão de ${resolveSegment(accountSegment).name}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao restaurar padrão.');
    } finally {
      setRestoring(false);
    }
  }

  async function handleToggleModule(mod: EffectiveAccountModule, enabled: boolean) {
    if (!canEditSettings || mod.isCore || (!mod.entitledByPlan && enabled)) return;
    setTogglingCode(mod.code);
    try {
      const res = await fetch('/api/account/modules', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ moduleCode: mod.code, enabled }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Não foi possível atualizar o módulo.');
      }
      await refreshModules();
      toast.success(
        enabled
          ? `Módulo "${mod.name}" ativado no menu.`
          : `Módulo "${mod.name}" ocultado do menu.`,
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao atualizar módulo.');
    } finally {
      setTogglingCode(null);
    }
  }

  return (
    <section className="max-w-3xl space-y-6 animate-in fade-in-50 duration-200">
      <SettingsPanelHead title={t('title')} description={t('description')} />

      {/* Block 1: Niche selection */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t('nicheSectionTitle')}</CardTitle>
          <CardDescription>{t('pipelineHint')}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <NichePicker
            value={selected}
            onChange={(seg) => canEditSettings && setSelected(seg)}
            disabled={!canEditSettings || saving || restoring}
            currentSegmentId={accountSegment}
          />

          {dirty && canEditSettings ? (
            <div className="flex items-center gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2.5">
              <Checkbox
                id="apply-preset-on-save"
                checked={applyPresetOnSave}
                onCheckedChange={(checked) => setApplyPresetOnSave(checked === true)}
              />
              <Label
                htmlFor="apply-preset-on-save"
                className="cursor-pointer text-xs font-normal text-foreground"
              >
                {t('applyPresetLabel')}
              </Label>
            </div>
          ) : null}

          {!canEditSettings ? (
            <p className="text-xs text-muted-foreground">{t('adminOnlyHint')}</p>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                onClick={() => void handleSaveNiche()}
                disabled={saving || restoring || !dirty}
                className="gap-2 bg-primary text-primary-foreground hover:bg-primary/90"
              >
                {saving ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    {t('saving')}
                  </>
                ) : (
                  <>
                    <Sparkles className="size-4" />
                    {t('save')}
                  </>
                )}
              </Button>

              {!dirty ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => void handleRestorePreset()}
                  disabled={saving || restoring || modulesLoading}
                  className="gap-2"
                >
                  {restoring ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <RotateCcw className="size-4" />
                  )}
                  {t('restorePreset')}
                </Button>
              ) : null}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Block 2: Individual module switches */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t('modulesSectionTitle')}</CardTitle>
          <CardDescription>{t('modulesSectionDesc')}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {modulesLoading ? (
            <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" />
              Carregando módulos da conta...
            </div>
          ) : (
            groupedModules.map((group) => (
              <div key={group.category} className="space-y-2.5">
                <h4 className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                  {group.label}
                </h4>
                <div className="divide-y divide-border rounded-xl border border-border">
                  {group.items.map((mod) => {
                    const isLockedByPlan = !mod.entitledByPlan;
                    const disabled =
                      !canEditSettings ||
                      mod.isCore ||
                      isLockedByPlan ||
                      togglingCode === mod.code;

                    return (
                      <div
                        key={mod.code}
                        className="flex items-center justify-between gap-4 px-4 py-3"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-medium text-foreground">
                              {mod.name}
                            </span>
                            {mod.isCore ? (
                              <Badge variant="secondary" className="text-[10px]">
                                Essencial
                              </Badge>
                            ) : isLockedByPlan ? (
                              <Badge variant="outline" className="text-[10px] text-amber-600 dark:text-amber-400">
                                Indisponível no plano
                              </Badge>
                            ) : mod.source === 'manual' ? (
                              <Badge variant="outline" className="text-[10px]">
                                Personalizado
                              </Badge>
                            ) : null}
                          </div>
                          {mod.description ? (
                            <p className="text-xs text-muted-foreground">
                              {mod.description}
                            </p>
                          ) : null}
                        </div>

                        <Switch
                          checked={mod.effectiveEnabled}
                          disabled={disabled}
                          aria-label={`Alternar módulo ${mod.name}`}
                          onCheckedChange={(checked) =>
                            void handleToggleModule(mod, Boolean(checked))
                          }
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </section>
  );
}
