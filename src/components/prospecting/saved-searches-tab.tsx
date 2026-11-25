'use client';

import { BookmarkCheck, FolderOpen, Loader2, RefreshCw, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { PROVIDER_DISPLAY_NAMES, type SavedSearchList } from './types';

interface SavedSearchesTabProps {
  savedLists: SavedSearchList[];
  loading: boolean;
  onRefresh: () => void;
  onRerun: (list: SavedSearchList) => void;
  onOpen: (list: SavedSearchList) => void;
  onDelete: (id: string) => void;
}

export function SavedSearchesTab({
  savedLists,
  loading,
  onRefresh,
  onRerun,
  onOpen,
  onDelete,
}: SavedSearchesTabProps) {
  return (
    <div className="p-6 rounded-2xl border border-border/70 bg-card space-y-4 shadow-xs">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border/50 pb-4">
        <div>
          <h2 className="text-base font-semibold text-foreground flex items-center gap-2">
            <BookmarkCheck className="h-5 w-5 text-primary" />
            Pesquisas Salvas no Sistema ({savedLists.length})
          </h2>
          <p className="text-xs text-muted-foreground">
            Acesse suas segmentações e listas de prospecção salvas (Radar CNPJ, Mapa & OSM e planilhas).
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={onRefresh} className="text-xs">
          <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
          Atualizar
        </Button>
      </div>

      {loading ? (
        <div className="p-10 flex justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-primary" />
        </div>
      ) : savedLists.length === 0 ? (
        <div className="p-10 text-center text-sm text-muted-foreground">
          Nenhuma pesquisa salva ainda. Faça uma busca em <strong>Radar CNPJ</strong> ou <strong>Mapa & OSM</strong> e clique em <strong>Salvar Pesquisa</strong>.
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
                        {String(f.city)}{f.state || f.uf ? ` / ${String(f.state || f.uf)}` : ''}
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
                      onClick={() => onRerun(list)}
                      className="text-xs h-8"
                    >
                      <RefreshCw className="h-3 w-3 mr-1" /> Reabrir Filtros
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => onOpen(list)}
                      className="text-xs h-8 bg-primary text-primary-foreground"
                    >
                      <FolderOpen className="h-3 w-3 mr-1" /> Ver Leads
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => onDelete(list.id)}
                      className="text-xs h-8 text-rose-600 hover:text-rose-700"
                      title="Excluir pesquisa salva"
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
  );
}
