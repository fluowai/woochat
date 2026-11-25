'use client';

import { useState } from 'react';
import {
  AlertTriangle,
  BookmarkCheck,
  Building,
  Check,
  CheckCircle2,
  Copy,
  DollarSign,
  Download,
  ExternalLink,
  Loader2,
  MapPin,
  Phone,
  Plus,
  Radio,
  ShieldCheck,
  Send,
  UserCheck,
  Mail,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  BR_STATES,
  CNAE_PRESETS,
  type RadarLeadResult,
} from '@/lib/prospecting/radar-presets';
import {
  PROVIDER_DISPLAY_NAMES,
  buildCnpjTodaySearchUrl,
  exportRowsToCsv,
} from './types';

interface RadarTabProps {
  radarCnae: string;
  setRadarCnae: (v: string) => void;
  radarCustomCnae: string;
  setRadarCustomCnae: (v: string) => void;
  radarUf: string;
  setRadarUf: (v: string) => void;
  radarCity: string;
  setRadarCity: (v: string) => void;
  radarDays: number;
  setRadarDays: (v: number) => void;
  radarMinCapital: number;
  setRadarMinCapital: (v: number) => void;
  radarOnlyDecisionMaker: boolean;
  setRadarOnlyDecisionMaker: (v: boolean) => void;
  radarOnlyCellPhone: boolean;
  setRadarOnlyCellPhone: (v: boolean) => void;
  radarExcludeMei: boolean;
  setRadarExcludeMei: (v: boolean) => void;
  radarLoading: boolean;
  radarLoadingMore: boolean;
  radarResults: RadarLeadResult[];
  radarNotice: string | null;
  radarWarning: string | null;
  radarProviderUsed: string | null;
  radarScannedCount: number | null;
  radarHasMore: boolean;
  selectedRadarLeads: Record<string, boolean>;
  setSelectedRadarLeads: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  savingSearch: boolean;
  savingToLeads: boolean;
  onSearch: (e?: React.FormEvent) => void;
  onLoadMore: () => void;
  onSaveSearch: () => void;
  onSaveToLeads: () => void;
  onOpenFunnelModal: () => void;
}

