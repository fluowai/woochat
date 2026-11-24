'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import {
  Compass,
  MapPin,
  Building2,
  FileSpreadsheet,
  Users,
  Search,
  CheckCircle2,
  AlertTriangle,
  Send,
  Trash2,
  ExternalLink,
  Phone,
  Mail,
  Globe,
  Upload,
  RefreshCw,
  Plus,
  Loader2,
  Sparkles,
  ArrowRight,
  ShieldCheck,
  Sliders,
  Zap,
  FastForward,
  HelpCircle,
  DollarSign,
  UserCheck,
  Radio,
  Building,
  Copy,
  Check,
  BookmarkCheck,
  Clock,
  FolderOpen,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { createClient } from '@/lib/supabase/client';
import type { EnrichedCompany } from '@/lib/prospecting/cnpj-service';
import type { PlaceSearchResult } from '@/lib/prospecting/google-maps';
import {
  CNAE_PRESETS,
  formatCurrencyBRL,
  type RadarLeadResult,
} from '@/lib/prospecting/radar-service';

interface ProspectingLead {
  id: string;
  list_id?: string | null;
  name: string;
  trade_name?: string;
  phone?: string;
  email?: string;
  cnpj?: string;
  city?: string;
  state?: string;
  address?: string;
  website?: string;
  source: string;
  status: string;
  score?: number;
  score_tier?: string;
  created_at: string;
  google_diagnostic_status?: 'nao_verificado' | 'confirmado' | 'perfil_nao_confirmado';
  google_maps_url?: string;
  linkedin_company_url?: string;
  decision_maker_name?: string;
  decision_maker_title?: string;
}

interface SavedSearchList {
  id: string;
  name: string;
  description?: string | null;
  filters?: Record<string, unknown>;
  leads_count: number;
  search_type?: string;
  provider_used?: string | null;
  last_run_at?: string | null;
  created_at: string;
}

function buildMapsSearchUrl(lead: ProspectingLead) {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([lead.name, lead.city, lead.state].filter(Boolean).join(', '))}`;
}

function buildLinkedInSearchUrl(lead: ProspectingLead) {
  return `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(`${lead.name} proprietário sócio gerente comercial operações`)}`;
}

function buildCnpjTodaySearchUrl(term?: string) {
  if (!term) return 'https://cnpj.today/pesquisar';
  return `https://cnpj.today/pesquisar?q=${encodeURIComponent(term)}`;
}

function buildOverpassTurboUrl(query?: string | null) {
  if (!query) return 'https://overpass-turbo.eu/';
  return `https://overpass-turbo.eu/?Q=${encodeURIComponent(query)}`;
}

const PROVIDER_DISPLAY_NAMES: Record<string, string> = {
  auto: 'Automático',
  openstreetmap: 'WooChat Instantâneo',
  gosom: 'WooChat Turbo',
  scraper_kit: 'WooChat Deep Search',
  serper: 'WooChat Cloud',
  google_places: 'WooChat Cloud Places',
};

