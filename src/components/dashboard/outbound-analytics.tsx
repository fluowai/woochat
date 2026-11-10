'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Compass,
  FastForward,
  Mail,
  Calendar,
  Sparkles,
  ArrowUpRight,
  TrendingUp,
} from 'lucide-react';

interface OutboundStats {
  prospecting: {
    total: number;
    tierA: number;
    tierB: number;
    tierC: number;
    convertedToCrm: number;
  };
  cadences: {
    totalEnrollments: number;
    active: number;
    replied: number;
    replyRate: number;
  };
  emails: {
    totalOutbound: number;
    sent: number;
  };
  meetings: {
    total: number;
    scheduled: number;
    completed: number;
  };
  sdr: {
    totalEvaluated: number;
    qualifiedBant: number;
  };
}

export function OutboundAnalyticsWidget() {
  const [stats, setStats] = useState<OutboundStats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/analytics/outbound')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setStats(d))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  if (loading || !stats) {
    return null;
  }

  return (
    <div className="rounded-xl border border-border bg-card p-5 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-base font-semibold text-foreground flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-primary" />
            Funil de Prospecção B2B, Cadências & SDR
          </h3>
          <p className="text-xs text-muted-foreground">
            Desempenho consolidado em tempo real da operação comercial outbound e qualificação com IA.
          </p>
        </div>
        <Link
          href="/prospecting"
          className="text-xs font-medium text-primary hover:underline flex items-center gap-1"
        >
          Abrir Prospecção <ArrowUpRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        {/* Leads Prospectados */}
        <div className="p-3.5 rounded-lg border bg-muted/20 space-y-1">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Leads Prospectados</span>
            <Compass className="w-4 h-4 text-primary" />
          </div>
          <div className="text-2xl font-bold text-foreground">{stats.prospecting.total}</div>
          <div className="text-[11px] text-muted-foreground">
            <span className="text-emerald-600 font-semibold">Tier A: {stats.prospecting.tierA}</span> • Tier B: {stats.prospecting.tierB}
          </div>
        </div>

        {/* Convertidos no CRM */}
        <div className="p-3.5 rounded-lg border bg-muted/20 space-y-1">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>No Funil CRM</span>
            <Sparkles className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-2xl font-bold text-foreground">{stats.prospecting.convertedToCrm}</div>
          <div className="text-[11px] text-muted-foreground">
            SDR Qualificados (BANT): <strong>{stats.sdr.qualifiedBant}</strong>
          </div>
        </div>

        {/* Cadências Multicanal */}
        <div className="p-3.5 rounded-lg border bg-muted/20 space-y-1">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Em Cadências</span>
            <FastForward className="w-4 h-4 text-blue-500" />
          </div>
          <div className="text-2xl font-bold text-foreground">{stats.cadences.active}</div>
          <div className="text-[11px] text-muted-foreground">
            Taxa de Resposta: <strong className="text-emerald-600">{stats.cadences.replyRate}%</strong> ({stats.cadences.replied} resp.)
          </div>
        </div>

        {/* E-mails Outbound */}
        <div className="p-3.5 rounded-lg border bg-muted/20 space-y-1">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>E-mails Enviados</span>
            <Mail className="w-4 h-4 text-indigo-500" />
          </div>
          <div className="text-2xl font-bold text-foreground">{stats.emails.sent}</div>
          <div className="text-[11px] text-muted-foreground">
            Total processado: {stats.emails.totalOutbound}
          </div>
        </div>

        {/* Reuniões Agendadas */}
        <div className="p-3.5 rounded-lg border bg-muted/20 space-y-1">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Reuniões</span>
            <Calendar className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-2xl font-bold text-emerald-600">{stats.meetings.scheduled}</div>
          <div className="text-[11px] text-muted-foreground">
            Realizadas: <strong>{stats.meetings.completed}</strong>
          </div>
        </div>
      </div>
    </div>
  );
}
