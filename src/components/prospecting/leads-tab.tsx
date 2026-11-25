'use client';

import {
  Building2,
  Download,
  ExternalLink,
  FastForward,
  Globe,
  Loader2,
  MapPin,
  Phone,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  buildCnpjTodaySearchUrl,
  buildLinkedInSearchUrl,
  buildMapsSearchUrl,
  exportRowsToCsv,
  type ProspectingLead,
  type SavedSearchList,
} from './types';

interface LeadsTabProps {
  leads: ProspectingLead[];
  leadsLoading: boolean;
  leadsSearch: string;
  setLeadsSearch: (v: string) => void;
  leadsStatus: string;
  setLeadsStatus: (v: string) => void;
  selectedListFilter: string;
  setSelectedListFilter: (v: string) => void;
  savedLists: SavedSearchList[];
  selectedLeads: Record<string, boolean>;
  setSelectedLeads: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  qualifyingLeads: boolean;
  enrichingLeads: boolean;
  deletingLeads: boolean;
  cadencesList: Array<{ id: string; name: string }>;
  selectedCadenceId: string;
  setSelectedCadenceId: (v: string) => void;
  enrollingInCadence: boolean;
  onQualifyLeads: () => void;
  onEnrichLeads: () => void;
  onEnrollInCadence: () => void;
  onOpenFunnelModal: () => void;
  onDeleteSelected: () => void;
}

