'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { ModuleGate } from '@/components/layout/module-gate';
import Link from 'next/link';
import {
  BookmarkCheck,
  Building2,
  Compass,
  FileSpreadsheet,
  MapPin,
  Plus,
  Radio,
  Sparkles,
  Upload,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { createClient } from '@/lib/supabase/client';
import type { EnrichedCompany } from '@/lib/prospecting/cnpj-service';
import type { PlaceSearchResult } from '@/lib/prospecting/google-maps';
import {
  CNAE_PRESETS,
  formatCnpjMask,
  formatCurrencyBRL,
  parseReceitaPhone,
  type RadarLeadResult,
} from '@/lib/prospecting/radar-presets';
import { RadarTab } from '@/components/prospecting/radar-tab';
import { MapsTab } from '@/components/prospecting/maps-tab';
import { CnpjLookupTab } from '@/components/prospecting/cnpj-lookup-tab';
import { SavedSearchesTab } from '@/components/prospecting/saved-searches-tab';
import { LeadsTab } from '@/components/prospecting/leads-tab';
import { ImportTab } from '@/components/prospecting/import-tab';
import { FunnelModal } from '@/components/prospecting/funnel-modal';
import {
  PROVIDER_DISPLAY_NAMES,
  type PipelineOption,
  type ProspectingLead,
  type SavedSearchList,
} from '@/components/prospecting/types';

function ProspectingPageContent() {
  const [tab, setTab] = useState<'radar' | 'maps' | 'cnpj' | 'saved' | 'leads' | 'import'>('radar');

  // --- TAB 0: Radar CNPJ ---
  const [radarCnae, setRadarCnae] = useState('5611201');
  const [radarCustomCnae, setRadarCustomCnae] = useState('');
  const [radarUf, setRadarUf] = useState('SP');
  const [radarCity, setRadarCity] = useState('');
  const [radarDays, setRadarDays] = useState(0);
  const [radarMinCapital, setRadarMinCapital] = useState(0);
  const [radarOnlyDecisionMaker, setRadarOnlyDecisionMaker] = useState(false);
  const [radarOnlyCellPhone, setRadarOnlyCellPhone] = useState(false);
  const [radarExcludeMei, setRadarExcludeMei] = useState(true);
  const [radarLoading, setRadarLoading] = useState(false);
  const [radarLoadingMore, setRadarLoadingMore] = useState(false);
  const [radarResults, setRadarResults] = useState<RadarLeadResult[]>([]);
  const [radarNotice, setRadarNotice] = useState<string | null>(null);
  const [radarWarning, setRadarWarning] = useState<string | null>(null);
  const [radarProviderUsed, setRadarProviderUsed] = useState<string | null>(null);
  const [radarScannedCount, setRadarScannedCount] = useState<number | null>(null);
  const [radarNextCursor, setRadarNextCursor] = useState<string | undefined>(undefined);
  const [radarHasMore, setRadarHasMore] = useState(false);
  const [selectedRadarLeads, setSelectedRadarLeads] = useState<Record<string, boolean>>({});
  const [savingRadarToLeads, setSavingRadarToLeads] = useState(false);

  // --- Funnel Modal (shared by Radar, CNPJ Lookup & Leads) ---
  const [funnelModalOpen, setFunnelModalOpen] = useState(false);
  const [funnelMode, setFunnelMode] = useState<'radar' | 'leads' | 'cnpj'>('radar');
  const [convertingToFunnel, setConvertingToFunnel] = useState(false);
  const [pipelinesList, setPipelinesList] = useState<PipelineOption[]>([]);
  const [destPipelineId, setDestPipelineId] = useState('');
  const [destStageId, setDestStageId] = useState('');

  // --- TAB 1: Maps Search ---
  const [showOnboardingModal, setShowOnboardingModal] = useState(false);
  const [mapsQuery, setMapsQuery] = useState('');
  const [mapsCity, setMapsCity] = useState('');
  const [mapsState, setMapsState] = useState('');
  const [mapsProvider, setMapsProvider] = useState('auto');
  const [mapsLoading, setMapsLoading] = useState(false);
  const [mapsResults, setMapsResults] = useState<PlaceSearchResult[]>([]);
  const [mapsNotice, setMapsNotice] = useState<string | null>(null);
  const [mapsProviderUsed, setMapsProviderUsed] = useState<string | null>(null);
  const [mapsOverpassQuery, setMapsOverpassQuery] = useState<string | null>(null);
  const [selectedPlaces, setSelectedPlaces] = useState<Record<string, boolean>>({});
  const [savingPlaces, setSavingPlaces] = useState(false);

  // --- TAB 2: CNPJ Lookup ---
  const [cnpjInput, setCnpjInput] = useState('');
  const [cnpjProvider, setCnpjProvider] = useState('auto');
  const [cnpjForceRefresh, setCnpjForceRefresh] = useState(false);
  const [cnpjLoading, setCnpjLoading] = useState(false);
  const [cnpjResult, setCnpjResult] = useState<EnrichedCompany | null>(null);

  // --- TAB SAVED: Pesquisas Salvas ---
  const [savedLists, setSavedLists] = useState<SavedSearchList[]>([]);
  const [savedListsLoading, setSavedListsLoading] = useState(false);
  const [savingSearch, setSavingSearch] = useState(false);

  // --- TAB 3: Leads Management ---
  const [leads, setLeads] = useState<ProspectingLead[]>([]);
  const [leadsTotal, setLeadsTotal] = useState<number>(0);
  const [leadsLoading, setLeadsLoading] = useState(false);
  const [leadsSearch, setLeadsSearch] = useState('');
  const [leadsStatus, setLeadsStatus] = useState('all');
  const [selectedListFilter, setSelectedListFilter] = useState('all');
  const [selectedLeads, setSelectedLeads] = useState<Record<string, boolean>>({});
  const [qualifyingLeads, setQualifyingLeads] = useState(false);
  const [enrichingLeads, setEnrichingLeads] = useState(false);
  const [deletingLeads, setDeletingLeads] = useState(false);
  const [cadencesList, setCadencesList] = useState<Array<{ id: string; name: string }>>([]);
  const [selectedCadenceId, setSelectedCadenceId] = useState('');
  const [enrollingInCadence, setEnrollingInCadence] = useState(false);

  // --- TAB 4: XLSX / CSV Import ---
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [importingFile, setImportingFile] = useState(false);

  const loadSavedLists = useCallback(async () => {
    try {
      setSavedListsLoading(true);
      const res = await fetch('/api/prospecting/lists');
      const json = await res.json();
      if (res.ok) {
        setSavedLists(json.lists || []);
      }
    } catch {
      // ignore initial background failure
    } finally {
      setSavedListsLoading(false);
    }
  }, []);

  const loadLeads = useCallback(async () => {
    try {
      setLeadsLoading(true);
      const params = new URLSearchParams();
      if (leadsStatus !== 'all') params.set('status', leadsStatus);
      if (leadsSearch.trim()) params.set('q', leadsSearch.trim());
      if (selectedListFilter !== 'all') params.set('listId', selectedListFilter);

      const res = await fetch(`/api/prospecting/leads?${params.toString()}`);
      const json = await res.json();
      if (res.ok) {
        setLeads(json.leads || []);
        setLeadsTotal(typeof json.total === 'number' ? json.total : (json.leads || []).length);
      }
    } catch {
      toast.error('Erro ao carregar lista de leads.');
    } finally {
      setLeadsLoading(false);
    }
  }, [leadsStatus, leadsSearch, selectedListFilter]);

  // Load initial counts on mount
  useEffect(() => {
    loadSavedLists();
    loadLeads();
  }, [loadSavedLists, loadLeads]);

  useEffect(() => {
    if (tab === 'saved') {
      loadSavedLists();
    }
    if (tab === 'leads') {
      loadLeads();
      loadSavedLists();
      fetch('/api/cadences')
        .then((r) => r.json())
        .then((d) => {
          if (d.cadences) {
            setCadencesList(d.cadences);
            if (d.cadences.length > 0 && !selectedCadenceId) {
              setSelectedCadenceId(d.cadences[0].id);
            }
          }
        })
        .catch(() => {});
    }
  }, [tab, loadLeads, loadSavedLists, selectedCadenceId]);

  useEffect(() => {
    const supabase = createClient();
    async function fetchPipelines() {
      try {
        const { data } = await supabase
          .from('pipelines')
          .select('id, name, pipeline_stages(id, name, position)')
          .order('created_at', { ascending: true });

        if (data && data.length > 0) {
          const list = data as unknown as PipelineOption[];
          setPipelinesList(list);
          setDestPipelineId(list[0].id);
          const stages = [...(list[0].pipeline_stages || [])].sort((a, b) => a.position - b.position);
          if (stages.length > 0) {
            setDestStageId(stages[0].id);
          }
        }
      } catch {
        // ignore
      }
    }
    fetchPipelines();
  }, []);

  const handlePipelineChange = (pipelineId: string) => {
    setDestPipelineId(pipelineId);
    const p = pipelinesList.find((item) => item.id === pipelineId);
    if (p && p.pipeline_stages && p.pipeline_stages.length > 0) {
      const sorted = [...p.pipeline_stages].sort((a, b) => a.position - b.position);
      setDestStageId(sorted[0].id);
    } else {
      setDestStageId('');
    }
  };

  // --- Radar CNPJ Search ---
  const executeRadarSearch = async (cursor?: string) => {
    const isLoadMore = Boolean(cursor);
    if (isLoadMore) {
      setRadarLoadingMore(true);
    } else {
      setRadarLoading(true);
      setRadarNotice(null);
      setRadarWarning(null);
      setSelectedRadarLeads({});
    }

    const effectiveCnae =
      radarCnae === 'custom' ? radarCustomCnae.replace(/\D/g, '') : radarCnae;

    if (radarCnae === 'custom' && (!effectiveCnae || effectiveCnae.length < 4)) {
      toast.error('Informe um código CNAE válido com 4 a 7 dígitos.');
      setRadarLoading(false);
      setRadarLoadingMore(false);
      return;
    }

    try {
      const res = await fetch('/api/prospecting/radar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cnae: effectiveCnae || undefined,
          uf: radarUf,
          city: radarCity.trim() || undefined,
          days: radarDays,
          minCapital: radarMinCapital,
          onlyDecisionMaker: radarOnlyDecisionMaker,
          onlyCellPhone: radarOnlyCellPhone,
          excludeMei: radarExcludeMei,
          limit: 30,
          ...(cursor ? { cursor } : {}),
        }),
      });

      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Falha ao consultar Radar na Receita Federal.');

      const incoming: RadarLeadResult[] = json.leads || [];
      setRadarProviderUsed(json.providerUsed || null);
      setRadarNextCursor(json.nextCursor);
      setRadarHasMore(Boolean(json.hasMore));

      if (isLoadMore) {
        setRadarResults((prev) => {
          const seen = new Set(prev.map((p) => p.cnpj));
          return [...prev, ...incoming.filter((l) => !seen.has(l.cnpj))];
        });
        setRadarScannedCount((prev) => (prev ?? 0) + Number(json.scannedCount || 0));
        if (incoming.length === 0) {
          toast.info('Nenhuma nova empresa nesta página com os filtros atuais.');
        } else {
          toast.success(`+${incoming.length} empresas reais carregadas!`);
        }
      } else {
        setRadarResults(incoming);
        setRadarScannedCount(typeof json.scannedCount === 'number' ? json.scannedCount : null);
        setRadarNotice(json.notice || null);
        setRadarWarning(json.warning || null);

        if (incoming.length === 0) {
          toast.info(json.warning || 'Nenhuma empresa localizada com estes filtros.');
        } else {
          toast.success(`${incoming.length} empresas reais localizadas!`);
        }
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setRadarWarning(msg);
      toast.error(msg);
    } finally {
      setRadarLoading(false);
      setRadarLoadingMore(false);
    }
  };

  const handleRadarSearch = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    await executeRadarSearch();
  };

  const handleSaveRadarToLeads = async () => {
    const selected = radarResults.filter((l) => selectedRadarLeads[l.cnpj]);
    if (selected.length === 0) {
      toast.error('Selecione ao menos uma empresa.');
      return;
    }

    setSavingRadarToLeads(true);
    try {
      const res = await fetch('/api/prospecting/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          leads: selected.map((l) => ({
            name: l.nomeFantasia || l.razaoSocial,
            tradeName: l.nomeFantasia,
            legalName: l.razaoSocial,
            cnpj: l.cnpj,
            city: l.municipio,
            state: l.uf,
            address: l.enderecoCompleto,
            phone: l.whatsapp || l.telefone,
            email: l.email,
            cnaePrincipal: l.cnaePrincipal,
            registrationStatus: l.situacao,
            decisionMakerName: l.decisor?.nome,
            decisionMakerTitle: l.decisor?.cargo,
            source: 'radar_receita_federal',
            tags: ['Radar CNPJ', l.cnaePrincipal, l.uf].filter(Boolean),
          })),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Erro ao salvar leads.');
      toast.success(json.message);
      setSelectedRadarLeads({});
      await loadLeads();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setSavingRadarToLeads(false);
    }
  };

  const handleConfirmFunnel = async () => {
    setConvertingToFunnel(true);
    try {
      const payload: Record<string, unknown> = {
        pipelineId: destPipelineId || undefined,
        stageId: destStageId || undefined,
      };

      if (funnelMode === 'radar') {
        const toConvert = radarResults.filter((l) => selectedRadarLeads[l.cnpj]);
        if (toConvert.length === 0) {
          toast.error('Selecione ao menos uma empresa.');
          return;
        }
        payload.rawLeads = toConvert;
      } else if (funnelMode === 'cnpj' && cnpjResult) {
        const decisor = cnpjResult.qsa.find((s) => s.is_decisor) || cnpjResult.qsa[0];
        const parsed = parseReceitaPhone(cnpjResult.telefone);
        payload.rawLeads = [
          {
            cnpj: cnpjResult.cnpj,
            cnpjFormatted: formatCnpjMask(cnpjResult.cnpj),
            razaoSocial: cnpjResult.razaoSocial,
            nomeFantasia: cnpjResult.nomeFantasia,
            cnaePrincipal: cnpjResult.cnaePrincipal,
            cnaeDescricao: cnpjResult.cnaePrincipalDesc,
            capitalSocial: cnpjResult.capitalSocial,
            capitalSocialFormatted: formatCurrencyBRL(cnpjResult.capitalSocial),
            uf: cnpjResult.uf,
            municipio: cnpjResult.municipio,
            enderecoCompleto: [cnpjResult.logradouro, cnpjResult.numero, cnpjResult.bairro].filter(Boolean).join(', '),
            telefone: parsed.display || cnpjResult.telefone,
            whatsapp: parsed.whatsapp,
            email: cnpjResult.email,
            situacao: cnpjResult.situacaoCadastral,
            decisor: decisor
              ? { nome: decisor.nome, qualificacao: decisor.qualificacao, cargo: decisor.qualificacao }
              : undefined,
          },
        ];
      } else {
        const ids = Object.keys(selectedLeads).filter((id) => selectedLeads[id]);
        if (ids.length === 0) {
          toast.error('Selecione ao menos um lead.');
          return;
        }
        payload.leadIds = ids;
      }

      const res = await fetch('/api/prospecting/convert-to-crm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Erro ao enviar para o funil.');

      toast.success(json.message || 'Leads enviados com sucesso para o funil!');
      setFunnelModalOpen(false);
      if (funnelMode === 'radar') setSelectedRadarLeads({});
      if (funnelMode === 'leads') setSelectedLeads({});
      await loadLeads();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setConvertingToFunnel(false);
    }
  };

  // --- Maps Search ---
  const handleMapsSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mapsQuery.trim()) {
      toast.error('Informe um nicho ou tipo de empresa para buscar.');
      return;
    }

    setMapsLoading(true);
    setMapsResults([]);
    setMapsNotice(null);
    setMapsProviderUsed(null);
    setMapsOverpassQuery(null);
    setSelectedPlaces({});

    try {
      const res = await fetch('/api/prospecting/search/maps', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: mapsQuery,
          city: mapsCity,
          state: mapsState,
          provider: mapsProvider,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Falha ao buscar empresas no mapa.');

      setMapsResults(json.places || []);
      setMapsNotice(json.notice || null);
      setMapsProviderUsed(json.providerUsed || null);
      setMapsOverpassQuery(json.overpassQuery || null);
      if ((json.places || []).length === 0) {
        toast.info('Nenhuma empresa encontrada com os filtros informados.');
      } else {
        toast.success(`${json.places.length} empresas localizadas!`);
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setMapsLoading(false);
    }
  };

  const handleImportSelectedPlaces = async () => {
    const toImport = mapsResults.filter((p) => selectedPlaces[p.placeId]);
    if (toImport.length === 0) {
      toast.error('Selecione ao menos uma empresa para importar.');
      return;
    }

    setSavingPlaces(true);
    try {
      const res = await fetch('/api/prospecting/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          leads: toImport.map((p) => ({
            name: p.name,
            tradeName: p.name,
            cnpj: p.cnpj,
            city: mapsCity || undefined,
            state: mapsState || undefined,
            address: p.address || undefined,
            rating: p.rating,
            source: 'google_places',
            sourceMetadata: {
              provider: p.source || mapsProviderUsed || 'google_places',
              placeId: p.placeId,
              mapsUrl: p.mapsUrl,
            },
            website: p.website,
            phone: p.phone,
            email: p.email,
            tags: [PROVIDER_DISPLAY_NAMES[p.source || ''] || 'WooChat Maps', mapsQuery],
          })),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);

      toast.success(json.message);
      setSelectedPlaces({});
      await loadLeads();
      setTab('leads');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setSavingPlaces(false);
    }
  };

  const handleSaveMapsSearch = async () => {
    const selected = mapsResults.filter((p) => selectedPlaces[p.placeId]);
    const sourcePlaces = selected.length > 0 ? selected : mapsResults;
    if (sourcePlaces.length === 0) {
      toast.error('Realize uma busca antes de salvar a pesquisa.');
      return;
    }

    const locationLabel = [mapsCity.trim(), mapsState.trim()].filter(Boolean).join(' / ');
    const listName = [mapsQuery.trim() || 'Prospecção no Mapa', locationLabel].filter(Boolean).join(' — ');

    setSavingSearch(true);
    try {
      const res = await fetch('/api/prospecting/lists', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: listName,
          description: `Pesquisa salva via ${PROVIDER_DISPLAY_NAMES[mapsProviderUsed || mapsProvider] || mapsProviderUsed || 'Mapa'} (${sourcePlaces.length} empresas).`,
          searchType: 'maps',
          providerUsed: mapsProviderUsed || mapsProvider,
          filters: {
            query: mapsQuery.trim(),
            city: mapsCity.trim(),
            state: mapsState.trim(),
            provider: mapsProvider,
          },
          leads: sourcePlaces.map((p) => ({
            name: p.name,
            tradeName: p.name,
            cnpj: p.cnpj,
            city: mapsCity.trim() || undefined,
            state: mapsState.trim() || undefined,
            address: p.address || undefined,
            rating: p.rating,
            source: p.source === 'openstreetmap' ? 'openstreetmap' : 'google_places',
            googleMapsUrl:
              p.mapsUrl ||
              `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                [p.name, mapsCity, mapsState].filter(Boolean).join(', ')
              )}`,
            linkedinCompanyUrl: `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(
              `${p.name} proprietário sócio gerente comercial`
            )}`,
            sourceMetadata: {
              provider: p.source || mapsProviderUsed || 'openstreetmap',
              placeId: p.placeId,
              mapsUrl: p.mapsUrl,
              openingHours: p.openingHours,
              instagram: p.instagram,
            },
            website: p.website,
            phone: p.phone,
            email: p.email,
            tags: [mapsQuery.trim(), mapsCity.trim(), mapsState.trim()].filter(Boolean),
          })),
        }),
      });

      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Erro ao salvar pesquisa.');
      toast.success(json.message || 'Pesquisa salva no sistema!');
      await loadSavedLists();
      await loadLeads();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setSavingSearch(false);
    }
  };

  const handleSaveRadarSearch = async () => {
    const selected = radarResults.filter((l) => selectedRadarLeads[l.cnpj]);
    const sourceLeads = selected.length > 0 ? selected : radarResults;
    if (sourceLeads.length === 0) {
      toast.error('Realize uma busca no Radar antes de salvar.');
      return;
    }

    const effectiveCnae = radarCnae === 'custom' ? radarCustomCnae.replace(/\D/g, '') : radarCnae;
    const preset = CNAE_PRESETS.find((p) => p.code === effectiveCnae);
    const locationLabel = [radarCity.trim(), radarUf !== 'ALL' ? radarUf : 'Brasil'].filter(Boolean).join(' / ');
    const listName = `Radar ${preset?.label || effectiveCnae} — ${locationLabel}`;

    setSavingSearch(true);
    try {
      const res = await fetch('/api/prospecting/lists', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: listName,
          description: `Pesquisa salva do Radar Receita Federal (CNAE ${effectiveCnae}).`,
          searchType: 'radar',
          providerUsed: radarProviderUsed || 'minhareceita',
          filters: {
            cnae: effectiveCnae,
            isCustomCnae: radarCnae === 'custom',
            uf: radarUf,
            city: radarCity.trim(),
            days: radarDays,
            minCapital: radarMinCapital,
            onlyDecisionMaker: radarOnlyDecisionMaker,
            onlyCellPhone: radarOnlyCellPhone,
            excludeMei: radarExcludeMei,
          },
          leads: sourceLeads.map((l) => ({
            name: l.nomeFantasia || l.razaoSocial,
            tradeName: l.nomeFantasia,
            legalName: l.razaoSocial,
            cnpj: l.cnpj,
            city: l.municipio,
            state: l.uf,
            address: l.enderecoCompleto,
            phone: l.whatsapp || l.telefone,
            email: l.email,
            cnaePrincipal: l.cnaePrincipal,
            registrationStatus: l.situacao,
            decisionMakerName: l.decisor?.nome,
            decisionMakerTitle: l.decisor?.cargo,
            source: 'radar_receita_federal',
            tags: ['Radar CNPJ', l.cnaePrincipal, l.uf].filter(Boolean),
          })),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Erro ao salvar pesquisa do Radar.');
      toast.success(json.message || 'Pesquisa salva no sistema!');
      await loadSavedLists();
      await loadLeads();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setSavingSearch(false);
    }
  };

  const handleDeleteSavedList = async (id: string) => {
    try {
      const res = await fetch(`/api/prospecting/lists/${id}`, { method: 'DELETE' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Erro ao excluir pesquisa salva.');
      toast.success('Pesquisa salva removida.');
      if (selectedListFilter === id) setSelectedListFilter('all');
      await loadSavedLists();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : String(err));
    }
  };

  const handleOpenSavedList = (list: SavedSearchList) => {
    setSelectedListFilter(list.id);
    setTab('leads');
  };

  const handleRerunSavedList = (list: SavedSearchList) => {
    const f = (list.filters || {}) as Record<string, unknown>;
    if (list.search_type === 'radar') {
      if (typeof f.cnae === 'string') {
        const isPreset = CNAE_PRESETS.some((p) => p.code === f.cnae);
        if (isPreset && !f.isCustomCnae) {
          setRadarCnae(f.cnae);
        } else {
          setRadarCnae('custom');
          setRadarCustomCnae(f.cnae);
        }
      }
      if (typeof f.uf === 'string') setRadarUf(f.uf);
      if (typeof f.city === 'string') setRadarCity(f.city);
      if (typeof f.days === 'number') setRadarDays(f.days);
      if (typeof f.minCapital === 'number') setRadarMinCapital(f.minCapital);
      if (typeof f.onlyDecisionMaker === 'boolean') setRadarOnlyDecisionMaker(f.onlyDecisionMaker);
      if (typeof f.onlyCellPhone === 'boolean') setRadarOnlyCellPhone(f.onlyCellPhone);
      if (typeof f.excludeMei === 'boolean') setRadarExcludeMei(f.excludeMei);
      setTab('radar');
    } else {
      if (typeof f.query === 'string') setMapsQuery(f.query);
      if (typeof f.city === 'string') setMapsCity(f.city);
      if (typeof f.state === 'string') setMapsState(f.state);
      if (typeof f.provider === 'string') setMapsProvider(f.provider);
      setTab('maps');
    }
  };

  // --- Single CNPJ Lookup ---
  const handleCnpjSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = cnpjInput.replace(/\D/g, '');
    if (clean.length !== 14) {
      toast.error('Informe um CNPJ válido com 14 dígitos.');
      return;
    }

    setCnpjLoading(true);
    setCnpjResult(null);

    try {
      const qs = new URLSearchParams({ provider: cnpjProvider });
      if (cnpjForceRefresh) qs.set('refresh', 'true');
      const res = await fetch(`/api/prospecting/cnpj/${clean}?${qs.toString()}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Falha ao consultar CNPJ na Receita.');

      setCnpjResult(json.company);
      toast.success('Dados cadastrais e societários reais recuperados!');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setCnpjLoading(false);
    }
  };

  const handleAddCompanyToLeads = async (company: EnrichedCompany) => {
    const res = await fetch('/api/prospecting/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        leads: [
          {
            name: company.nomeFantasia || company.razaoSocial,
            tradeName: company.nomeFantasia,
            legalName: company.razaoSocial,
            cnpj: company.cnpj,
            city: company.municipio,
            state: company.uf,
            address: [company.logradouro, company.numero, company.bairro].filter(Boolean).join(', '),
            phone: company.telefone,
            email: company.email,
            cnaePrincipal: company.cnaePrincipal,
            registrationStatus: company.situacaoCadastral,
            decisionMakerName: company.qsa.find((s) => s.is_decisor)?.nome,
            decisionMakerTitle: company.qsa.find((s) => s.is_decisor)?.qualificacao,
            source: 'cnpj_lookup',
            tags: ['Consulta CNPJ', company.porte || ''].filter(Boolean),
          },
        ],
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      toast.error(json.error || 'Falha ao adicionar empresa.');
      return;
    }
    toast.success('Empresa adicionada à lista de leads!');
    await loadLeads();
    setTab('leads');
  };

  // --- Leads Bulk Actions ---
  const handleQualifyLeads = async () => {
    const ids = Object.entries(selectedLeads)
      .filter(([, v]) => v)
      .map(([k]) => k);

    setQualifyingLeads(true);
    try {
      const res = await fetch('/api/icp/evaluate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(ids.length > 0 ? { leadIds: ids } : { limit: 50 }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Erro na qualificação');

      toast.success(`${json.evaluated} leads qualificados com sucesso pelo ICP!`);
      await loadLeads();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setQualifyingLeads(false);
    }
  };

  const handleEnrichLeads = async () => {
    const ids = Object.entries(selectedLeads)
      .filter(([, v]) => v)
      .map(([k]) => k);
    if (ids.length === 0) return;

    setEnrichingLeads(true);
    try {
      const res = await fetch('/api/prospecting/leads/enrich', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ leadIds: ids }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Erro ao enriquecer leads.');

      if (json.enrichedCount > 0) {
        toast.success(json.message);
      } else {
        toast.info(json.message || 'Nenhum lead pôde ser enriquecido.');
      }
      await loadLeads();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setEnrichingLeads(false);
    }
  };

  const handleDeleteSelectedLeads = async () => {
    const ids = Object.entries(selectedLeads)
      .filter(([, v]) => v)
      .map(([k]) => k);
    if (ids.length === 0) return;

    setDeletingLeads(true);
    try {
      const res = await fetch('/api/prospecting/leads', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ leadIds: ids }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Erro ao excluir leads.');
      toast.success(`${ids.length} lead(s) excluído(s).`);
      setSelectedLeads({});
      await loadLeads();
      await loadSavedLists();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setDeletingLeads(false);
    }
  };

  const handleEnrollInCadence = async () => {
    const ids = Object.entries(selectedLeads)
      .filter(([, v]) => v)
      .map(([k]) => k);

    if (ids.length === 0) {
      toast.error('Selecione ao menos um lead para matricular na cadência.');
      return;
    }
    if (!selectedCadenceId) {
      toast.error('Crie uma cadência primeiro no menu Cadências.');
      return;
    }

    setEnrollingInCadence(true);
    try {
      const res = await fetch(`/api/cadences/${selectedCadenceId}/enroll`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ leadIds: ids }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Erro ao matricular na cadência');

      toast.success(json.message);
      setSelectedLeads({});
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setEnrollingInCadence(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const formData = new FormData();
    formData.append('file', file);

    setImportingFile(true);
    try {
      const res = await fetch('/api/prospecting/import', {
        method: 'POST',
        body: formData,
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);

      toast.success(json.message);
      await loadLeads();
      setTab('leads');
      if (fileInputRef.current) fileInputRef.current.value = '';
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setImportingFile(false);
    }
  };

  const funnelTargetCount =
    funnelMode === 'radar'
      ? Object.values(selectedRadarLeads).filter(Boolean).length
      : funnelMode === 'cnpj'
        ? cnpjResult
          ? 1
          : 0
        : Object.values(selectedLeads).filter(Boolean).length;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Compass className="h-6 w-6 text-primary" />
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              Prospecção B2B & Inteligência Comercial
            </h1>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Encontre empresas reais na Receita Federal e mapas, enriqueça dados cadastrais e societários (QSA), importe planilhas XLSX e converta em negócios no CRM.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link href="/prospecting/icp">
            <Button variant="outline" className="text-xs h-9">
              <Sparkles className="h-4 w-4 mr-1.5 text-primary" />
              Configurar ICP & IA
            </Button>
          </Link>

          <Button variant="outline" onClick={() => setTab('import')} className="text-xs h-9">
            <Upload className="h-4 w-4 mr-1.5" />
            Importar XLSX / CSV
          </Button>

          <Button onClick={() => setTab('radar')} className="text-xs h-9 bg-primary text-primary-foreground">
            <Plus className="h-4 w-4 mr-1.5" />
            Nova Pesquisa
          </Button>
        </div>
      </div>

      {/* Tabs Bar */}
      <Tabs value={tab} onValueChange={(v: string) => setTab(v as typeof tab)}>
        <TabsList className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 max-w-5xl bg-muted/70 p-1 rounded-xl h-auto gap-1">
          <TabsTrigger value="radar" className="text-xs gap-1.5 font-medium">
            <Radio className="h-4 w-4 text-emerald-500 animate-pulse" /> Radar CNPJ
          </TabsTrigger>
          <TabsTrigger value="maps" className="text-xs gap-1.5">
            <MapPin className="h-4 w-4" /> Mapa & OSM
          </TabsTrigger>
          <TabsTrigger value="cnpj" className="text-xs gap-1.5">
            <Building2 className="h-4 w-4" /> Consulta CNPJ
          </TabsTrigger>
          <TabsTrigger value="saved" className="text-xs gap-1.5">
            <BookmarkCheck className="h-4 w-4 text-primary" /> Pesquisas Salvas ({savedLists.length})
          </TabsTrigger>
          <TabsTrigger value="leads" className="text-xs gap-1.5">
            <Users className="h-4 w-4" /> Leads ({leadsTotal || leads.length})
          </TabsTrigger>
          <TabsTrigger value="import" className="text-xs gap-1.5">
            <FileSpreadsheet className="h-4 w-4" /> Importar Planilha
          </TabsTrigger>
        </TabsList>

        <TabsContent value="radar" className="mt-6">
          <RadarTab
            radarCnae={radarCnae}
            setRadarCnae={setRadarCnae}
            radarCustomCnae={radarCustomCnae}
            setRadarCustomCnae={setRadarCustomCnae}
            radarUf={radarUf}
            setRadarUf={setRadarUf}
            radarCity={radarCity}
            setRadarCity={setRadarCity}
            radarDays={radarDays}
            setRadarDays={setRadarDays}
            radarMinCapital={radarMinCapital}
            setRadarMinCapital={setRadarMinCapital}
            radarOnlyDecisionMaker={radarOnlyDecisionMaker}
            setRadarOnlyDecisionMaker={setRadarOnlyDecisionMaker}
            radarOnlyCellPhone={radarOnlyCellPhone}
            setRadarOnlyCellPhone={setRadarOnlyCellPhone}
            radarExcludeMei={radarExcludeMei}
            setRadarExcludeMei={setRadarExcludeMei}
            radarLoading={radarLoading}
            radarLoadingMore={radarLoadingMore}
            radarResults={radarResults}
            radarNotice={radarNotice}
            radarWarning={radarWarning}
            radarProviderUsed={radarProviderUsed}
            radarScannedCount={radarScannedCount}
            radarHasMore={radarHasMore}
            selectedRadarLeads={selectedRadarLeads}
            setSelectedRadarLeads={setSelectedRadarLeads}
            savingSearch={savingSearch}
            savingToLeads={savingRadarToLeads}
            onSearch={handleRadarSearch}
            onLoadMore={() => radarNextCursor && executeRadarSearch(radarNextCursor)}
            onSaveSearch={handleSaveRadarSearch}
            onSaveToLeads={handleSaveRadarToLeads}
            onOpenFunnelModal={() => {
              setFunnelMode('radar');
              setFunnelModalOpen(true);
            }}
          />
        </TabsContent>

        <TabsContent value="maps" className="mt-6">
          <MapsTab
            showOnboardingModal={showOnboardingModal}
            setShowOnboardingModal={setShowOnboardingModal}
            mapsQuery={mapsQuery}
            setMapsQuery={setMapsQuery}
            mapsCity={mapsCity}
            setMapsCity={setMapsCity}
            mapsState={mapsState}
            setMapsState={setMapsState}
            mapsProvider={mapsProvider}
            setMapsProvider={setMapsProvider}
            mapsLoading={mapsLoading}
            mapsResults={mapsResults}
            mapsNotice={mapsNotice}
            mapsProviderUsed={mapsProviderUsed}
            mapsOverpassQuery={mapsOverpassQuery}
            selectedPlaces={selectedPlaces}
            setSelectedPlaces={setSelectedPlaces}
            savingPlaces={savingPlaces}
            savingSearch={savingSearch}
            onSearch={handleMapsSearch}
            onSaveSearch={handleSaveMapsSearch}
            onImportSelected={handleImportSelectedPlaces}
          />
        </TabsContent>

        <TabsContent value="cnpj" className="mt-6">
          <CnpjLookupTab
            cnpjInput={cnpjInput}
            setCnpjInput={setCnpjInput}
            cnpjProvider={cnpjProvider}
            setCnpjProvider={setCnpjProvider}
            cnpjLoading={cnpjLoading}
            cnpjResult={cnpjResult}
            forceRefresh={cnpjForceRefresh}
            setForceRefresh={setCnpjForceRefresh}
            onSearch={handleCnpjSearch}
            onAddToLeads={handleAddCompanyToLeads}
            onSendToFunnel={() => {
              setFunnelMode('cnpj');
              setFunnelModalOpen(true);
            }}
          />
        </TabsContent>

        <TabsContent value="saved" className="mt-6">
          <SavedSearchesTab
            savedLists={savedLists}
            loading={savedListsLoading}
            onRefresh={loadSavedLists}
            onRerun={handleRerunSavedList}
            onOpen={handleOpenSavedList}
            onDelete={handleDeleteSavedList}
          />
        </TabsContent>

        <TabsContent value="leads" className="mt-6">
          <LeadsTab
            leads={leads}
            leadsLoading={leadsLoading}
            leadsSearch={leadsSearch}
            setLeadsSearch={setLeadsSearch}
            leadsStatus={leadsStatus}
            setLeadsStatus={setLeadsStatus}
            selectedListFilter={selectedListFilter}
            setSelectedListFilter={setSelectedListFilter}
            savedLists={savedLists}
            selectedLeads={selectedLeads}
            setSelectedLeads={setSelectedLeads}
            qualifyingLeads={qualifyingLeads}
            enrichingLeads={enrichingLeads}
            deletingLeads={deletingLeads}
            cadencesList={cadencesList}
            selectedCadenceId={selectedCadenceId}
            setSelectedCadenceId={setSelectedCadenceId}
            enrollingInCadence={enrollingInCadence}
            onQualifyLeads={handleQualifyLeads}
            onEnrichLeads={handleEnrichLeads}
            onEnrollInCadence={handleEnrollInCadence}
            onOpenFunnelModal={() => {
              setFunnelMode('leads');
              setFunnelModalOpen(true);
            }}
            onDeleteSelected={handleDeleteSelectedLeads}
          />
        </TabsContent>

        <TabsContent value="import" className="mt-6">
          <ImportTab
            fileInputRef={fileInputRef}
            importingFile={importingFile}
            onFileUpload={handleFileUpload}
          />
        </TabsContent>
      </Tabs>

      <FunnelModal
        open={funnelModalOpen}
        onOpenChange={setFunnelModalOpen}
        totalCount={funnelTargetCount}
        pipelines={pipelinesList}
        destPipelineId={destPipelineId}
        destStageId={destStageId}
        onPipelineChange={handlePipelineChange}
        onStageChange={setDestStageId}
        onConfirm={handleConfirmFunnel}
        loading={convertingToFunnel}
      />
    </div>
  );
}

export default function ProspectingPage() {
  return (
    <ModuleGate moduleCode="prospecting">
      <ProspectingPageContent />
    </ModuleGate>
  );
}
