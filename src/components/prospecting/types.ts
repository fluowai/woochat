export interface ProspectingLead {
  id: string;
  list_id?: string | null;
  name: string;
  trade_name?: string;
  legal_name?: string;
  phone?: string;
  email?: string;
  cnpj?: string;
  city?: string;
  state?: string;
  address?: string;
  website?: string;
  cnae_principal?: string;
  registration_status?: string;
  source: string;
  status: string;
  score?: number;
  score_tier?: string;
  score_reason?: string;
  created_at: string;
  google_diagnostic_status?: 'nao_verificado' | 'confirmado' | 'perfil_nao_confirmado';
  google_maps_url?: string;
  linkedin_company_url?: string;
  decision_maker_name?: string;
  decision_maker_title?: string;
}

export interface SavedSearchList {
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

export interface PipelineOption {
  id: string;
  name: string;
  pipeline_stages: Array<{ id: string; name: string; position: number }>;
}

export function buildMapsSearchUrl(lead: ProspectingLead): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    [lead.name, lead.city, lead.state].filter(Boolean).join(', ')
  )}`;
}

export function buildLinkedInSearchUrl(lead: ProspectingLead): string {
  return `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(
    `${lead.name} proprietário sócio gerente comercial operações`
  )}`;
}

export function buildCnpjTodaySearchUrl(term?: string): string {
  if (!term) return 'https://cnpj.today/pesquisar';
  return `https://cnpj.today/pesquisar?q=${encodeURIComponent(term)}`;
}

export function buildOverpassTurboUrl(query?: string | null): string {
  if (!query) return 'https://overpass-turbo.eu/';
  return `https://overpass-turbo.eu/?Q=${encodeURIComponent(query)}`;
}

export const PROVIDER_DISPLAY_NAMES: Record<string, string> = {
  auto: 'Automático',
  openstreetmap: 'WooChat Instantâneo (OSM)',
  gosom: 'WooChat Turbo',
  scraper_kit: 'WooChat Deep Search',
  serper: 'WooChat Cloud',
  google_places: 'WooChat Cloud Places',
  minhareceita: 'Receita Federal (Minha Receita)',
  opencnpj: 'Receita Federal (OpenCNPJ)',
  brasilapi: 'Receita Federal (BrasilAPI)',
  cnpja: 'CNPJá',
  cnpjws: 'CNPJ.ws',
  receitaws: 'ReceitaWS',
  cnpjtoday: 'CNPJ.Today',
  casadosdados: 'Casa dos Dados v5',
  pg_local: 'PostgreSQL Local (Receita)',
  'cnpj-data-pipeline': 'PostgreSQL Local (Receita)',
  cache: 'Cache Local (Receita)',
  radar_receita_federal: 'Receita Federal',
};

export function exportRowsToCsv(filename: string, headers: string[], rows: Array<Array<string | number | undefined>>) {
  const escape = (val: string | number | undefined) => {
    const str = String(val ?? '');
    if (/[";\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const lines = [
    headers.map(escape).join(';'),
    ...rows.map((row) => row.map(escape).join(';')),
  ];

  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