export function LeadsTab({
  leads,
  leadsLoading,
  leadsSearch,
  setLeadsSearch,
  leadsStatus,
  setLeadsStatus,
  selectedListFilter,
  setSelectedListFilter,
  savedLists,
  selectedLeads,
  setSelectedLeads,
  qualifyingLeads,
  enrichingLeads,
  deletingLeads,
  cadencesList,
  selectedCadenceId,
  setSelectedCadenceId,
  enrollingInCadence,
  onQualifyLeads,
  onEnrichLeads,
  onEnrollInCadence,
  onOpenFunnelModal,
  onDeleteSelected,
}: LeadsTabProps) {
  const selectedCount = Object.values(selectedLeads).filter(Boolean).length;

  const handleExportCsv = () => {
    const selected = leads.filter((l) => selectedLeads[l.id]);
    const list = selected.length > 0 ? selected : leads;
    if (list.length === 0) return;

    exportRowsToCsv(
      'leads-prospeccao.csv',
      ['Nome', 'Razão Social', 'CNPJ', 'Telefone', 'E-mail', 'Cidade', 'UF', 'CNAE', 'Decisor', 'Score', 'Tier', 'Status', 'Origem'],
      list.map((l) => [
        l.name,
        l.legal_name || '',
        l.cnpj || '',
        l.phone || '',
        l.email || '',
        l.city || '',
        l.state || '',
        l.cnae_principal || '',
        l.decision_maker_name || '',
        l.score ?? '',
        l.score_tier || '',
        l.status,
        l.source,
      ])
    );
    toast.success(`${list.length} leads exportados em CSV!`);
  };

  return (
    <div className="p-5 rounded-2xl border border-border/70 bg-card space-y-4 shadow-xs">
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-1 max-w-md">
          <Search className="h-4 w-4 text-muted-foreground ml-2 shrink-0" />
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
            className="rounded-lg border border-input bg-background px-3 py-1.5 text-xs font-medium max-w-[200px]"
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
            <option value="enriched">Enriquecidos</option>
            <option value="qualified">Qualificados</option>
            <option value="converted_to_crm">Convertidos no CRM</option>
          </select>

          <Button
            size="sm"
            variant="outline"
            onClick={onEnrichLeads}
            disabled={enrichingLeads || selectedCount === 0}
            className="text-xs"
            title="Busca dados atualizados na Receita Federal para os leads selecionados que possuem CNPJ"
          >
            {enrichingLeads ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5 mr-1.5 text-emerald-500" />
            )}
            Enriquecer CNPJ ({selectedCount})
          </Button>

          <Button
            size="sm"
            variant="outline"
            onClick={handleExportCsv}
            disabled={leads.length === 0}
            className="text-xs"
          >
            <Download className="h-3.5 w-3.5 mr-1.5" />
            CSV
          </Button>

          <Button
            size="sm"
            variant="outline"
            onClick={onQualifyLeads}
            disabled={qualifyingLeads || leads.length === 0}
            className="text-xs"
          >
            {qualifyingLeads ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
            ) : (
              <Sparkles className="h-3.5 w-3.5 mr-1.5 text-primary" />
            )}
            {selectedCount > 0 ? `Qualificar (${selectedCount})` : 'Qualificar com IA'}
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
                onClick={onEnrollInCadence}
                disabled={enrollingInCadence || selectedCount === 0}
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
            onClick={onOpenFunnelModal}
            disabled={selectedCount === 0}
            className="bg-primary text-primary-foreground text-xs"
          >
            <Send className="h-3.5 w-3.5 mr-1.5" />
            Enviar ao Funil ({selectedCount})
          </Button>

          {selectedCount > 0 && (
            <Button
              size="sm"
              variant="ghost"
              disabled={deletingLeads}
              onClick={onDeleteSelected}
              className="text-xs text-rose-600 hover:text-rose-700 hover:bg-rose-500/10"
              title="Excluir leads selecionados"
            >
              {deletingLeads ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
            </Button>
          )}
        </div>
      </div>

      {leadsLoading ? (
        <div className="p-12 flex justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-primary" />
        </div>
      ) : leads.length === 0 ? (
        <div className="p-12 text-center text-muted-foreground text-sm">
          Nenhum lead encontrado. Use a aba &ldquo;Radar CNPJ&rdquo;, &ldquo;Mapa & OSM&rdquo; ou &ldquo;Importar Planilha&rdquo; para adicionar contatos.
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
                    {lead.city ? `${lead.city}${lead.state ? ` - ${lead.state}` : ''}` : '-'}
                  </td>
                  <td className="py-3 px-3">
                    <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-muted text-muted-foreground uppercase">
                      {lead.source}
                    </span>
                  </td>
                  <td className="py-3 px-3">
                    <div className="flex flex-wrap gap-1.5">
                      <a href={lead.google_maps_url || buildMapsSearchUrl(lead)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded border px-2 py-1 text-[10px] hover:bg-muted">
                        <MapPin className="h-3 w-3" /> Maps
                      </a>
                      <a href={lead.linkedin_company_url || buildLinkedInSearchUrl(lead)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded border px-2 py-1 text-[10px] hover:bg-muted">
                        <ExternalLink className="h-3 w-3" /> LinkedIn
                      </a>
                      <a href={buildCnpjTodaySearchUrl([lead.name, lead.city].filter(Boolean).join(' '))} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded border px-2 py-1 text-[10px] hover:bg-muted">
                        <Building2 className="h-3 w-3" /> CNPJ.Today
                      </a>
                    </div>
                    <div className="mt-1 text-[10px] text-muted-foreground">
                      {lead.google_diagnostic_status === 'confirmado'
                        ? 'Google confirmado'
                        : lead.google_diagnostic_status === 'perfil_nao_confirmado'
                          ? 'Google não confirmado'
                          : 'Google pendente'}
                      {lead.decision_maker_name ? ` · ${lead.decision_maker_name}` : ''}
                    </div>
                  </td>
                  <td className="py-3 px-3">
                    {lead.score !== null && lead.score !== undefined ? (
                      <span
                        title={lead.score_reason || undefined}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold ${
                          lead.score_tier === 'A'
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
                    ) : lead.status === 'enriched' ? (
                      <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-blue-500/10 text-blue-600 border border-blue-500/20">
                        Enriquecido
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
  );
}