export default function ProspectingPage() {
  const [tab, setTab] = useState<'radar' | 'maps' | 'cnpj' | 'saved' | 'leads' | 'import'>('radar');

  // --- TAB 0: Radar CNPJ (Receita Federal - Zero HD) ---
  const [radarCnae, setRadarCnae] = useState('5611201');
  const [radarCustomCnae, setRadarCustomCnae] = useState('');
  const [radarUf, setRadarUf] = useState('SP');
  const [radarCity, setRadarCity] = useState('');
  const [radarDays, setRadarDays] = useState(90);
  const [radarMinCapital, setRadarMinCapital] = useState(50000);
  const [radarCustomCapital, setRadarCustomCapital] = useState('');
  const [radarOnlyDecisionMaker, setRadarOnlyDecisionMaker] = useState(true);
  const [radarOnlyCellPhone, setRadarOnlyCellPhone] = useState(true);
  const [radarExcludeMei, setRadarExcludeMei] = useState(true);
  const [radarLoading, setRadarLoading] = useState(false);
  const [radarResults, setRadarResults] = useState<RadarLeadResult[]>([]);
  const [radarNotice, setRadarNotice] = useState<string | null>(null);
  const [radarProviderUsed, setRadarProviderUsed] = useState<string | null>(null);
  const [selectedRadarLeads, setSelectedRadarLeads] = useState<Record<string, boolean>>({});
  const [convertingRadarLeads, setConvertingRadarLeads] = useState(false);
  const [funnelModalOpen, setFunnelModalOpen] = useState(false);
  const [pipelinesList, setPipelinesList] = useState<
    Array<{ id: string; name: string; pipeline_stages: Array<{ id: string; name: string; position: number }> }>
  >([]);
  const [destPipelineId, setDestPipelineId] = useState('');
  const [destStageId, setDestStageId] = useState('');

  // --- TAB 1: Maps Search & Onboarding ---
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
  const [cnpjLoading, setCnpjLoading] = useState(false);
  const [cnpjResult, setCnpjResult] = useState<EnrichedCompany | null>(null);

  // --- TAB SAVED: Pesquisas Salvas ---
  const [savedLists, setSavedLists] = useState<SavedSearchList[]>([]);
  const [savedListsLoading, setSavedListsLoading] = useState(false);
  const [savingSearch, setSavingSearch] = useState(false);

  // --- TAB 3: Leads Management ---
  const [leads, setLeads] = useState<ProspectingLead[]>([]);
  const [leadsLoading, setLeadsLoading] = useState(false);
  const [leadsSearch, setLeadsSearch] = useState('');
  const [leadsStatus, setLeadsStatus] = useState('all');
  const [selectedListFilter, setSelectedListFilter] = useState('all');
  const [selectedLeads, setSelectedLeads] = useState<Record<string, boolean>>({});
  const [convertingLeads, setConvertingLeads] = useState(false);
  const [qualifyingLeads, setQualifyingLeads] = useState(false);
  const [cadencesList, setCadencesList] = useState<{ id: string; name: string }[]>([]);
  const [selectedCadenceId, setSelectedCadenceId] = useState('');
  const [enrollingInCadence, setEnrollingInCadence] = useState(false);

  // --- TAB 4: XLSX / CSV Import ---
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [importingFile, setImportingFile] = useState(false);

  // Load Saved Searches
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

  // Load Leads list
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
      }
    } catch {
      toast.error('Erro ao carregar lista de leads.');
    } finally {
      setLeadsLoading(false);
    }
  }, [leadsStatus, leadsSearch, selectedListFilter]);

  useEffect(() => {
    loadSavedLists();
  }, [loadSavedLists]);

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
        .catch(() => { });
    }
  }, [tab, loadLeads, loadSavedLists, selectedCadenceId]);

  // Load Pipelines list for Funnel Conversion
  useEffect(() => {
    const supabase = createClient();
    async function fetchPipelines() {
      try {
        const { data } = await supabase
          .from('pipelines')
          .select('id, name, pipeline_stages(id, name, position)')
          .order('created_at', { ascending: true });

        if (data && data.length > 0) {
          const list = data as unknown as Array<{
            id: string;
            name: string;
            pipeline_stages: Array<{ id: string; name: string; position: number }>;
          }>;
          setPipelinesList(list);
          setDestPipelineId(list[0].id);
          const stages = (list[0].pipeline_stages || []).sort((a, b) => a.position - b.position);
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

  // Handle Radar Search
  const handleRadarSearch = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setRadarLoading(true);
    setRadarNotice(null);
    setSelectedRadarLeads({});

    const effectiveCnae = radarCustomCnae.trim()
      ? radarCustomCnae.replace(/\D/g, '')
      : radarCnae;

    const effectiveCapital = radarCustomCapital.trim()
      ? Number(radarCustomCapital.replace(/\D/g, ''))
      : radarMinCapital;

    try {
      const res = await fetch('/api/prospecting/radar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cnae: effectiveCnae,
          uf: radarUf,
          city: radarCity.trim() || undefined,
          days: radarDays,
          minCapital: effectiveCapital,
          onlyDecisionMaker: radarOnlyDecisionMaker,
          onlyCellPhone: radarOnlyCellPhone,
          excludeMei: radarExcludeMei,
          limit: 30,
        }),
      });

      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Falha ao consultar Radar.');

      setRadarResults(json.leads || []);
      setRadarNotice(json.notice || null);
      setRadarProviderUsed(json.providerUsed || null);

      if ((json.leads || []).length === 0) {
        toast.info('Nenhuma empresa localizada com estes filtros.');
      } else {
        toast.success(`${json.leads.length} empresas encontradas no Radar!`);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      toast.error(msg);
    } finally {
      setRadarLoading(false);
    }
  };

  // Convert selected radar leads to CRM Pipeline
  const handleSendRadarToFunnel = async () => {
    const toConvert = radarResults.filter((l) => selectedRadarLeads[l.cnpj]);
    if (toConvert.length === 0) {
      toast.error('Selecione ao menos uma empresa para enviar ao funil.');
      return;
    }

    setConvertingRadarLeads(true);
    try {
      const res = await fetch('/api/prospecting/convert-to-crm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rawLeads: toConvert,
          pipelineId: destPipelineId || undefined,
          stageId: destStageId || undefined,
        }),
      });

      const json = await res.json();
      if (!res.ok) throw new Error(json.error);

      toast.success(json.message || `${toConvert.length} leads enviados com sucesso para o funil!`);
      setFunnelModalOpen(false);
      setSelectedRadarLeads({});
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      toast.error(msg);
    } finally {
      setConvertingRadarLeads(false);
    }
  };

  // Handle Google Maps Search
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
      if (!res.ok) {
        throw new Error(json.error || 'Falha ao buscar empresas no mapa.');
      }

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
      const msg = err instanceof Error ? err.message : String(err);
      toast.error(msg);
    } finally {
      setMapsLoading(false);
    }
  };

  // Import selected Maps places into Leads table
  const handleImportSelectedPlaces = async () => {
    const toImport = mapsResults.filter((p) => selectedPlaces[p.placeId]);
    if (toImport.length === 0) {
      toast.error('Selecione ao menos uma empresa para importar.');
      return;
    }

    setSavingPlaces(true);
    try {
      const payload = {
        leads: toImport.map((p) => ({
          name: p.name,
          tradeName: p.name,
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
          tags: [
            p.source === 'openstreetmap'
              ? 'WooChat Instant'
              : p.source === 'scraper_kit'
                ? 'WooChat Deep'
                : p.source === 'gosom'
                  ? 'WooChat Turbo'
                  : p.source === 'serper'
                    ? 'WooChat Cloud'
                    : 'WooChat Maps',
            mapsQuery,
          ],
        })),
      };

      const res = await fetch('/api/prospecting/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const json = await res.json();
      if (!res.ok) throw new Error(json.error);

      toast.success(json.message);
      setSelectedPlaces({});
      setTab('leads');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      toast.error(msg);
    } finally {
      setSavingPlaces(false);
    }
  };

  // Save current Maps search as a persistent list in the system
  const handleSaveMapsSearch = async () => {
    const selected = mapsResults.filter((p) => selectedPlaces[p.placeId]);
    const sourcePlaces = selected.length > 0 ? selected : mapsResults;
    if (sourcePlaces.length === 0) {
      toast.error('Realize uma busca antes de salvar a pesquisa.');
      return;
    }

    const locationLabel = [mapsCity.trim(), mapsState.trim()].filter(Boolean).join(' / ');
    const listName = [mapsQuery.trim() || 'Prospecção no Mapa', locationLabel]
      .filter(Boolean)
      .join(' — ');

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
            city: mapsCity.trim() || undefined,
            state: mapsState.trim() || undefined,
            address: p.address || undefined,
            rating: p.rating,
            source: p.source === 'openstreetmap' ? 'openstreetmap' : 'google_places',
            googleMapsUrl:
              p.mapsUrl ||
              `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([p.name, mapsCity, mapsState].filter(Boolean).join(', '))}`,
            linkedinCompanyUrl: `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(`${p.name} proprietário sócio gerente comercial`)}`,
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
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      toast.error(msg);
    } finally {
      setSavingSearch(false);
    }
  };

  // Save current Radar search as a persistent list in the system
  const handleSaveRadarSearch = async () => {
    const selected = radarResults.filter((l) => selectedRadarLeads[l.cnpj]);
    const sourceLeads = selected.length > 0 ? selected : radarResults;
    if (sourceLeads.length === 0) {
      toast.error('Realize uma busca no Radar antes de salvar.');
      return;
    }

    const effectiveCnae = radarCustomCnae.trim() ? radarCustomCnae.replace(/\D/g, '') : radarCnae;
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
          providerUsed: radarProviderUsed || 'radar_receita_federal',
          filters: {
            cnae: effectiveCnae,
            uf: radarUf,
            city: radarCity.trim(),
            days: radarDays,
            minCapital: radarMinCapital,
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
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      toast.error(msg);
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
      const msg = err instanceof Error ? err.message : String(err);
      toast.error(msg);
    }
  };

  const handleOpenSavedList = (list: SavedSearchList) => {
    setSelectedListFilter(list.id);
    setTab('leads');
  };

  const handleRerunSavedList = (list: SavedSearchList) => {
    const f = (list.filters || {}) as Record<string, unknown>;
    if (list.search_type === 'radar') {
      if (typeof f.cnae === 'string') setRadarCnae(f.cnae);
      if (typeof f.uf === 'string') setRadarUf(f.uf);
      if (typeof f.city === 'string') setRadarCity(f.city);
      if (typeof f.days === 'number') setRadarDays(f.days);
      setTab('radar');
    } else {
      if (typeof f.query === 'string') setMapsQuery(f.query);
      if (typeof f.city === 'string') setMapsCity(f.city);
      if (typeof f.state === 'string') setMapsState(f.state);
      if (typeof f.provider === 'string') setMapsProvider(f.provider);
      setTab('maps');
    }
  };

  // Handle CNPJ Lookup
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
      const res = await fetch(
        `/api/prospecting/cnpj/${clean}?provider=${encodeURIComponent(cnpjProvider)}`
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Falha ao consultar CNPJ na Receita.');

      setCnpjResult(json.company);
      toast.success('Dados cadastrais e societários recuperados!');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      toast.error(msg);
    } finally {
      setCnpjLoading(false);
    }
  };

  // Convert selected leads to CRM
  const handleConvertToCrm = async () => {
    const ids = Object.keys(selectedLeads).filter((id) => selectedLeads[id]);
    if (ids.length === 0) {
      toast.error('Selecione ao menos um lead para enviar ao CRM.');
      return;
    }

    setConvertingLeads(true);
    try {
      const res = await fetch('/api/prospecting/convert-to-crm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ leadIds: ids }),
      });

      const json = await res.json();
      if (!res.ok) throw new Error(json.error);

      toast.success(json.message);
      setSelectedLeads({});
      await loadLeads();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      toast.error(msg);
    } finally {
      setConvertingLeads(false);
    }
  };

  // Handle AI ICP Qualification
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
      const msg = err instanceof Error ? err.message : String(err);
      toast.error(msg);
    } finally {
      setQualifyingLeads(false);
    }
  };

  // Handle Cadence Enrollment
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
      const msg = err instanceof Error ? err.message : String(err);
      toast.error(msg);
    } finally {
      setEnrollingInCadence(false);
    }
  };

  // Handle XLSX / CSV File Upload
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
      setTab('leads');
      if (fileInputRef.current) fileInputRef.current.value = '';
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      toast.error(msg);
    } finally {
      setImportingFile(false);
    }
  };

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
            Encontre empresas e negócios locais, enriqueça dados cadastrais e societários na Receita Federal, importe planilhas XLSX e converta em negócios no CRM.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link href="/prospecting/icp">
            <Button variant="outline" className="text-xs h-9">
              <Sparkles className="h-4 w-4 mr-1.5 text-primary" />
              Configurar ICP & IA
            </Button>
          </Link>

          <Button
            variant="outline"
            onClick={() => setTab('import')}
            className="text-xs h-9"
          >
            <Upload className="h-4 w-4 mr-1.5" />
            Importar XLSX / CSV
          </Button>

          <Button
            onClick={() => setTab('maps')}
            className="text-xs h-9 bg-primary text-primary-foreground"
          >
            <Plus className="h-4 w-4 mr-1.5" />
            Nova Pesquisa
          </Button>
        </div>
      </div>

      {/* Tabs Bar */}
      <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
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
            <Users className="h-4 w-4" /> Leads ({leads.length})
          </TabsTrigger>
          <TabsTrigger value="import" className="text-xs gap-1.5">
            <FileSpreadsheet className="h-4 w-4" /> Importar Planilha
          </TabsTrigger>
        </TabsList>

        {/* ============================================================ */}
        {/* TAB 0: RADAR CNPJ (RECEITA FEDERAL - ZERO HD NA VPS)         */}
        {/* ============================================================ */}
        <TabsContent value="radar" className="space-y-6 mt-6">
          {/* Header Banner */}
          <div className="relative overflow-hidden rounded-2xl border border-emerald-500/20 bg-gradient-to-r from-emerald-500/10 via-emerald-500/5 to-transparent p-5 shadow-xs">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1.5 max-w-3xl">
                <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-xs font-semibold">
                  <Radio className="h-3.5 w-3.5 animate-pulse" /> Radar Receita Federal • Zero Armazenamento no Servidor
                </div>
                <h3 className="text-base font-semibold text-foreground">
                  Prospecção Ativa por Ramo, Capital Social Declarado e Sócio Decisor
                </h3>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Consulte novas empresas abertas no Brasil <strong className="text-foreground">sem ocupar espaço no HD da sua VPS</strong>.
                  Os dados são filtrados sob demanda na nuvem e <strong className="text-foreground">só entram no seu banco de dados quando você enviar para o funil comercial</strong>.
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span className="text-[11px] px-3 py-1.5 rounded-xl border border-border bg-background/80 text-muted-foreground font-medium">
                  {radarResults.length > 0 ? `${radarResults.length} na tela (em memória)` : 'Aguardando busca'}
                </span>
              </div>
            </div>
          </div>

          {/* Search Filters Card */}
          <div className="p-6 rounded-2xl border border-border/70 bg-card shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-border/40 pb-3">
              <div>
                <h2 className="text-base font-semibold text-foreground">
                  Filtros da Receita Federal
                </h2>
                <p className="text-xs text-muted-foreground">
                  Configure os critérios de qualificação antes de rodar a varredura.
                </p>
              </div>
            </div>

            <form onSubmit={handleRadarSearch} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {/* Ramo / CNAE */}
                <div className="space-y-1">
                  <Label htmlFor="radarCnae" className="text-xs font-medium">
                    Ramo de Atividade (CNAE Oficial)
                  </Label>
                  <select
                    id="radarCnae"
                    value={radarCnae}
                    onChange={(e) => setRadarCnae(e.target.value)}
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  >
                    {CNAE_PRESETS.map((preset) => (
                      <option key={preset.code} value={preset.code}>
                        [{preset.category}] {preset.label} ({preset.code})
                      </option>
                    ))}
                    <option value="custom">-- Digitar outro CNAE (7 dígitos) --</option>
                  </select>
                </div>

                {/* CNAE Custom Input if selected */}
                {radarCnae === 'custom' ? (
                  <div className="space-y-1">
                    <Label htmlFor="radarCustomCnae" className="text-xs font-medium">
                      Código CNAE Manual
                    </Label>
                    <Input
                      id="radarCustomCnae"
                      placeholder="Ex: 5611201"
                      value={radarCustomCnae}
                      onChange={(e) => setRadarCustomCnae(e.target.value)}
                      className="text-sm h-9"
                    />
                  </div>
                ) : (
                  /* UF (Estado) */
                  <div className="space-y-1">
                    <Label htmlFor="radarUf" className="text-xs font-medium">
                      Estado (UF)
                    </Label>
                    <select
                      id="radarUf"
                      value={radarUf}
                      onChange={(e) => setRadarUf(e.target.value)}
                      className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                    >
                      <option value="SP">São Paulo (SP)</option>
                      <option value="RJ">Rio de Janeiro (RJ)</option>
                      <option value="MG">Minas Gerais (MG)</option>
                      <option value="RS">Rio Grande do Sul (RS)</option>
                      <option value="PR">Paraná (PR)</option>
                      <option value="SC">Santa Catarina (SC)</option>
                      <option value="BA">Bahia (BA)</option>
                      <option value="PE">Pernambuco (PE)</option>
                      <option value="CE">Ceará (CE)</option>
                      <option value="GO">Goiás (GO)</option>
                      <option value="DF">Distrito Federal (DF)</option>
                      <option value="ES">Espírito Santo (ES)</option>
                      <option value="MT">Mato Grosso (MT)</option>
                      <option value="MS">Mato Grosso do Sul (MS)</option>
                      <option value="ALL">Brasil Inteiro (Todas as UFs)</option>
                    </select>
                  </div>
                )}

                {/* Cidade / Município */}
                <div className="space-y-1">
                  <Label htmlFor="radarCity" className="text-xs font-medium">
                    Cidade / Município (Opcional)
                  </Label>
                  <Input
                    id="radarCity"
                    placeholder="Ex: São Paulo, Campinas, Curitiba"
                    value={radarCity}
                    onChange={(e) => setRadarCity(e.target.value)}
                    className="text-sm h-9"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1">
                {/* Recência de Abertura */}
                <div className="space-y-1">
                  <Label htmlFor="radarDays" className="text-xs font-medium">
                    Período de Abertura (Recência)
                  </Label>
                  <select
                    id="radarDays"
                    value={radarDays}
                    onChange={(e) => setRadarDays(Number(e.target.value))}
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  >
                    <option value={0}>Qualquer período (Todas as ativas)</option>
                    <option value={30}>Últimos 30 dias (Empresas Novas)</option>
                    <option value={60}>Últimos 60 dias</option>
                    <option value={90}>Últimos 90 dias (Recomendado)</option>
                    <option value={180}>Últimos 180 dias</option>
                    <option value={365}>Último 1 ano</option>
                  </select>
                </div>

                {/* Capital Social Declarado (Capital de Giro) */}
                <div className="space-y-1">
                  <Label htmlFor="radarMinCapital" className="text-xs font-medium flex items-center justify-between">
                    <span>Capital Social Declarado</span>
                    <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold">Porte Mínimo</span>
                  </Label>
                  <select
                    id="radarMinCapital"
                    value={radarMinCapital}
                    onChange={(e) => setRadarMinCapital(Number(e.target.value))}
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  >
                    <option value={0}>Qualquer Capital Declarado</option>
                    <option value={20000}>A partir de R$ 20.000</option>
                    <option value={50000}>A partir de R$ 50.000 (Médio porte)</option>
                    <option value={100000}>A partir de R$ 100.000 (Consolidado)</option>
                    <option value={300000}>A partir de R$ 300.000 (Alto padrão)</option>
                    <option value={500000}>A partir de R$ 500.000 (Grandes contas)</option>
                  </select>
                </div>

                {/* Botão de Busca */}
                <div className="space-y-1 flex flex-col justify-end">
                  <Button
                    type="submit"
                    disabled={radarLoading}
                    className="w-full bg-emerald-600 hover:bg-emerald-700 text-white h-9 text-xs font-medium shadow-xs"
                  >
                    {radarLoading ? (
                      <>
                        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                        Consultando Receita Federal...
                      </>
                    ) : (
                      <>
                        <Radio className="h-4 w-4 mr-2" />
                        Localizar Empresas no Radar
                      </>
                    )}
                  </Button>
                </div>
              </div>

              {/* Toggles de Qualificação B2B */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 rounded-xl bg-muted/40 border border-border/50 text-xs">
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={radarOnlyDecisionMaker}
                    onChange={(e) => setRadarOnlyDecisionMaker(e.target.checked)}
                    className="rounded border-input text-emerald-600 focus:ring-emerald-500 h-4 w-4"
                  />
                  <div>
                    <span className="font-semibold text-foreground flex items-center gap-1">
                      <UserCheck className="h-3.5 w-3.5 text-blue-500" /> Sócio Decisor Obrigatório
                    </span>
                    <p className="text-[11px] text-muted-foreground">Administrador, Diretor ou Sócio-Administrador no QSA</p>
                  </div>
                </label>

                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={radarOnlyCellPhone}
                    onChange={(e) => setRadarOnlyCellPhone(e.target.checked)}
                    className="rounded border-input text-emerald-600 focus:ring-emerald-500 h-4 w-4"
                  />
                  <div>
                    <span className="font-semibold text-foreground flex items-center gap-1">
                      <Phone className="h-3.5 w-3.5 text-emerald-500" /> Celular WhatsApp Válido
                    </span>
                    <p className="text-[11px] text-muted-foreground">Reconstitui o 9º dígito omitido pela Receita</p>
                  </div>
                </label>

                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={radarExcludeMei}
                    onChange={(e) => setRadarExcludeMei(e.target.checked)}
                    className="rounded border-input text-emerald-600 focus:ring-emerald-500 h-4 w-4"
                  />
                  <div>
                    <span className="font-semibold text-foreground flex items-center gap-1">
                      <ShieldCheck className="h-3.5 w-3.5 text-purple-500" /> Excluir MEI
                    </span>
                    <p className="text-[11px] text-muted-foreground">Foca em ME, EPP e Médias Empresas</p>
                  </div>
                </label>
              </div>
            </form>

            {radarNotice && (
              <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-800 dark:text-emerald-300 flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600" />
                <span>{radarNotice}</span>
              </div>
            )}
          </div>

          {/* Results List (Stateless / In Memory) */}
          {radarResults.length > 0 && (
            <div className="p-6 rounded-2xl border border-border/70 bg-card space-y-4 shadow-xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border/50 pb-4">
                <div>
                  <h3 className="font-semibold text-sm text-foreground flex items-center gap-2">
                    Empresas Localizadas no Radar ({radarResults.length})
                    {radarProviderUsed && (
                      <span className="text-[10px] px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-semibold">
                        WooChat Leads
                      </span>
                    )}
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    Selecione as empresas para enviar direto ao seu funil de vendas. Nenhuma empresa fica salva na VPS até a sua confirmação.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      const allSelected = radarResults.every((l) => selectedRadarLeads[l.cnpj]);
                      if (allSelected) {
                        setSelectedRadarLeads({});
                      } else {
                        const all: Record<string, boolean> = {};
                        radarResults.forEach((l) => (all[l.cnpj] = true));
                        setSelectedRadarLeads(all);
                      }
                    }}
                    className="text-xs h-9"
                  >
                    {radarResults.every((l) => selectedRadarLeads[l.cnpj])
                      ? 'Desmarcar Todas'
                      : 'Selecionar Todas'}
                  </Button>

                  <Button
                    size="sm"
                    variant="outline"
                    disabled={savingSearch}
                    onClick={handleSaveRadarSearch}
                    className="text-xs h-9"
                  >
                    {savingSearch ? <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" /> : <BookmarkCheck className="h-3.5 w-3.5 mr-1.5 text-primary" />}
                    Salvar Pesquisa
                  </Button>

                  <a
                    href={buildCnpjTodaySearchUrl([radarCity, radarUf !== 'ALL' ? radarUf : '', radarCnae].filter(Boolean).join(' '))}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <Button size="sm" variant="outline" type="button" className="text-xs h-9">
                      <ExternalLink className="h-3.5 w-3.5 mr-1.5" />
                      CNPJ.Today
                    </Button>
                  </a>

                  <Button
                    size="sm"
                    disabled={Object.values(selectedRadarLeads).filter(Boolean).length === 0}
                    onClick={() => setFunnelModalOpen(true)}
                    className="text-xs h-9 bg-emerald-600 hover:bg-emerald-700 text-white font-medium shadow-xs"
                  >
                    <Send className="h-3.5 w-3.5 mr-1.5" />
                    Enviar {Object.values(selectedRadarLeads).filter(Boolean).length} para o Funil
                  </Button>
                </div>
              </div>

              {/* Company Cards Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {radarResults.map((lead) => {
                  const isSelected = Boolean(selectedRadarLeads[lead.cnpj]);
                  return (
                    <div
                      key={lead.cnpj}
                      onClick={() =>
                        setSelectedRadarLeads((prev) => ({
                          ...prev,
                          [lead.cnpj]: !prev[lead.cnpj],
                        }))
                      }
                      className={`relative p-4 rounded-xl border transition-all cursor-pointer select-none space-y-3 ${
                        isSelected
                          ? 'border-emerald-500 bg-emerald-500/5 shadow-xs ring-1 ring-emerald-500/30'
                          : 'border-border/60 bg-background/50 hover:border-border hover:bg-background'
                      }`}
                    >
                      {/* Card Header */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-0.5 flex-1 pr-2">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-semibold text-sm text-foreground">
                              {lead.nomeFantasia || lead.razaoSocial}
                            </span>
                            <span className="text-[10px] px-1.5 py-0.5 rounded-sm bg-muted font-mono font-medium text-muted-foreground">
                              {lead.porte}
                            </span>
                            <span className="text-[10px] px-1.5 py-0.5 rounded-sm bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-semibold">
                              {lead.situacao}
                            </span>
                          </div>
                          {lead.nomeFantasia && (
                            <p className="text-xs text-muted-foreground line-clamp-1">
                              {lead.razaoSocial}
                            </p>
                          )}
                        </div>

                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => {}}
                          className="rounded border-input text-emerald-600 focus:ring-emerald-500 h-4 w-4 mt-0.5 shrink-0"
                        />
                      </div>

                      {/* CNPJ & Activity */}
                      <div className="flex items-center justify-between text-xs text-muted-foreground border-y border-border/40 py-2">
                        <div className="flex items-center gap-1 font-mono">
                          <Building className="h-3.5 w-3.5 text-muted-foreground" />
                          <span>{lead.cnpjFormatted}</span>
                        </div>
                        <span className="text-[11px] truncate max-w-[200px]" title={lead.cnaeDescricao}>
                          {lead.cnaeDescricao || lead.cnaePrincipal}
                        </span>
                      </div>

                      {/* Crucial Filters Highlighted: Capital Social & Sócio Decisor */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                        {/* Capital Social */}
                        <div className="p-2 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-800 dark:text-emerald-300">
                          <div className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider flex items-center gap-1">
                            <DollarSign className="h-3 w-3" /> Capital Declarado
                          </div>
                          <div className="font-bold text-sm mt-0.5">
                            {lead.capitalSocialFormatted}
                          </div>
                        </div>

                        {/* Sócio Decisor */}
                        <div className="p-2 rounded-lg bg-blue-500/10 border border-blue-500/20 text-blue-900 dark:text-blue-300">
                          <div className="text-[10px] font-semibold text-blue-600 dark:text-blue-400 uppercase tracking-wider flex items-center gap-1">
                            <UserCheck className="h-3 w-3" /> Sócio Decisor
                          </div>
                          <div className="font-bold text-xs truncate mt-0.5" title={lead.decisor?.nome || 'Não listado'}>
                            {lead.decisor?.nome || 'Administrador Cadastrado'}
                          </div>
                          <div className="text-[10px] text-muted-foreground truncate">
                            {lead.decisor?.cargo || 'Representante Legal'}
                          </div>
                        </div>
                      </div>

                      {/* Contact & Location Footer */}
                      <div className="flex items-center justify-between gap-2 pt-1 text-xs text-muted-foreground">
                        <div className="flex items-center gap-1.5 truncate">
                          <MapPin className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">
                            {lead.municipio ? `${lead.municipio} / ${lead.uf}` : lead.uf}
                          </span>
                          <span className="text-[11px] text-muted-foreground/60">• Aberta em {lead.dataAbertura}</span>
                        </div>

                        {lead.whatsapp && (
                          <a
                            href={`https://wa.me/${lead.whatsapp}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-600/15 hover:bg-emerald-600/25 text-emerald-600 dark:text-emerald-400 font-medium text-xs transition-colors shrink-0"
                          >
                            <Phone className="h-3 w-3" />
                            WhatsApp
                          </a>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Dialog Modal: Send to CRM Funnel */}
          <Dialog open={funnelModalOpen} onOpenChange={setFunnelModalOpen}>
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <Send className="h-5 w-5 text-emerald-600" />
                  Enviar Leads para o Funil de Vendas
                </DialogTitle>
                <DialogDescription>
                  Selecione o pipeline e a etapa de destino. O WACRM criará o contato com o sócio decisor e uma oportunidade comercial pronta para atendimento.
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4 py-2">
                <div className="space-y-1">
                  <Label htmlFor="destPipeline" className="text-xs font-medium">
                    Pipeline de Vendas
                  </Label>
                  <select
                    id="destPipeline"
                    value={destPipelineId}
                    onChange={(e) => handlePipelineChange(e.target.value)}
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  >
                    {pipelinesList.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <Label htmlFor="destStage" className="text-xs font-medium">
                    Etapa Inicial do Lead
                  </Label>
                  <select
                    id="destStage"
                    value={destStageId}
                    onChange={(e) => setDestStageId(e.target.value)}
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  >
                    {(() => {
                      const cur = pipelinesList.find((p) => p.id === destPipelineId);
                      const stages = cur?.pipeline_stages || [];
                      return stages.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ));
                    })()}
                  </select>
                </div>

                <div className="p-3 rounded-xl bg-muted/40 border border-border/50 text-xs space-y-1">
                  <span className="font-semibold text-foreground">
                    Total a converter: {Object.values(selectedRadarLeads).filter(Boolean).length} empresas
                  </span>
                  <p className="text-muted-foreground text-[11px]">
                    Os telefones serão validados e os sócios administradores atribuídos automaticamente como responsáveis do contato.
                  </p>
                </div>
              </div>

              <DialogFooter className="gap-2 sm:gap-0">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setFunnelModalOpen(false)}
                  disabled={convertingRadarLeads}
                >
                  Cancelar
                </Button>
                <Button
                  type="button"
                  onClick={handleSendRadarToFunnel}
                  disabled={convertingRadarLeads}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white"
                >
                  {convertingRadarLeads ? (
                    <>
                      <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                      Convertendo...
                    </>
                  ) : (
                    'Confirmar Envio ao Funil'
                  )}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </TabsContent>

        {/* ============================================================ */}
        {/* TAB 1: MAPS SEARCH & ONBOARDING                               */}
        {/* ============================================================ */}
        <TabsContent value="maps" className="space-y-6 mt-6">
          {/* Onboarding Banner */}
          <div className="relative overflow-hidden rounded-2xl border border-primary/20 bg-gradient-to-r from-primary/10 via-primary/5 to-transparent p-5 shadow-xs">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1.5 max-w-3xl">
                <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-primary/15 text-primary text-xs font-semibold">
                  <Sparkles className="h-3.5 w-3.5" /> Prospecção WooChat Leads
                </div>
                <h3 className="text-base font-semibold text-foreground">
                  Busca Instantânea Gratuita já Ativa & Motores de Alta Escala
                </h3>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  O WooChat já vem pronto para você prospectar <strong className="text-foreground">sem precisar de nenhuma chave de API ou custo adicional</strong> pelo modo <span className="text-primary font-medium">WooChat Instantâneo</span>.
                  Deseja alta escala, menor latência ou captura avançada de redes sociais e e-mails corporativos? Conecte os motores dedicados na Central de Integrações.
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setShowOnboardingModal(true)}
                  className="text-xs h-9 bg-background/80 hover:bg-background"
                >
                  <HelpCircle className="h-3.5 w-3.5 mr-1.5 text-primary" />
                  Entenda os Motores
                </Button>
                <Link href="/settings?tab=integrations">
                  <Button size="sm" className="text-xs h-9 bg-primary text-primary-foreground">
                    <Sliders className="h-3.5 w-3.5 mr-1.5" />
                    Gerenciar Chaves
                  </Button>
                </Link>
              </div>
            </div>
          </div>

          <div className="p-6 rounded-2xl border border-border/70 bg-card shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="text-base font-semibold text-foreground mb-1">
                  Pesquisar Estabelecimentos Comerciais
                </h2>
                <p className="text-xs text-muted-foreground">
                  Localize empresas por nicho e cidade. Por padrão utiliza o motor instantâneo gratuito ou seus motores dedicados configurados na{' '}
                  <Link href="/settings?tab=integrations" className="text-primary underline">
                    Central de Integrações
                  </Link>
                  .
                </p>
              </div>
              <div className="shrink-0">
                <select
                  aria-label="Motor da busca"
                  value={mapsProvider}
                  onChange={(e) => setMapsProvider(e.target.value)}
                  className="rounded-lg border border-input bg-background px-3 py-1.5 text-xs font-medium"
                >
                  <option value="auto">Automático (WooChat Smart Router)</option>
                  <option value="openstreetmap">WooChat Instantâneo (Gratuito, sem chave)</option>
                  <option value="gosom">WooChat Turbo (Motor Dedicado)</option>
                  <option value="scraper_kit">WooChat Deep Search (Redes Sociais & Emails)</option>
                  <option value="serper">WooChat Cloud Search</option>
                  <option value="google_places">WooChat Cloud Places</option>
                </select>
              </div>
            </div>

            <form onSubmit={handleMapsSearch} className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div className="sm:col-span-2 space-y-1">
                <Label htmlFor="mapsQuery" className="text-xs">
                  Nicho / Segmento / Palavra-chave *
                </Label>
                <Input
                  id="mapsQuery"
                  placeholder="Ex: Padaria, Clínicas Médicas, Pet Shops"
                  value={mapsQuery}
                  onChange={(e) => setMapsQuery(e.target.value)}
                  className="text-sm"
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="mapsCity" className="text-xs">Cidade</Label>
                <Input
                  id="mapsCity"
                  placeholder="Ex: São José, Curitiba"
                  value={mapsCity}
                  onChange={(e) => setMapsCity(e.target.value)}
                  className="text-sm"
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="mapsState" className="text-xs">Estado (UF)</Label>
                <div className="flex gap-2">
                  <Input
                    id="mapsState"
                    placeholder="Ex: SC, SP"
                    maxLength={2}
                    value={mapsState}
                    onChange={(e) => setMapsState(e.target.value.toUpperCase())}
                    className="text-sm uppercase w-20"
                  />
                  <Button type="submit" disabled={mapsLoading} className="flex-1 bg-primary text-primary-foreground">
                    {mapsLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4 mr-1" />}
                    Pesquisar
                  </Button>
                </div>
              </div>
            </form>

            {mapsNotice && (
              <div className="mt-4 p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-700 dark:text-amber-300 flex items-start gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{mapsNotice}</span>
              </div>
            )}

            <div className="mt-4 pt-3 border-t border-border/40 flex flex-wrap items-center gap-2 text-[11px]">
              <span className="text-muted-foreground font-medium mr-1">Ferramentas gratuitas integradas:</span>
              <a
                href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([mapsQuery || 'pet shop', mapsCity, mapsState].filter(Boolean).join(' '))}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-border/60 hover:bg-muted text-foreground"
              >
                <MapPin className="h-3 w-3 text-emerald-500" /> Google Maps
              </a>
              <a
                href={buildOverpassTurboUrl(mapsOverpassQuery)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-border/60 hover:bg-muted text-foreground"
              >
                <Compass className="h-3 w-3 text-primary" /> Overpass Turbo (OSM)
              </a>
              <a
                href={buildCnpjTodaySearchUrl([mapsQuery, mapsCity, mapsState].filter(Boolean).join(' '))}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-border/60 hover:bg-muted text-foreground"
              >
                <Building2 className="h-3 w-3 text-blue-500" /> CNPJ.Today
              </a>
              <a
                href={`https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent([mapsQuery || 'empresa', mapsCity, 'sócio proprietário'].filter(Boolean).join(' '))}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-border/60 hover:bg-muted text-foreground"
              >
                <Users className="h-3 w-3 text-sky-600" /> LinkedIn Sócios
              </a>
            </div>
          </div>

          {/* Results List */}
          {mapsResults.length > 0 && (
            <div className="p-6 rounded-2xl border border-border/70 bg-card space-y-4 shadow-xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="font-semibold text-sm text-foreground flex items-center gap-2">
                    Empresas Localizadas ({mapsResults.length})
                    {mapsProviderUsed && (
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-primary/10 text-primary font-semibold uppercase">
                        {PROVIDER_DISPLAY_NAMES[mapsProviderUsed] || mapsProviderUsed}
                      </span>
                    )}
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    Selecione as empresas para importar para Leads ou salve a pesquisa completa no sistema.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      const all: Record<string, boolean> = {};
                      mapsResults.forEach((p) => (all[p.placeId] = true));
                      setSelectedPlaces(all);
                    }}
                    className="text-xs"
                  >
                    Selecionar Todas
                  </Button>

                  <Button
                    size="sm"
                    variant="outline"
                    disabled={savingSearch}
                    onClick={handleSaveMapsSearch}
                    className="text-xs"
                  >
                    {savingSearch ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" />
                    ) : (
                      <BookmarkCheck className="h-3.5 w-3.5 mr-1 text-primary" />
                    )}
                    Salvar Pesquisa no Sistema
                  </Button>

                  <Button
                    size="sm"
                    disabled={savingPlaces || Object.values(selectedPlaces).filter(Boolean).length === 0}
                    onClick={handleImportSelectedPlaces}
                    className="text-xs bg-primary text-primary-foreground"
                  >
                    {savingPlaces ? (
                      <Loader2 className="h-4 w-4 animate-spin mr-1" />
                    ) : (
                      <Plus className="h-4 w-4 mr-1" />
                    )}
                    Importar Selecionadas ({Object.values(selectedPlaces).filter(Boolean).length})
                  </Button>
                </div>
              </div>

              <div className="divide-y divide-border/50">
                {mapsResults.map((place) => (
                  <div
                    key={place.placeId}
                    className="py-3.5 flex flex-col sm:flex-row sm:items-start justify-between gap-4 hover:bg-muted/30 px-3 rounded-xl transition-all"
                  >
                    <div className="flex items-start gap-3">
                      <input
                        type="checkbox"
                        checked={!!selectedPlaces[place.placeId]}
                        onChange={(e) =>
                          setSelectedPlaces((prev) => ({ ...prev, [place.placeId]: e.target.checked }))
                        }
                        className="mt-1 h-4 w-4 rounded border-border text-primary focus:ring-primary"
                      />

                      <div>
                        <h4 className="font-semibold text-sm text-foreground flex flex-wrap items-center gap-2">
                          {place.name}
                          {place.rating && (
                            <span className="text-[11px] px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-600 font-medium">
                              ★ {place.rating} ({place.totalRatings || 0})
                            </span>
                          )}
                          {place.types?.[0] && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground">
                              {place.types[0]}
                            </span>
                          )}
                        </h4>
                        <p className="text-xs text-muted-foreground mt-0.5 flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                          {place.address}
                        </p>
                        <div className="flex flex-wrap items-center gap-3 mt-1.5 text-xs text-muted-foreground">
                          {place.phone && (
                            <span className="inline-flex items-center gap-1 font-mono text-foreground">
                              <Phone className="h-3 w-3 text-emerald-500" /> {place.phone}
                            </span>
                          )}
                          {place.email && (
                            <span className="inline-flex items-center gap-1">
                              <Mail className="h-3 w-3 text-primary" /> {place.email}
                            </span>
                          )}
                          {place.openingHours && (
                            <span className="inline-flex items-center gap-1">
                              <Clock className="h-3 w-3 text-amber-500" /> {place.openingHours}
                            </span>
                          )}
                          {place.website && (
                            <a
                              href={place.website.startsWith('http') ? place.website : `https://${place.website}`}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-primary hover:underline"
                            >
                              <Globe className="h-3 w-3" /> Site
                            </a>
                          )}
                          {place.mapsUrl && (
                            <a
                              href={place.mapsUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 hover:underline"
                            >
                              <ExternalLink className="h-3 w-3" /> OSM
                            </a>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <a
                        href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                          `${place.name} ${mapsCity || ''} ${mapsState || ''}`.trim()
                        )}`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <Button size="sm" variant="outline" type="button" className="text-xs h-8">
                          <MapPin className="h-3.5 w-3.5 mr-1 text-emerald-500" />
                          Maps
                        </Button>
                      </a>
                      <a
                        href={`https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(
                          `${place.name} proprietário sócio gerente`
                        )}`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <Button size="sm" variant="outline" type="button" className="text-xs h-8">
                          <Users className="h-3.5 w-3.5 mr-1 text-sky-600" />
                          LinkedIn
                        </Button>
                      </a>
                      <a
                        href={buildCnpjTodaySearchUrl(`${place.name} ${mapsCity || ''}`.trim())}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <Button size="sm" variant="outline" type="button" className="text-xs h-8">
                          <Building2 className="h-3.5 w-3.5 mr-1 text-primary" />
                          CNPJ.Today
                        </Button>
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </TabsContent>

        {/* ============================================================ */}
        {/* TAB 2: CNPJ ENRICHMENT & QSA                                  */}
        {/* ============================================================ */}
        <TabsContent value="cnpj" className="space-y-6 mt-6">
          <div className="p-6 rounded-2xl border border-border/70 bg-card shadow-xs">
            <h2 className="text-base font-semibold text-foreground mb-1">
              Consulta de CNPJ, Dados Fiscais e Quadro de Sócios (QSA)
            </h2>
            <p className="text-xs text-muted-foreground mb-4">
              Consulte dados públicos da Receita Federal gratuitamente (CNPJ.ws até 3 req/min, BrasilAPI, Minha Receita, OpenCNPJ, CNPJá e base PostgreSQL local) com identificação de decisores (QSA) e cache de 30 dias.
            </p>

            <form onSubmit={handleCnpjSearch} className="flex flex-col sm:flex-row gap-3 max-w-2xl">
              <Input
                placeholder="00.000.000/0001-91"
                value={cnpjInput}
                onChange={(e) => setCnpjInput(e.target.value)}
                className="text-sm font-mono flex-1"
              />
              <select
                aria-label="Provedor CNPJ"
                value={cnpjProvider}
                onChange={(e) => setCnpjProvider(e.target.value)}
                className="rounded-md border border-input bg-background px-3 py-1.5 text-xs font-medium h-9"
              >
                <option value="auto">Automático (Cascata Gratuita)</option>
                <option value="cnpjws">CNPJ.ws (3 req/min gratuito)</option>
                <option value="brasilapi">BrasilAPI</option>
                <option value="opencnpj">OpenCNPJ</option>
                <option value="cnpja">CNPJá</option>
                <option value="minhareceita">Minha Receita</option>
                <option value="cnpjtoday">CNPJ.Today</option>
                <option value="receitaws">ReceitaWS</option>
                <option value="pg_local">PostgreSQL Local (Receita)</option>
              </select>
              <Button type="submit" disabled={cnpjLoading} className="bg-primary text-primary-foreground shrink-0">
                {cnpjLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4 mr-1" />}
                Consultar
              </Button>
            </form>
          </div>

          {/* Enriched Company Card */}
          {cnpjResult && (
            <div className="p-6 rounded-2xl border border-border/70 bg-card space-y-6 shadow-xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-border/50">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono px-2 py-0.5 rounded bg-muted text-muted-foreground">
                      {cnpjResult.cnpj}
                    </span>
                    <span
                      className={`text-xs px-2 py-0.5 rounded font-semibold ${cnpjResult.situacaoCadastral === 'ATIVA'
                          ? 'bg-emerald-500/10 text-emerald-600'
                          : 'bg-rose-500/10 text-rose-600'
                        }`}
                    >
                      {cnpjResult.situacaoCadastral}
                    </span>
                    {cnpjResult.porte && (
                      <span className="text-xs px-2 py-0.5 rounded bg-primary/10 text-primary font-medium">
                        Porte: {cnpjResult.porte}
                      </span>
                    )}
                    {cnpjResult.providerUsed && (
                      <span className="text-[10px] px-2 py-0.5 rounded bg-muted text-muted-foreground font-medium uppercase">
                        WooChat Leads
                      </span>
                    )}
                  </div>
                  <h3 className="text-lg font-bold text-foreground mt-1">
                    {cnpjResult.razaoSocial}
                  </h3>
                  {cnpjResult.nomeFantasia && (
                    <p className="text-xs text-muted-foreground">Nome Fantasia: {cnpjResult.nomeFantasia}</p>
                  )}
                </div>

                <Button
                  onClick={async () => {
                    const res = await fetch('/api/prospecting/import', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        leads: [
                          {
                            name: cnpjResult.nomeFantasia || cnpjResult.razaoSocial,
                            tradeName: cnpjResult.nomeFantasia,
                            legalName: cnpjResult.razaoSocial,
                            cnpj: cnpjResult.cnpj,
                            city: cnpjResult.municipio,
                            state: cnpjResult.uf,
                            address: [cnpjResult.logradouro, cnpjResult.numero, cnpjResult.bairro].filter(Boolean).join(', '),
                            phone: cnpjResult.telefone,
                            email: cnpjResult.email,
                            cnaePrincipal: cnpjResult.cnaePrincipal,
                            registrationStatus: cnpjResult.situacaoCadastral,
                            decisionMakerName: cnpjResult.qsa.find((s) => s.is_decisor)?.nome,
                            decisionMakerTitle: cnpjResult.qsa.find((s) => s.is_decisor)?.qualificacao,
                            source: 'cnpj_lookup',
                            tags: ['Consulta CNPJ', cnpjResult.porte || ''],
                          },
                        ],
                      }),
                    });
                    if (res.ok) {
                      toast.success('Empresa adicionada à lista de leads!');
                      setTab('leads');
                    }
                  }}
                  className="bg-primary text-primary-foreground"
                >
                  <Plus className="h-4 w-4 mr-1.5" /> Adicionar aos Leads
                </Button>
              </div>

              {/* Company Metrics Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 text-xs">
                <div className="p-3 rounded-xl bg-muted/40 border border-border/40">
                  <span className="text-muted-foreground block mb-0.5">Atividade Principal (CNAE):</span>
                  <p className="font-semibold text-foreground">
                    {cnpjResult.cnaePrincipal} - {cnpjResult.cnaePrincipalDesc}
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-muted/40 border border-border/40">
                  <span className="text-muted-foreground block mb-0.5">Capital Social:</span>
                  <p className="font-semibold text-foreground">
                    {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(cnpjResult.capitalSocial)}
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-muted/40 border border-border/40">
                  <span className="text-muted-foreground block mb-0.5">Localização:</span>
                  <p className="font-semibold text-foreground">
                    {[cnpjResult.logradouro, cnpjResult.numero, cnpjResult.bairro].filter(Boolean).join(', ')}
                    {cnpjResult.municipio ? ` • ${cnpjResult.municipio} - ${cnpjResult.uf}` : ''}
                    {cnpjResult.cep ? ` (CEP: ${cnpjResult.cep})` : ''}
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-muted/40 border border-border/40">
                  <span className="text-muted-foreground block mb-0.5">Contato Cadastral:</span>
                  <p className="font-semibold text-foreground">
                    {cnpjResult.telefone || 'Sem telefone'}
                  </p>
                  {cnpjResult.email && (
                    <p className="text-muted-foreground truncate mt-0.5">{cnpjResult.email}</p>
                  )}
                </div>
              </div>

              {/* Quadro Societário (QSA) */}
              <div>
                <h4 className="text-sm font-semibold text-foreground mb-3 flex items-center gap-2">
                  <Users className="h-4 w-4 text-primary" /> Quadro de Sócios e Administradores (QSA)
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {cnpjResult.qsa.map((socio, idx) => (
                    <div
                      key={idx}
                      className="p-3.5 rounded-xl border border-border/60 bg-muted/20 flex items-center justify-between gap-2"
                    >
                      <div>
                        <p className="text-sm font-semibold text-foreground">{socio.nome}</p>
                        <p className="text-xs text-muted-foreground">{socio.qualificacao}</p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {socio.is_decisor && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-600 border border-amber-500/20">
                            DECISOR
                          </span>
                        )}
                        <a
                          href={`https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(
                            `${socio.nome} ${cnpjResult.nomeFantasia || cnpjResult.razaoSocial}`
                          )}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded border px-2 py-1 text-[10px] hover:bg-muted"
                        >
                          <ExternalLink className="h-3 w-3" /> LinkedIn
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </TabsContent>

        {/* ============================================================ */}
        {/* TAB SAVED: PESQUISAS SALVAS                                  */}
        {/* ============================================================ */}
        <TabsContent value="saved" className="space-y-6 mt-6">
          <div className="p-6 rounded-2xl border border-border/70 bg-card space-y-4 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border/50 pb-4">
              <div>
                <h2 className="text-base font-semibold text-foreground flex items-center gap-2">
                  <BookmarkCheck className="h-5 w-5 text-primary" />
                  Pesquisas Salvas no Sistema ({savedLists.length})
                </h2>
                <p className="text-xs text-muted-foreground">
                  Acesse suas segmentações e listas de prospecção salvas (Overpass OSM, Radar CNPJ, Google Maps Scraper e planilhas).
                </p>
              </div>
              <Button variant="outline" size="sm" onClick={loadSavedLists} className="text-xs">
                <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
                Atualizar
              </Button>
            </div>

            {savedListsLoading ? (
              <div className="p-10 flex justify-center">
                <Loader2 className="h-6 w-6 animate-spin text-primary" />
              </div>
            ) : savedLists.length === 0 ? (
              <div className="p-10 text-center text-sm text-muted-foreground">
                Nenhuma pesquisa salva ainda. Faça uma busca em <strong>Mapa & OSM</strong> ou <strong>Radar CNPJ</strong> e clique em <strong>Salvar Pesquisa no Sistema</strong>.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {savedLists.map((list) => {
                  const f = (list.filters || {}) as Record<string, unknown>;
                  return (
                    <div
                      key={list.id}
                      className="p-4 rounded-xl border border-border/60 bg-background/60 flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="font-semibold text-sm text-foreground">{list.name}</h3>
                          <span className="text-[11px] px-2 py-0.5 rounded-full bg-primary/10 text-primary font-semibold shrink-0">
                            {list.leads_count} leads
                          </span>
                        </div>
                        {list.description && (
                          <p className="text-xs text-muted-foreground">{list.description}</p>
                        )}
                        <div className="flex flex-wrap gap-1.5 pt-1 text-[10px] text-muted-foreground">
                          {Boolean(f.query) && (
                            <span className="px-2 py-0.5 rounded bg-muted">Nicho: {String(f.query)}</span>
                          )}
                          {Boolean(f.city) && (
                            <span className="px-2 py-0.5 rounded bg-muted">
                              {String(f.city)}{f.state ? ` / ${String(f.state)}` : ''}
                            </span>
                          )}
                          {Boolean(f.cnae) && (
                            <span className="px-2 py-0.5 rounded bg-muted">CNAE: {String(f.cnae)}</span>
                          )}
                          {list.provider_used && (
                            <span className="px-2 py-0.5 rounded bg-muted uppercase">
                              {PROVIDER_DISPLAY_NAMES[list.provider_used] || list.provider_used}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border/40">
                        <span className="text-[11px] text-muted-foreground">
                          Salva em {new Date(list.created_at).toLocaleDateString('pt-BR')}
                        </span>
                        <div className="flex items-center gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleRerunSavedList(list)}
                            className="text-xs h-8"
                          >
                            <RefreshCw className="h-3 w-3 mr-1" /> Reabrir Filtros
                          </Button>
                          <Button
                            size="sm"
                            onClick={() => handleOpenSavedList(list)}
                            className="text-xs h-8 bg-primary text-primary-foreground"
                          >
                            <FolderOpen className="h-3 w-3 mr-1" /> Ver Leads
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => handleDeleteSavedList(list.id)}
                            className="text-xs h-8 text-rose-600 hover:text-rose-700"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </TabsContent>

        {/* ============================================================ */}
        {/* TAB 3: LEADS LIST & CONVERSION TO CRM                        */}
        {/* ============================================================ */}
        <TabsContent value="leads" className="space-y-6 mt-6">
          <div className="p-5 rounded-2xl border border-border/70 bg-card space-y-4 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2 flex-1 max-w-md">
                <Search className="h-4 w-4 text-muted-foreground ml-2" />
                <Input
                  placeholder="Filtrar por nome, telefone, cidade ou CNPJ..."
                  value={leadsSearch}
                  onChange={(e) => setLeadsSearch(e.target.value)}
                  className="text-sm"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Filtrar por pesquisa salva"
                  value={selectedListFilter}
                  onChange={(e) => setSelectedListFilter(e.target.value)}
                  className="rounded-lg border border-input bg-background px-3 py-1.5 text-xs font-medium max-w-[220px]"
                >
                  <option value="all">Todas as Pesquisas</option>
                  {savedLists.map((list) => (
                    <option key={list.id} value={list.id}>
                      {list.name} ({list.leads_count})
                    </option>
                  ))}
                </select>

                <select
                  value={leadsStatus}
                  onChange={(e) => setLeadsStatus(e.target.value)}
                  className="rounded-lg border border-input bg-background px-3 py-1.5 text-xs font-medium"
                >
                  <option value="all">Todos os Status</option>
                  <option value="new">Novos</option>
                  <option value="converted_to_crm">Convertidos no CRM</option>
                </select>

                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleQualifyLeads}
                  disabled={qualifyingLeads || leads.length === 0}
                  className="text-xs"
                >
                  {qualifyingLeads ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5 mr-1.5 text-primary" />
                  )}
                  {Object.values(selectedLeads).filter(Boolean).length > 0
                    ? `Qualificar Selecionados (${Object.values(selectedLeads).filter(Boolean).length})`
                    : 'Qualificar com IA'}
                </Button>

                {cadencesList.length > 0 && (
                  <div className="flex items-center gap-1 border rounded-lg p-0.5 bg-muted/30">
                    <select
                      value={selectedCadenceId}
                      onChange={(e) => setSelectedCadenceId(e.target.value)}
                      className="bg-transparent text-xs px-2 py-1 focus:outline-none max-w-[140px]"
                    >
                      {cadencesList.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={handleEnrollInCadence}
                      disabled={enrollingInCadence || Object.values(selectedLeads).filter(Boolean).length === 0}
                      className="text-xs h-7 px-2.5"
                    >
                      {enrollingInCadence ? (
                        <Loader2 className="h-3 w-3 animate-spin mr-1" />
                      ) : (
                        <FastForward className="h-3 w-3 mr-1 text-primary" />
                      )}
                      Matricular
                    </Button>
                  </div>
                )}

                <Button
                  size="sm"
                  onClick={handleConvertToCrm}
                  disabled={convertingLeads || Object.values(selectedLeads).filter(Boolean).length === 0}
                  className="bg-primary text-primary-foreground text-xs"
                >
                  {convertingLeads ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                  ) : (
                    <Send className="h-3.5 w-3.5 mr-1.5" />
                  )}
                  Converter Selecionados ({Object.values(selectedLeads).filter(Boolean).length})
                </Button>
              </div>
            </div>

            {leadsLoading ? (
              <div className="p-12 flex justify-center">
                <Loader2 className="h-6 w-6 animate-spin text-primary" />
              </div>
            ) : leads.length === 0 ? (
              <div className="p-12 text-center text-muted-foreground text-sm">
                Nenhum lead encontrado. Use a aba &ldquo;Mapa & OSM&rdquo;, &ldquo;Pesquisas Salvas&rdquo; ou &ldquo;Importar Planilha&rdquo; para adicionar contatos.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-border/50 text-muted-foreground uppercase text-[10px] tracking-wider">
                    <tr>
                      <th className="py-2.5 px-3 w-8">
                        <input
                          type="checkbox"
                          checked={leads.length > 0 && leads.every((l) => selectedLeads[l.id])}
                          onChange={(e) => {
                            const all: Record<string, boolean> = {};
                            if (e.target.checked) leads.forEach((l) => (all[l.id] = true));
                            setSelectedLeads(all);
                          }}
                          className="rounded border-border text-primary focus:ring-primary"
                        />
                      </th>
                      <th className="py-2.5 px-3">Empresa / Contato</th>
                      <th className="py-2.5 px-3">Telefone</th>
                      <th className="py-2.5 px-3">Cidade / UF</th>
                      <th className="py-2.5 px-3">Origem</th>
                      <th className="py-2.5 px-3">Qualificação</th>
                      <th className="py-2.5 px-3">Score ICP</th>
                      <th className="py-2.5 px-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/40">
                    {leads.map((lead) => (
                      <tr key={lead.id} className="hover:bg-muted/30 transition-all">
                        <td className="py-3 px-3">
                          <input
                            type="checkbox"
                            checked={!!selectedLeads[lead.id]}
                            onChange={(e) =>
                              setSelectedLeads((prev) => ({ ...prev, [lead.id]: e.target.checked }))
                            }
                            className="rounded border-border text-primary focus:ring-primary"
                          />
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-semibold text-foreground text-sm">{lead.name}</div>
                          {lead.cnpj && <div className="text-[11px] font-mono text-muted-foreground">{lead.cnpj}</div>}
                          {lead.address && <div className="text-[11px] text-muted-foreground truncate max-w-[260px]">{lead.address}</div>}
                          {lead.website && (
                            <a
                              href={lead.website.startsWith('http') ? lead.website : `https://${lead.website}`}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-[11px] text-primary hover:underline mt-0.5"
                            >
                              <Globe className="h-3 w-3" /> {lead.website}
                            </a>
                          )}
                        </td>
                        <td className="py-3 px-3">
                          {lead.phone ? (
                            <span className="inline-flex items-center gap-1 font-mono text-foreground">
                              <Phone className="h-3 w-3 text-emerald-500" /> {lead.phone}
                            </span>
                          ) : (
                            <span className="text-muted-foreground">-</span>
                          )}
                        </td>
                        <td className="py-3 px-3">
                          {lead.city ? `${lead.city} - ${lead.state || ''}` : '-'}
                        </td>
                        <td className="py-3 px-3">
                          <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-muted text-muted-foreground uppercase">
                            {lead.source}
                          </span>
                        </td>
                        <td className="py-3 px-3">
                          <div className="flex flex-wrap gap-1.5">
                            <a href={lead.google_maps_url || buildMapsSearchUrl(lead)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded border px-2 py-1 text-[10px] hover:bg-muted"><MapPin className="h-3 w-3" /> Maps</a>
                            <a href={lead.linkedin_company_url || buildLinkedInSearchUrl(lead)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded border px-2 py-1 text-[10px] hover:bg-muted"><ExternalLink className="h-3 w-3" /> LinkedIn</a>
                            <a href={buildCnpjTodaySearchUrl([lead.name, lead.city].filter(Boolean).join(' '))} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded border px-2 py-1 text-[10px] hover:bg-muted"><Building2 className="h-3 w-3" /> CNPJ.Today</a>
                          </div>
                          <div className="mt-1 text-[10px] text-muted-foreground">{lead.google_diagnostic_status === 'confirmado' ? 'Google confirmado' : lead.google_diagnostic_status === 'perfil_nao_confirmado' ? 'Google não confirmado' : 'Google pendente'}{lead.decision_maker_name ? ` · ${lead.decision_maker_name}` : ''}</div>
                        </td>
                        <td className="py-3 px-3">
                          {lead.score !== null && lead.score !== undefined ? (
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold ${lead.score_tier === 'A'
                                  ? 'bg-emerald-500/10 text-emerald-600 border border-emerald-500/20'
                                  : lead.score_tier === 'B'
                                    ? 'bg-amber-500/10 text-amber-600 border border-amber-500/20'
                                    : 'bg-rose-500/10 text-rose-600 border border-rose-500/20'
                                }`}
                            >
                              Tier {lead.score_tier || 'C'} ({lead.score} pts)
                            </span>
                          ) : (
                            <span className="text-muted-foreground text-[11px] italic">Pendente</span>
                          )}
                        </td>
                        <td className="py-3 px-3">
                          {lead.status === 'converted_to_crm' ? (
                            <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
                              ✓ No CRM
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-amber-500/10 text-amber-600 border border-amber-500/20">
                              Novo
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </TabsContent>

        {/* ============================================================ */}
        {/* TAB 4: IMPORT XLSX / CSV SPREADSHEET                         */}
        {/* ============================================================ */}
        <TabsContent value="import" className="space-y-6 mt-6">
          <div className="p-8 rounded-2xl border border-dashed border-border/80 bg-card text-center space-y-4">
            <div className="mx-auto size-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center">
              <FileSpreadsheet className="h-6 w-6" />
            </div>

            <div>
              <h3 className="text-base font-bold text-foreground">
                Importe suas planilhas de Leads (Excel ou CSV)
              </h3>
              <p className="text-xs text-muted-foreground max-w-md mx-auto mt-1">
                Suporta arquivos <strong>.xlsx, .xls e .csv</strong>. Mapeia automaticamente colunas de Nome, Empresa, Telefone, WhatsApp, E-mail, CNPJ e Cidade.
              </p>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleFileUpload}
              className="hidden"
            />

            <Button
              onClick={() => fileInputRef.current?.click()}
              disabled={importingFile}
              className="bg-primary text-primary-foreground text-sm"
            >
              {importingFile ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" /> Processando Planilha...
                </>
              ) : (
                <>
                  <Upload className="h-4 w-4 mr-2" /> Selecionar Arquivo do Computador
                </>
              )}
            </Button>
          </div>
        </TabsContent>
      </Tabs>

      {/* Onboarding Explanatory Modal */}
      <Dialog open={showOnboardingModal} onOpenChange={setShowOnboardingModal}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg">
              <Compass className="h-5 w-5 text-primary" />
              Como Funciona a Prospecção WooChat
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Entenda os diferentes motores de busca e como obter o máximo de resultados para a sua operação comercial.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            {/* Free Mode Card */}
            <div className="p-4 rounded-xl border border-emerald-500/20 bg-emerald-500/5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 uppercase tracking-wide">
                  100% Gratuito & Instantâneo
                </span>
                <span className="text-[11px] text-muted-foreground">Sem necessidade de chaves</span>
              </div>
              <h4 className="text-sm font-semibold text-foreground">Motor WooChat Instantâneo</h4>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Já vem ativado de fábrica no seu sistema! Permite buscar imediatamente empresas por segmento em qualquer cidade do Brasil. Traz nome, endereço, telefone e website sem custos extras de assinatura de dados.
              </p>
            </div>

            {/* Dedicated High-Scale Engines */}
            <div className="p-4 rounded-xl border border-primary/20 bg-primary/5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold px-2 py-0.5 rounded bg-primary/20 text-primary uppercase tracking-wide">
                  Motores Dedicados (Alta Escala)
                </span>
                <span className="text-[11px] text-muted-foreground">Cadastre instâncias ou chaves no menu Integrações</span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-lg border border-border/60 bg-card space-y-1.5">
                  <div className="flex items-center gap-1.5 font-semibold text-foreground">
                    <Zap className="h-4 w-4 text-amber-500" />
                    WooChat Turbo Scraper
                  </div>
                  <p className="text-muted-foreground text-[11px] leading-relaxed">
                    Motor dedicado de alta velocidade. Ideal para prospecções massivas contínuas sem risco de rate-limit.
                  </p>
                </div>

                <div className="p-3 rounded-lg border border-border/60 bg-card space-y-1.5">
                  <div className="flex items-center gap-1.5 font-semibold text-foreground">
                    <Sparkles className="h-4 w-4 text-primary" />
                    WooChat Deep Search Kit
                  </div>
                  <p className="text-muted-foreground text-[11px] leading-relaxed">
                    Varredura profunda: além de dados locais e telefone, acessa automaticamente os sites das empresas para capturar e-mails e redes sociais (Instagram, LinkedIn, Facebook).
                  </p>
                </div>
              </div>
            </div>

            {/* Cloud Engines */}
            <div className="p-3 rounded-xl border border-border/60 bg-muted/40 space-y-1">
              <h5 className="text-xs font-semibold text-foreground">Motores WooChat Cloud</h5>
              <p className="text-[11px] text-muted-foreground leading-relaxed">
                Você também pode conectar chaves de API Cloud diretamente na Central de Integrações para consultar bases em nuvem com alta acurácia de geolocalização.
              </p>
            </div>
          </div>

          <DialogFooter className="flex items-center justify-between sm:justify-between">
            <Button variant="ghost" size="sm" onClick={() => setShowOnboardingModal(false)} className="text-xs">
              Fechar
            </Button>
            <Link href="/settings?tab=integrations">
              <Button size="sm" className="text-xs bg-primary text-primary-foreground">
                Abrir Central de Integrações
                <ArrowRight className="h-3.5 w-3.5 ml-1.5" />
              </Button>
            </Link>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
