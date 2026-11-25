'use client';

import { useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  Loader2,
  Mail,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Send,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { EnrichedCompany } from '@/lib/prospecting/cnpj-service';
import { formatCnpjMask, formatCurrencyBRL, parseReceitaPhone } from '@/lib/prospecting/radar-presets';
import { PROVIDER_DISPLAY_NAMES } from './types';

interface CnpjLookupTabProps {
  cnpjInput: string;
  setCnpjInput: (v: string) => void;
  cnpjProvider: string;
  setCnpjProvider: (v: string) => void;
  cnpjLoading: boolean;
  cnpjResult: EnrichedCompany | null;
  forceRefresh: boolean;
  setForceRefresh: (v: boolean) => void;
  onSearch: (e: React.FormEvent) => void;
  onAddToLeads: (company: EnrichedCompany) => Promise<void>;
  onSendToFunnel: (company: EnrichedCompany) => void;
}

export function CnpjLookupTab({
  cnpjInput,
  setCnpjInput,
  cnpjProvider,
  setCnpjProvider,
  cnpjLoading,
  cnpjResult,
  forceRefresh,
  setForceRefresh,
  onSearch,
  onAddToLeads,
  onSendToFunnel,
}: CnpjLookupTabProps) {
  const [adding, setAdding] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleCnpjChange = (value: string) => {
    const digits = value.replace(/\D/g, '').slice(0, 14);
    if (digits.length === 14) {
      setCnpjInput(formatCnpjMask(digits));
    } else {
      setCnpjInput(value);
    }
  };

  const parsedPhone = cnpjResult?.telefone ? parseReceitaPhone(cnpjResult.telefone) : { isMobile: false };

  return (
    <div className="space-y-6">
      <div className="p-6 rounded-2xl border border-border/70 bg-card shadow-xs space-y-4">
        <div>
          <h2 className="text-base font-semibold text-foreground mb-1">
            Consulta de CNPJ, Dados Fiscais e Quadro de Sócios (QSA)
          </h2>
          <p className="text-xs text-muted-foreground">
            Consulte dados públicos reais da Receita Federal gratuitamente (Minha Receita, OpenCNPJ, BrasilAPI, CNPJá, CNPJ.ws, ReceitaWS ou PostgreSQL local) com identificação de decisores (QSA) e cache de 30 dias.
          </p>
        </div>

        <form onSubmit={onSearch} className="space-y-3">
          <div className="flex flex-col sm:flex-row gap-3 max-w-2xl">
            <Input
              placeholder="00.000.000/0001-91"
              value={cnpjInput}
              onChange={(e) => handleCnpjChange(e.target.value)}
              className="text-sm font-mono flex-1"
            />
            <select
              aria-label="Provedor CNPJ"
              value={cnpjProvider}
              onChange={(e) => setCnpjProvider(e.target.value)}
              className="rounded-md border border-input bg-background px-3 py-1.5 text-xs font-medium h-9"
            >
              <option value="auto">Automático (Cascata Gratuita)</option>
              <option value="minhareceita">Minha Receita</option>
              <option value="opencnpj">OpenCNPJ</option>
              <option value="brasilapi">BrasilAPI</option>
              <option value="cnpja">CNPJá</option>
              <option value="cnpjws">CNPJ.ws (3 req/min gratuito)</option>
              <option value="receitaws">ReceitaWS</option>
              <option value="cnpjtoday">CNPJ.Today</option>
              <option value="pg_local">PostgreSQL Local (Receita)</option>
            </select>
            <Button type="submit" disabled={cnpjLoading} className="bg-primary text-primary-foreground shrink-0">
              {cnpjLoading ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : <Search className="h-4 w-4 mr-1" />}
              Consultar
            </Button>
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-muted-foreground cursor-pointer select-none">
            <input
              type="checkbox"
              checked={forceRefresh}
              onChange={(e) => setForceRefresh(e.target.checked)}
              className="rounded border-input h-3.5 w-3.5"
            />
            <RefreshCw className="h-3 w-3" />
            Ignorar cache local e buscar dados atualizados direto da Receita Federal
          </label>
        </form>
      </div>

      {cnpjResult && (
        <div className="p-6 rounded-2xl border border-border/70 bg-card space-y-6 shadow-xs">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-4 border-b border-border/50">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-mono px-2 py-0.5 rounded bg-muted text-muted-foreground inline-flex items-center gap-1.5">
                  {formatCnpjMask(cnpjResult.cnpj)}
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(formatCnpjMask(cnpjResult.cnpj)).catch(() => {});
                      setCopied(true);
                      toast.success('CNPJ copiado!');
                      setTimeout(() => setCopied(false), 2000);
                    }}
                    className="hover:text-foreground"
                    title="Copiar CNPJ"
                  >
                    {copied ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                  </button>
                </span>
                <span
                  className={`text-xs px-2 py-0.5 rounded font-semibold ${
                    cnpjResult.situacaoCadastral.toUpperCase() === 'ATIVA'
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
                  <span className="text-[10px] px-2 py-0.5 rounded bg-muted text-muted-foreground font-medium">
                    Fonte: {PROVIDER_DISPLAY_NAMES[cnpjResult.providerUsed] || cnpjResult.providerUsed}
                  </span>
                )}
              </div>
              <h3 className="text-lg font-bold text-foreground mt-1.5">{cnpjResult.razaoSocial}</h3>
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground mt-0.5">
                {cnpjResult.nomeFantasia && <span>Nome Fantasia: {cnpjResult.nomeFantasia}</span>}
                {cnpjResult.naturezaJuridica && <span>Natureza: {cnpjResult.naturezaJuridica}</span>}
                {cnpjResult.dataAbertura && <span>Abertura: {cnpjResult.dataAbertura}</span>}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Button
                variant="outline"
                disabled={adding}
                onClick={async () => {
                  setAdding(true);
                  try {
                    await onAddToLeads(cnpjResult);
                  } finally {
                    setAdding(false);
                  }
                }}
                className="text-xs"
              >
                {adding ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : <Plus className="h-4 w-4 mr-1.5" />}
                Adicionar aos Leads
              </Button>
              <Button
                onClick={() => onSendToFunnel(cnpjResult)}
                className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs"
              >
                <Send className="h-4 w-4 mr-1.5" />
                Enviar para o Funil
              </Button>
            </div>
          </div>

          {/* Company Metrics Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
            <div className="p-3 rounded-xl bg-muted/40 border border-border/40">
              <span className="text-muted-foreground block mb-0.5">Atividade Principal (CNAE):</span>
              <p className="font-semibold text-foreground">
                {cnpjResult.cnaePrincipal || '-'} {cnpjResult.cnaePrincipalDesc ? `- ${cnpjResult.cnaePrincipalDesc}` : ''}
              </p>
            </div>

            <div className="p-3 rounded-xl bg-muted/40 border border-border/40">
              <span className="text-muted-foreground block mb-0.5">Capital Social:</span>
              <p className="font-semibold text-foreground text-sm">
                {formatCurrencyBRL(cnpjResult.capitalSocial)}
              </p>
            </div>

            <div className="p-3 rounded-xl bg-muted/40 border border-border/40">
              <span className="text-muted-foreground block mb-0.5">Localização:</span>
              <p className="font-semibold text-foreground">
                {[cnpjResult.logradouro, cnpjResult.numero, cnpjResult.complemento, cnpjResult.bairro]
                  .filter(Boolean)
                  .join(', ') || '-'}
                {cnpjResult.municipio ? ` • ${cnpjResult.municipio} - ${cnpjResult.uf || ''}` : ''}
                {cnpjResult.cep ? ` (CEP: ${cnpjResult.cep})` : ''}
              </p>
            </div>

            <div className="p-3 rounded-xl bg-muted/40 border border-border/40 space-y-1">
              <span className="text-muted-foreground block">Contato Cadastral:</span>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-semibold text-foreground inline-flex items-center gap-1">
                  <Phone className="h-3 w-3 text-emerald-500" />
                  {parsedPhone.display || cnpjResult.telefone || 'Sem telefone'}
                </span>
                {parsedPhone.whatsapp && (
                  <a
                    href={`https://wa.me/${parsedPhone.whatsapp}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[11px] px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-medium hover:bg-emerald-500/25"
                  >
                    WhatsApp
                  </a>
                )}
              </div>
              {cnpjResult.email && (
                <p className="text-muted-foreground truncate inline-flex items-center gap-1 max-w-full">
                  <Mail className="h-3 w-3 shrink-0" /> {cnpjResult.email}
                </p>
              )}
            </div>
          </div>

          {/* CNAEs Secundários */}
          {cnpjResult.cnaesSecundarios && cnpjResult.cnaesSecundarios.length > 0 && (
            <div>
              <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">
                Atividades Secundárias ({cnpjResult.cnaesSecundarios.length})
              </h4>
              <div className="flex flex-wrap gap-1.5">
                {cnpjResult.cnaesSecundarios.slice(0, 12).map((sec, idx) => (
                  <span
                    key={`${sec.codigo}-${idx}`}
                    className="text-[11px] px-2 py-1 rounded-md bg-muted/60 border border-border/50 text-foreground"
                  >
                    <span className="font-mono text-muted-foreground">{sec.codigo}</span>
                    {sec.descricao ? ` — ${sec.descricao}` : ''}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Quadro Societário (QSA) */}
          <div>
            <h4 className="text-sm font-semibold text-foreground mb-3 flex items-center gap-2">
              <Users className="h-4 w-4 text-primary" /> Quadro de Sócios e Administradores (QSA)
            </h4>

            {cnpjResult.qsa.length === 0 ? (
              <p className="text-xs text-muted-foreground italic">
                Nenhum sócio listado no QSA da Receita Federal (comum em Empresário Individual / MEI).
              </p>
            ) : (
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
            )}
          </div>
        </div>
      )}
    </div>
  );
}
