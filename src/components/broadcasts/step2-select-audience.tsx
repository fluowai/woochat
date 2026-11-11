'use client';

import { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import * as XLSX from 'xlsx';
import { createClient } from '@/lib/supabase/client';
import {
  countAudience,
  type AudienceConfig,
  type AudienceType,
  type CsvAudienceRow,
  type CustomFieldFilter,
  type CustomFieldOperator,
} from '@/lib/broadcast-audience';
import { parseBroadcastCsv } from '@/lib/broadcast-csv';
import { CustomField, Tag } from '@/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from 'sonner';
import {
  Users,
  Tags,
  Filter,
  Upload,
  FileText,
  Loader2,
  ArrowRight,
  ArrowLeft,
  X,
  Compass,
  Phone,
  Search,
} from 'lucide-react';
import { useTranslations } from 'next-intl';

interface ProspectingLeadItem {
  id: string;
  name: string;
  trade_name?: string;
  phone?: string;
  city?: string;
  state?: string;
  source?: string;
  status?: string;
}

interface Step2Props {
  audience: AudienceConfig;
  onUpdate: (audience: AudienceConfig) => void;
  onNext: () => void;
  onBack: () => void;
}

function normalizePhoneCandidate(raw: string): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (raw.trim().startsWith('+')) return `+${digits}`;
  if ((digits.length === 10 || digits.length === 11) && !digits.startsWith('55')) {
    return `+55${digits}`;
  }
  return `+${digits}`;
}