export function RadarTab({
  radarCnae,
  setRadarCnae,
  radarCustomCnae,
  setRadarCustomCnae,
  radarUf,
  setRadarUf,
  radarCity,
  setRadarCity,
  radarDays,
  setRadarDays,
  radarMinCapital,
  setRadarMinCapital,
  radarOnlyDecisionMaker,
  setRadarOnlyDecisionMaker,
  radarOnlyCellPhone,
  setRadarOnlyCellPhone,
  radarExcludeMei,
  setRadarExcludeMei,
  radarLoading,
  radarLoadingMore,
  radarResults,
  radarNotice,
  radarWarning,
  radarProviderUsed,
  radarScannedCount,
  radarHasMore,
  selectedRadarLeads,
  setSelectedRadarLeads,
  savingSearch,
  savingToLeads,
  onSearch,
  onLoadMore,
  onSaveSearch,
  onSaveToLeads,
  onOpenFunnelModal,
}: RadarTabProps) {
  const [copiedCnpj, setCopiedCnpj] = useState<string | null>(null);
  const selectedCount = Object.values(selectedRadarLeads).filter(Boolean).length;
  const effectiveCnae = radarCnae === 'custom' ? radarCustomCnae.replace(/\D/g, '') : radarCnae;

  const handleCopyCnpj = (e: React.MouseEvent, cnpjFormatted: string) => {
    e.stopPropagation();
    navigator.clipboard.writeText(cnpjFormatted).catch(() => {});
    setCopiedCnpj(cnpjFormatted);
    toast.success(`CNPJ ${cnpjFormatted} copiado!`);
    setTimeout(() => setCopiedCnpj((prev) => (prev === cnpjFormatted ? null : prev)), 2000);
  };

  const handleExportCsv = () => {
    const chosen = radarResults.filter((l) => selectedRadarLeads[l.cnpj]);
    const list = chosen.length > 0 ? chosen : radarResults;
    if (list.length === 0) return;

    exportRowsToCsv(
      `radar-cnpj-${effectiveCnae || 'empresas'}-${radarUf}.csv`,
      [
        'CNPJ',
        'Razão Social',
        'Nome Fantasia',
        'CNAE Principal',
        'Descrição CNAE',
        'Situação',
        'Porte',
        'Capital Social',
        'Data Abertura',
        'Sócio Decisor',
        'Cargo',
        'Telefone',
        'WhatsApp',
        'E-mail',
        'Município',
        'UF',
        'Endereço',
      ],
      list.map((l) => [
        l.cnpjFormatted,
        l.razaoSocial,
        l.nomeFantasia || '',
        l.cnaePrincipal,
        l.cnaeDescricao || '',
        l.situacao,
        l.porte,
        l.capitalSocial,
        l.dataAbertura,
        l.decisor?.nome || '',
        l.decisor?.cargo || '',
        l.telefone || '',
        l.whatsapp || '',
        l.email || '',
        l.municipio || '',
        l.uf,
        l.enderecoCompleto || '',
      ])
    );
    toast.success(`${list.length} empresas exportadas em CSV!`);
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="relative overflow-hidden rounded-2xl border border-emerald-500/20 bg-gradient-to-r from-emerald-500/10 via-emerald-500/5 to-transparent p-5 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5 max-w-3xl">
            <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-xs font-semibold">
              <Radio className="h-3.5 w-3.5 animate-pulse" /> Radar Receita Federal • Dados Reais em Tempo Real
            </div>
            <h3 className="text-base font-semibold text-foreground">
              Prospecção Ativa por Ramo (CNAE), Localização IBGE, Capital Social e Sócios (QSA)
            </h3>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Consulta diretamente a base pública oficial da Receita Federal <strong className="text-foreground">sem ocupar espaço no HD da sua VPS</strong>.
              Os dados só são gravados no CRM quando você salvar ou enviar para o funil comercial.
            </p>
          </div>

          <div className="flex flex-col items-end gap-1 shrink-0">
            <span className="text-[11px] px-3 py-1.5 rounded-xl border border-border bg-background/80 text-muted-foreground font-medium">
              {radarResults.length > 0
                ? `${radarResults.length} empresas carregadas`
                : 'Aguardando busca'}
            </span>
            {typeof radarScannedCount === 'number' && radarScannedCount > 0 && (
              <span className="text-[10px] text-muted-foreground">
                {radarScannedCount} registros da Receita analisados
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Search Filters Card */}
      <div className="p-6 rounded-2xl border border-border/70 bg-card shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-border/40 pb-3">
          <div>
            <h2 className="text-base font-semibold text-foreground">Filtros da Receita Federal</h2>
            <p className="text-xs text-muted-foreground">
              Combine ramo de atividade, UF/cidade, capital social e critérios de contato para localizar CNPJs ativos.
            </p>
          </div>
        </div>

        <form onSubmit={onSearch} className="space-y-4">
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
                <option value="custom">-- Digitar outro CNAE (4 a 7 dígitos) --</option>
              </select>
            </div>

            {/* UF (Sempre visível, mesmo com CNAE manual) */}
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
                {BR_STATES.map((st) => (
                  <option key={st.uf} value={st.uf}>
                    {st.name} ({st.uf})
                  </option>
                ))}
                <option value="ALL">Brasil Inteiro (Todas as UFs)</option>
              </select>
            </div>

            {/* Cidade / Município */}
            <div className="space-y-1">
              <Label htmlFor="radarCity" className="text-xs font-medium">
                Cidade / Município (Opcional • IBGE)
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

          {radarCnae === 'custom' && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-1">
                <Label htmlFor="radarCustomCnae" className="text-xs font-medium">
                  Código CNAE Manual (apenas dígitos)
                </Label>
                <Input
                  id="radarCustomCnae"
                  placeholder="Ex: 5611201 ou 4711302"
                  value={radarCustomCnae}
                  onChange={(e) => setRadarCustomCnae(e.target.value)}
                  className="text-sm h-9 font-mono"
                />
              </div>
            </div>
          )}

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
                <option value={0}>Qualquer período (Todas as ativas — Recomendado)</option>
                <option value={30}>Últimos 30 dias (Recém-abertas)</option>
                <option value={90}>Últimos 90 dias</option>
                <option value={180}>Últimos 180 dias</option>
                <option value={365}>Último 1 ano</option>
                <option value={730}>Últimos 2 anos</option>
              </select>
            </div>

            {/* Capital Social Declarado */}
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
                <option value={10000}>A partir de R$ 10.000</option>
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
                <p className="text-[11px] text-muted-foreground">Exige Administrador, Diretor ou Sócio-Admin no QSA</p>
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
                  <Phone className="h-3.5 w-3.5 text-emerald-500" /> Somente Celular WhatsApp
                </span>
                <p className="text-[11px] text-muted-foreground">Filtra apenas empresas com celular reconstituído</p>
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
                <p className="text-[11px] text-muted-foreground">Foca em ME, EPP e Médias/Grandes Empresas</p>
              </div>
            </label>
          </div>
        </form>

        {radarWarning && (
          <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
            <span>{radarWarning}</span>
          </div>
        )}

        {radarNotice && !radarWarning && (
          <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-800 dark:text-emerald-300 flex items-start gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600" />
            <span>{radarNotice}</span>
          </div>
        )}
      </div>

      {/* Results List */}
      {radarResults.length > 0 && (
        <div className="p-6 rounded-2xl border border-border/70 bg-card space-y-4 shadow-xs">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-border/50 pb-4">
            <div>
              <h3 className="font-semibold text-sm text-foreground flex flex-wrap items-center gap-2">
                Empresas Localizadas no Radar ({radarResults.length})
                {radarProviderUsed && (
                  <span className="text-[10px] px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-semibold">
                    {PROVIDER_DISPLAY_NAMES[radarProviderUsed] || radarProviderUsed}
                  </span>
                )}
              </h3>
              <p className="text-xs text-muted-foreground">
                Selecione as empresas para salvar em Leads, exportar CSV ou enviar direto para o funil de vendas.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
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
                onClick={handleExportCsv}
                className="text-xs h-9"
              >
                <Download className="h-3.5 w-3.5 mr-1.5" />
                Exportar CSV
              </Button>

              <Button
                size="sm"
                variant="outline"
                disabled={savingSearch}
                onClick={onSaveSearch}
                className="text-xs h-9"
              >
                {savingSearch ? (
                  <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                ) : (
                  <BookmarkCheck className="h-3.5 w-3.5 mr-1.5 text-primary" />
                )}
                Salvar Pesquisa
              </Button>

              <Button
                size="sm"
                variant="outline"
                disabled={savingToLeads || selectedCount === 0}
                onClick={onSaveToLeads}
                className="text-xs h-9"
              >
                {savingToLeads ? (
                  <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                ) : (
                  <Plus className="h-3.5 w-3.5 mr-1.5" />
                )}
                Salvar em Leads ({selectedCount})
              </Button>

              <a
                href={buildCnpjTodaySearchUrl([radarCity, radarUf !== 'ALL' ? radarUf : '', effectiveCnae].filter(Boolean).join(' '))}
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
                disabled={selectedCount === 0}
                onClick={onOpenFunnelModal}
                className="text-xs h-9 bg-emerald-600 hover:bg-emerald-700 text-white font-medium shadow-xs"
              >
                <Send className="h-3.5 w-3.5 mr-1.5" />
                Enviar {selectedCount} para o Funil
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
                        <p className="text-xs text-muted-foreground line-clamp-1">{lead.razaoSocial}</p>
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
                  <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground border-y border-border/40 py-2">
                    <div className="flex items-center gap-1.5 font-mono">
                      <Building className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                      <span>{lead.cnpjFormatted}</span>
                      <button
                        type="button"
                        onClick={(e) => handleCopyCnpj(e, lead.cnpjFormatted)}
                        className="p-0.5 rounded hover:bg-muted text-muted-foreground hover:text-foreground"
                        title="Copiar CNPJ"
                      >
                        {copiedCnpj === lead.cnpjFormatted ? (
                          <Check className="h-3 w-3 text-emerald-500" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                      </button>
                    </div>
                    <span className="text-[11px] truncate max-w-[220px]" title={lead.cnaeDescricao}>
                      {lead.cnaeDescricao || lead.cnaePrincipal}
                    </span>
                  </div>

                  {/* Capital Social & Sócio Decisor */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    <div className="p-2 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-800 dark:text-emerald-300">
                      <div className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider flex items-center gap-1">
                        <DollarSign className="h-3 w-3" /> Capital Declarado
                      </div>
                      <div className="font-bold text-sm mt-0.5">{lead.capitalSocialFormatted}</div>
                    </div>

                    <div className="p-2 rounded-lg bg-blue-500/10 border border-blue-500/20 text-blue-900 dark:text-blue-300">
                      <div className="text-[10px] font-semibold text-blue-600 dark:text-blue-400 uppercase tracking-wider flex items-center justify-between gap-1">
                        <span className="flex items-center gap-1">
                          <UserCheck className="h-3 w-3" /> Sócio / QSA
                        </span>
                        {lead.socios.length > 1 && (
                          <span className="text-[9px] font-medium">+{lead.socios.length - 1} sócios</span>
                        )}
                      </div>
                      <div className="font-bold text-xs truncate mt-0.5" title={lead.decisor?.nome || 'Não informado no QSA'}>
                        {lead.decisor?.nome || 'Não informado no QSA'}
                      </div>
                      <div className="text-[10px] text-muted-foreground truncate">
                        {lead.decisor?.cargo || (lead.naturezaJuridica || 'QSA indisponível')}
                      </div>
                    </div>
                  </div>

                  {/* Address & Contact details */}
                  {lead.enderecoCompleto && (
                    <p className="text-[11px] text-muted-foreground truncate" title={lead.enderecoCompleto}>
                      {lead.enderecoCompleto}
                    </p>
                  )}

                  {/* Contact & Location Footer */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-muted-foreground">
                    <div className="flex items-center gap-1.5 truncate">
                      <MapPin className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">
                        {lead.municipio ? `${lead.municipio} / ${lead.uf}` : lead.uf}
                      </span>
                      {lead.dataAbertura && (
                        <span className="text-[11px] text-muted-foreground/70">• Aberta em {lead.dataAbertura}</span>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {lead.email && (
                        <span className="inline-flex items-center gap-1 text-[11px] text-foreground truncate max-w-[160px]" title={lead.email}>
                          <Mail className="h-3 w-3 text-primary shrink-0" />
                          {lead.email}
                        </span>
                      )}
                      {lead.telefone && !lead.whatsapp && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-mono text-foreground">
                          <Phone className="h-3 w-3 text-muted-foreground" />
                          {lead.telefone}
                        </span>
                      )}
                      {lead.whatsapp && (
                        <a
                          href={`https://wa.me/${lead.whatsapp}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-600/15 hover:bg-emerald-600/25 text-emerald-600 dark:text-emerald-400 font-medium text-xs transition-colors"
                          title={lead.telefone}
                        >
                          <Phone className="h-3 w-3" />
                          {lead.telefone || 'WhatsApp'}
                        </a>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {radarHasMore && (
            <div className="pt-2 flex justify-center">
              <Button
                type="button"
                variant="outline"
                disabled={radarLoadingMore}
                onClick={onLoadMore}
                className="text-xs"
              >
                {radarLoadingMore ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 mr-2 animate-spin" />
                    Carregando mais empresas da Receita Federal...
                  </>
                ) : (
                  'Carregar Mais Empresas (Próxima Página)'
                )}
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