export function Step2SelectAudience({
  audience,
  onUpdate,
  onNext,
  onBack,
}: Step2Props) {
  const t = useTranslations('Broadcasts.wizard');

  const OPERATOR_OPTIONS = useMemo<{ value: CustomFieldOperator; label: string }[]>(() => [
    { value: 'is', label: t('selectAudience.operatorIs') },
    { value: 'is_not', label: t('selectAudience.operatorIsNot') },
    { value: 'contains', label: t('selectAudience.operatorContains') },
  ], [t]);

  const audienceOptions = useMemo<{
    type: AudienceType;
    label: string;
    description: string;
    icon: typeof Users;
  }[]>(() => [
    {
      type: 'prospecting',
      label: 'Lista Prospectada (Maps / CNPJ / Leads)',
      description: 'Use os leads já capturados na aba Prospecção B2B com telefone.',
      icon: Compass,
    },
    {
      type: 'csv',
      label: 'Upload de Lista (CSV / XLSX)',
      description: 'Importe uma planilha Excel (.xlsx) ou CSV com telefones e nomes.',
      icon: Upload,
    },
    {
      type: 'all',
      label: t('selectAudience.method.all'),
      description: t('selectAudience.allDescLoading'),
      icon: Users,
    },
    {
      type: 'tags',
      label: t('selectAudience.method.tags'),
      description: t('selectAudience.tagDesc'),
      icon: Tags,
    },
    {
      type: 'custom_field',
      label: t('selectAudience.method.customField'),
      description: t('selectAudience.customFieldDesc'),
      icon: Filter,
    },
  ], [t]);

  const [tags, setTags] = useState<Tag[]>([]);
  const [customFields, setCustomFields] = useState<CustomField[]>([]);
  const [loadingTags, setLoadingTags] = useState(false);
  const [loadingFields, setLoadingFields] = useState(false);
  const [estimatedCount, setEstimatedCount] = useState<number | null>(null);
  const [loadingCount, setLoadingCount] = useState(false);

  // Prospecting leads state
  const [prospectingLeads, setProspectingLeads] = useState<ProspectingLeadItem[]>([]);
  const [loadingProspecting, setLoadingProspecting] = useState(false);
  const [prospectingSearch, setProspectingSearch] = useState('');
  const [selectedLeadIds, setSelectedLeadIds] = useState<Record<string, boolean>>({});

  // File upload state
  const [pickedCsvName, setPickedCsvName] = useState<string | null>(null);
  const csvInputRef = useRef<HTMLInputElement>(null);

  const csvCount = audience.csvContacts?.length ?? 0;
  const csvFileName = csvCount > 0 ? pickedCsvName : null;

  useEffect(() => {
    async function fetchTags() {
      setLoadingTags(true);
      try {
        const supabase = createClient();
        const { data } = await supabase.from('tags').select('*').order('name');
        setTags(data ?? []);
      } finally {
        setLoadingTags(false);
      }
    }
    fetchTags();
  }, []);

  useEffect(() => {
    if (audience.type !== 'custom_field') return;
    async function fetchFields() {
      setLoadingFields(true);
      try {
        const supabase = createClient();
        const { data } = await supabase
          .from('custom_fields')
          .select('*')
          .order('field_name');
        setCustomFields(data ?? []);
      } finally {
        setLoadingFields(false);
      }
    }
    fetchFields();
  }, [audience.type]);

  // Load prospecting leads when 'prospecting' tab is active
  useEffect(() => {
    if (audience.type !== 'prospecting') return;
    let cancelled = false;
    (async () => {
      setLoadingProspecting(true);
      try {
        const res = await fetch('/api/prospecting/leads?limit=200');
        const json = await res.json();
        if (!res.ok || cancelled) return;
        const withPhone = ((json.leads || []) as ProspectingLeadItem[]).filter(
          (l) => Boolean(l.phone && l.phone.replace(/\D/g, '').length >= 8)
        );
        setProspectingLeads(withPhone);
        // Auto-select all leads with phone if none selected yet
        if (withPhone.length > 0 && (!audience.prospectingContacts || audience.prospectingContacts.length === 0)) {
          const allMap: Record<string, boolean> = {};
          const mapped: CsvAudienceRow[] = [];
          for (const l of withPhone) {
            allMap[l.id] = true;
            const phone = normalizePhoneCandidate(l.phone || '');
            if (phone) {
              mapped.push({
                phone,
                name: l.trade_name || l.name,
                company: l.name,
                city: l.city,
              });
            }
          }
          setSelectedLeadIds(allMap);
          onUpdate({ ...audience, prospectingContacts: mapped });
        }
      } catch {
        toast.error('Erro ao carregar leads prospectados.');
      } finally {
        if (!cancelled) setLoadingProspecting(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [audience.type]); // eslint-disable-line react-hooks/exhaustive-deps

  const fetchEstimatedCount = useCallback(async () => {
    setLoadingCount(true);
    try {
      setEstimatedCount(
        await countAudience(createClient(), {
          type: audience.type,
          tagIds: audience.tagIds,
          customField: audience.customField,
          csvContacts: audience.csvContacts,
          prospectingContacts: audience.prospectingContacts,
          excludeTagIds: audience.excludeTagIds,
        }),
      );
    } catch {
      setEstimatedCount(null);
    } finally {
      setLoadingCount(false);
    }
  }, [
    audience.type,
    audience.tagIds,
    audience.customField,
    audience.csvContacts,
    audience.prospectingContacts,
    audience.excludeTagIds,
  ]);

  useEffect(() => {
    fetchEstimatedCount();
  }, [fetchEstimatedCount]);

  function syncProspectingSelection(nextMap: Record<string, boolean>) {
    setSelectedLeadIds(nextMap);
    const rows: CsvAudienceRow[] = [];
    for (const l of prospectingLeads) {
      if (!nextMap[l.id]) continue;
      const phone = normalizePhoneCandidate(l.phone || '');
      if (phone) {
        rows.push({
          phone,
          name: l.trade_name || l.name,
          company: l.name,
          city: l.city,
        });
      }
    }
    onUpdate({ ...audience, prospectingContacts: rows });
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const selected = e.target.files?.[0];
    if (!selected) return;

    const lowerName = selected.name.toLowerCase();
    if (lowerName.endsWith('.xlsx') || lowerName.endsWith('.xls')) {
      try {
        const buffer = await selected.arrayBuffer();
        const workbook = XLSX.read(buffer, { type: 'array' });
        const sheet = workbook.Sheets[workbook.SheetNames[0]];
        const jsonRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });

        const parsedContacts: CsvAudienceRow[] = [];
        for (const r of jsonRows) {
          const entries = Object.entries(r);
          const phoneEntry = entries.find(([k]) =>
            /tel|cel|whats|fone|phone|numero|número/i.test(k)
          );
          const nameEntry = entries.find(([k]) => /nome|name|contato/i.test(k));
          const companyEntry = entries.find(([k]) => /empresa|company|fantasia|razao/i.test(k));
          const cityEntry = entries.find(([k]) => /cidade|city|municipio/i.test(k));

          const rawPhone = String(phoneEntry?.[1] || '').trim();
          const phone = normalizePhoneCandidate(rawPhone);
          if (phone.replace(/\D/g, '').length >= 10) {
            parsedContacts.push({
              phone,
              name: String(nameEntry?.[1] || '').trim() || undefined,
              company: String(companyEntry?.[1] || '').trim() || undefined,
              city: String(cityEntry?.[1] || '').trim() || undefined,
            });
          }
        }

        if (parsedContacts.length === 0) {
          toast.error('Nenhum telefone válido encontrado na planilha Excel.');
          e.target.value = '';
          return;
        }
        setPickedCsvName(selected.name);
        onUpdate({ ...audience, csvContacts: parsedContacts });
        toast.success(`${parsedContacts.length} contatos importados da planilha!`);
      } catch {
        toast.error('Falha ao ler arquivo Excel (.xlsx/.xls).');
      }
      return;
    }

    const result = parseBroadcastCsv(await selected.text());

    if (!result.ok) {
      toast.error(
        result.error === 'missing_phone_column'
          ? t('selectAudience.errorCsvMissingPhone')
          : t('selectAudience.errorCsvParse'),
      );
      e.target.value = '';
      setPickedCsvName(null);
      onUpdate({ ...audience, csvContacts: undefined });
      return;
    }

    if (result.invalid > 0) {
      toast.warning(
        t('selectAudience.csvInvalidPhones', { count: result.invalid }),
      );
    }

    setPickedCsvName(selected.name);
    onUpdate({ ...audience, csvContacts: result.contacts });
  }

  function toggleTag(tagId: string) {
    const current = audience.tagIds ?? [];
    const updated = current.includes(tagId)
      ? current.filter((id) => id !== tagId)
      : [...current, tagId];
    onUpdate({ ...audience, tagIds: updated });
  }

  function toggleExcludeTag(tagId: string) {
    const current = audience.excludeTagIds ?? [];
    const updated = current.includes(tagId)
      ? current.filter((id) => id !== tagId)
      : [...current, tagId];
    onUpdate({ ...audience, excludeTagIds: updated });
  }

  function updateCustomField(patch: Partial<CustomFieldFilter>) {
    const prev = audience.customField ?? {
      fieldId: '',
      operator: 'is' as CustomFieldOperator,
      value: '',
    };
    onUpdate({ ...audience, customField: { ...prev, ...patch } });
  }

  const filteredProspecting = prospectingLeads.filter((l) => {
    if (!prospectingSearch.trim()) return true;
    const term = prospectingSearch.toLowerCase();
    return (
      l.name?.toLowerCase().includes(term) ||
      l.trade_name?.toLowerCase().includes(term) ||
      l.city?.toLowerCase().includes(term) ||
      l.phone?.includes(term)
    );
  });

  const isValid =
    audience.type === 'all' ||
    (audience.type === 'tags' && audience.tagIds && audience.tagIds.length > 0) ||
    (audience.type === 'custom_field' &&
      !!audience.customField?.fieldId &&
      audience.customField.value.length > 0) ||
    (audience.type === 'csv' &&
      audience.csvContacts &&
      audience.csvContacts.length > 0) ||
    (audience.type === 'prospecting' &&
      audience.prospectingContacts &&
      audience.prospectingContacts.length > 0);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-foreground">
          Selecione a Lista / Público da Campanha
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Escolha uma lista prospectada no Maps/CNPJ, faça upload de planilha (CSV/XLSX) ou filtre seus contatos do CRM.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {audienceOptions.map((option) => {
          const isSelected = audience.type === option.type;
          const Icon = option.icon;
          return (
            <button
              key={option.type}
              type="button"
              onClick={() =>
                onUpdate({
                  ...audience,
                  type: option.type,
                  tagIds: option.type === 'tags' ? audience.tagIds : undefined,
                  customField:
                    option.type === 'custom_field' ? audience.customField : undefined,
                  csvContacts:
                    option.type === 'csv' ? audience.csvContacts : undefined,
                  prospectingContacts:
                    option.type === 'prospecting' ? audience.prospectingContacts : undefined,
                })
              }
              className={`flex items-start gap-3 rounded-xl border p-4 text-left transition-all ${
                isSelected
                  ? 'border-primary bg-primary/5 ring-1 ring-primary/30'
                  : 'border-border bg-card/50 hover:border-border'
              }`}
            >
              <div
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                  isSelected
                    ? 'bg-primary/10 text-primary'
                    : 'bg-muted text-muted-foreground'
                }`}
              >
                <Icon className="h-4 w-4" />
              </div>
              <div>
                <p className="text-sm font-medium text-foreground">{option.label}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {option.description}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Lista Prospectada */}
      {audience.type === 'prospecting' && (
        <div className="rounded-xl border border-border bg-card/50 p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <p className="text-sm font-medium text-foreground">
              Leads Prospectados com Telefone ({prospectingLeads.length})
            </p>
            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={prospectingSearch}
                  onChange={(e) => setProspectingSearch(e.target.value)}
                  placeholder="Filtrar por nome ou cidade..."
                  className="h-8 pl-8 text-xs w-52"
                />
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 text-xs"
                onClick={() => {
                  const allSelected = prospectingLeads.every((l) => selectedLeadIds[l.id]);
                  const next: Record<string, boolean> = {};
                  if (!allSelected) prospectingLeads.forEach((l) => (next[l.id] = true));
                  syncProspectingSelection(next);
                }}
              >
                {prospectingLeads.every((l) => selectedLeadIds[l.id])
                  ? 'Limpar Seleção'
                  : 'Selecionar Todos'}
              </Button>
            </div>
          </div>

          {loadingProspecting ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-5 w-5 animate-spin text-primary" />
            </div>
          ) : filteredProspecting.length === 0 ? (
            <p className="text-xs text-muted-foreground py-4 text-center">
              Nenhum lead prospectado com telefone encontrado. Capture empresas na aba Prospecção B2B primeiro.
            </p>
          ) : (
            <div className="max-h-56 overflow-y-auto divide-y divide-border/50 rounded-lg border bg-background">
              {filteredProspecting.map((lead) => (
                <label
                  key={lead.id}
                  className="flex items-center justify-between gap-3 px-3 py-2 text-xs hover:bg-muted/40 cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <input
                      type="checkbox"
                      checked={!!selectedLeadIds[lead.id]}
                      onChange={(e) =>
                        syncProspectingSelection({
                          ...selectedLeadIds,
                          [lead.id]: e.target.checked,
                        })
                      }
                      className="rounded border-border text-primary"
                    />
                    <div className="min-w-0">
                      <p className="font-medium text-foreground truncate">
                        {lead.trade_name || lead.name}
                      </p>
                      <p className="text-[11px] text-muted-foreground truncate">
                        {lead.city ? `${lead.city}${lead.state ? ` - ${lead.state}` : ''}` : 'Sem cidade'}
                      </p>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 font-mono text-foreground shrink-0">
                    <Phone className="h-3 w-3 text-emerald-500" /> {lead.phone}
                  </span>
                </label>
              ))}
            </div>
          )}
        </div>
      )}

      {audience.type === 'tags' && (
        <div className="rounded-xl border border-border bg-card/50 p-4">
          <p className="mb-3 text-sm font-medium text-foreground">{t('selectAudience.selectTags')}</p>
          {loadingTags ? (
            <Loader2 className="h-5 w-5 animate-spin text-primary" />
          ) : tags.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              {t('selectAudience.noTagsFound')}
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {tags.map((tag) => {
                const isSelected = audience.tagIds?.includes(tag.id);
                return (
                  <button
                    key={tag.id}
                    type="button"
                    onClick={() => toggleTag(tag.id)}
                    className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-medium transition-all ${
                      isSelected
                        ? 'border-primary/30 bg-primary/10 text-primary'
                        : 'border-border bg-muted text-muted-foreground hover:border-border'
                    }`}
                  >
                    <span
                      className="mr-1.5 h-2 w-2 rounded-full"
                      style={{ backgroundColor: tag.color }}
                    />
                    {tag.name}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {audience.type === 'custom_field' && (
        <div className="space-y-3 rounded-xl border border-border bg-card/50 p-4">
          <p className="text-sm font-medium text-foreground">{t('selectAudience.method.customField')}</p>
          {loadingFields ? (
            <Loader2 className="h-5 w-5 animate-spin text-primary" />
          ) : customFields.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              {t('selectAudience.errorLoadFields')}
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_140px_minmax(0,1fr)]">
              <select
                value={audience.customField?.fieldId ?? ''}
                onChange={(e) => updateCustomField({ fieldId: e.target.value })}
                className="h-9 rounded-lg border border-border bg-muted px-2.5 text-sm text-foreground outline-none focus:border-primary focus:ring-1 focus:ring-primary"
              >
                <option value="">{t('selectAudience.selectField')}</option>
                {customFields.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.field_name}
                  </option>
                ))}
              </select>
              <select
                value={audience.customField?.operator ?? 'is'}
                onChange={(e) =>
                  updateCustomField({
                    operator: e.target.value as CustomFieldOperator,
                  })
                }
                className="h-9 rounded-lg border border-border bg-muted px-2.5 text-sm text-foreground outline-none focus:border-primary focus:ring-1 focus:ring-primary"
              >
                {OPERATOR_OPTIONS.map((op) => (
                  <option key={op.value} value={op.value}>
                    {op.label}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={audience.customField?.value ?? ''}
                onChange={(e) => updateCustomField({ value: e.target.value })}
                placeholder={t('selectAudience.valuePlaceholder')}
                className="h-9 rounded-lg border border-border bg-muted px-2.5 text-sm text-foreground outline-none placeholder:text-muted-foreground focus:border-primary focus:ring-1 focus:ring-primary"
              />
            </div>
          )}
        </div>
      )}

      {audience.type === 'csv' && (
        <div className="space-y-3 rounded-xl border border-border bg-card/50 p-4">
          <div>
            <p className="text-sm font-medium text-foreground">
              Enviar Lista de Planilha (.CSV, .XLSX ou .XLS)
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Mapeia automaticamente colunas de Telefone/WhatsApp, Nome, Empresa e Cidade.
            </p>
          </div>

          <button
            type="button"
            onClick={() => csvInputRef.current?.click()}
            className="group flex w-full flex-col items-center gap-2 rounded-lg border border-dashed border-border bg-muted/40 px-4 py-6 text-center transition-colors hover:border-primary/40 hover:bg-muted/70"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-muted text-muted-foreground group-hover:text-foreground">
              {csvFileName ? <FileText className="h-5 w-5" /> : <Upload className="h-5 w-5" />}
            </div>
            <p className="text-sm text-foreground">
              {csvFileName ?? 'Clique para selecionar arquivo CSV ou Excel (.xlsx)'}
            </p>
            {csvCount > 0 && (
              <p className="text-xs text-primary">
                {t('selectAudience.csvContactsFound', { count: csvCount })}
              </p>
            )}
          </button>

          <input
            ref={csvInputRef}
            type="file"
            accept=".csv,.xlsx,.xls,text/csv"
            onChange={handleFileChange}
            className="hidden"
          />
        </div>
      )}

      {/* Exclude list */}
      <div className="rounded-xl border border-border bg-card/50 p-4">
        <div className="mb-3 flex items-center gap-2">
          <X className="h-4 w-4 text-red-400" />
          <p className="text-sm font-medium text-foreground">
            {t('selectAudience.excludeTags')}
          </p>
        </div>
        {tags.length === 0 ? (
          <p className="text-xs text-muted-foreground">{t('selectAudience.noTagsFound')}</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {tags.map((tag) => {
              const isExcluded = audience.excludeTagIds?.includes(tag.id);
              return (
                <button
                  key={tag.id}
                  type="button"
                  onClick={() => toggleExcludeTag(tag.id)}
                  className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-medium transition-all ${
                    isExcluded
                      ? 'border-red-500/30 bg-red-500/10 text-red-300'
                      : 'border-border bg-muted text-muted-foreground hover:border-border'
                  }`}
                >
                  <span
                    className="mr-1.5 h-2 w-2 rounded-full"
                    style={{ backgroundColor: tag.color }}
                  />
                  {tag.name}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Audience Summary */}
      <div className="rounded-xl border border-border bg-card/50 p-4">
        <p className="mb-2 text-sm font-medium text-foreground">{t('selectAudience.audienceSummary')}</p>
        {loadingCount ? (
          <div className="flex items-center gap-2">
            <Loader2 className="h-4 w-4 animate-spin text-primary" />
            <span className="text-xs text-muted-foreground">{t('selectAudience.calculating')}</span>
          </div>
        ) : estimatedCount !== null ? (
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-primary" />
            <span className="text-sm text-foreground">
              {estimatedCount.toLocaleString()}
            </span>
            <span className="text-xs text-muted-foreground">{t('selectAudience.estimatedRecipients')}</span>
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">
            {t('selectAudience.selectTypeForEstimate')}
          </p>
        )}
      </div>

      <div className="flex items-center justify-between border-t border-border pt-4">
        <Button
          variant="outline"
          onClick={onBack}
          className="border-border text-muted-foreground"
        >
          <ArrowLeft className="h-4 w-4 mr-1" />
          {t('back')}
        </Button>
        <Button
          onClick={onNext}
          disabled={!isValid}
          className="bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
        >
          {t('next')}
          <ArrowRight className="h-4 w-4 ml-1" />
        </Button>
      </div>
    </div>
  );
}
