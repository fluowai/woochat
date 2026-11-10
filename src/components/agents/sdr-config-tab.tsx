'use client';

import { useState, useEffect } from 'react';
import {
  Bot,
  Calendar,
  Plus,
  Trash2,
  Save,
  Loader2,
  ShieldCheck,
  MessageSquare,
  Send,
  Sparkles,
  CheckCircle2,
  Clock,
  ExternalLink,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

interface ObjectionRule {
  objection: string;
  response: string;
}

interface SdrQualificationItem {
  id: string;
  bant_score: number;
  budget_status: string;
  authority_status: string;
  need_summary: string;
  timeline_status: string;
  stage: string;
  contacts?: { name: string; phone: string };
  prospecting_leads?: { name: string; trade_name: string };
}

interface MeetingItem {
  id: string;
  title: string;
  scheduled_start: string;
  scheduled_end: string;
  meeting_url?: string;
  provider: string;
  status: string;
  contacts?: { name: string; phone: string };
  prospecting_leads?: { name: string; trade_name: string };
}

export function SdrConfigTab() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // SDR Config
  const [isActive, setIsActive] = useState(false);
  const [agentName, setAgentName] = useState('Sofia SDR');
  const [companyPitch, setCompanyPitch] = useState('');
  const [minBantScore, setMinBantScore] = useState(70);
  const [bookingUrl, setBookingUrl] = useState('');
  const [objections, setObjections] = useState<ObjectionRule[]>([]);
  const [qualifications, setQualifications] = useState<SdrQualificationItem[]>([]);

  // Simulator State
  const [simInput, setSimInput] = useState('Olá, vi o contato de vocês. Sou diretor de operações e precisamos melhorar nossas vendas já este mês.');
  const [simLoading, setSimLoading] = useState(false);
  const [simResult, setSimResult] = useState<any>(null);

  // Meetings State
  const [meetings, setMeetings] = useState<MeetingItem[]>([]);
  const [newMeetingTitle, setNewMeetingTitle] = useState('');
  const [newMeetingDate, setNewMeetingDate] = useState('');
  const [newMeetingUrl, setNewMeetingUrl] = useState('');
  const [bookingLoading, setBookingLoading] = useState(false);

  useEffect(() => {
    loadData();
  }, []);

  async function loadData() {
    setLoading(true);
    try {
      const [sdrRes, calRes] = await Promise.all([
        fetch('/api/ai/sdr/config'),
        fetch('/api/calendar/book'),
      ]);

      if (sdrRes.ok) {
        const d = await sdrRes.json();
        if (d.config) {
          setIsActive(Boolean(d.config.is_active));
          setAgentName(d.config.agent_name || 'Sofia SDR');
          setCompanyPitch(d.config.company_pitch || '');
          setMinBantScore(d.config.handoff_rules?.min_bant_score ?? 70);
          setBookingUrl(d.config.handoff_rules?.booking_url || '');
          setObjections(d.config.objection_playbook || []);
        }
        setQualifications(d.qualifications || []);
      }

      if (calRes.ok) {
        const c = await calRes.json();
        setMeetings(c.meetings || []);
      }
    } catch {
      toast.error('Erro ao carregar configurações SDR');
    } finally {
      setLoading(false);
    }
  }

  async function handleSaveConfig() {
    setSaving(true);
    try {
      const res = await fetch('/api/ai/sdr/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          is_active: isActive,
          agent_name: agentName,
          company_pitch: companyPitch,
          objection_playbook: objections,
          handoff_rules: {
            min_bant_score: Number(minBantScore),
            auto_offer_meeting: true,
            booking_url: bookingUrl,
          },
        }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Erro ao salvar configuração');
      }

      toast.success('Configuração do Agente SDR salva!');
    } catch (err: any) {
      toast.error(err.message || 'Falha ao salvar');
    } finally {
      setSaving(false);
    }
  }

  async function handleSimulate() {
    if (!simInput.trim()) return;
    setSimLoading(true);
    try {
      const res = await fetch('/api/ai/sdr/evaluate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: [{ role: 'user', content: simInput }],
          persist: false,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setSimResult(data.assessment);
    } catch (err: any) {
      toast.error(err.message || 'Erro ao simular SDR');
    } finally {
      setSimLoading(false);
    }
  }

  async function handleBookMeeting(e: React.FormEvent) {
    e.preventDefault();
    if (!newMeetingTitle.trim() || !newMeetingDate) {
      toast.error('Informe título e data/hora de início.');
      return;
    }

    setBookingLoading(true);
    try {
      const start = new Date(newMeetingDate);
      const end = new Date(start.getTime() + 30 * 60 * 1000); // 30 min duration

      const res = await fetch('/api/calendar/book', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: newMeetingTitle,
          scheduledStart: start.toISOString(),
          scheduledEnd: end.toISOString(),
          meetingUrl: newMeetingUrl || bookingUrl,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao agendar');

      toast.success('Reunião agendada com sucesso!');
      setNewMeetingTitle('');
      setNewMeetingDate('');
      loadData();
    } catch (err: any) {
      toast.error(err.message || 'Erro no agendamento');
    } finally {
      setBookingLoading(false);
    }
  }

  if (loading) {
    return (
      <div className="p-12 flex justify-center text-muted-foreground">
        <Loader2 className="w-6 h-6 animate-spin mr-2" /> Carregando módulo SDR...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Cols: Playbook & Config */}
        <div className="lg:col-span-2 space-y-6">
          <div className="p-5 rounded-xl border bg-card space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold flex items-center gap-2">
                <Bot className="w-5 h-5 text-primary" /> Playbook do Agente SDR (BANT)
              </h3>
              <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="rounded border-border text-primary focus:ring-primary"
                />
                <span>Agente SDR Ativo</span>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <Label>Nome do Agente SDR</Label>
                <Input value={agentName} onChange={(e) => setAgentName(e.target.value)} />
              </div>
              <div>
                <Label>Nota Mínima BANT para Handoff (0-100)</Label>
                <Input
                  type="number"
                  min={20}
                  max={100}
                  value={minBantScore}
                  onChange={(e) => setMinBantScore(Number(e.target.value))}
                />
              </div>
            </div>

            <div>
              <Label>Proposta de Valor / Pitch da Empresa</Label>
              <textarea
                value={companyPitch}
                onChange={(e) => setCompanyPitch(e.target.value)}
                rows={3}
                placeholder="Ex: Ajudamos empresas B2B a escalar suas vendas outbound integrando WhatsApp oficial, prospecção CNPJ e qualificação por IA..."
                className="w-full text-sm rounded-lg border bg-background p-3 mt-1 focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>

            <div>
              <Label>Link de Agendamento (Cal.com / Google Calendar / Calendly)</Label>
              <Input
                value={bookingUrl}
                onChange={(e) => setBookingUrl(e.target.value)}
                placeholder="https://cal.com/sua-empresa/reuniao-descoberta"
              />
            </div>

            {/* Objection Playbook */}
            <div className="space-y-3 pt-2">
              <div className="flex items-center justify-between">
                <Label>Contorno de Objeções Comerciais</Label>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setObjections([...objections, { objection: '', response: '' }])}
                  className="h-7 text-xs"
                >
                  <Plus className="w-3.5 h-3.5 mr-1" /> Adicionar Objeção
                </Button>
              </div>

              <div className="space-y-2">
                {objections.map((obj, idx) => (
                  <div key={idx} className="p-3 rounded-lg border bg-muted/20 flex flex-col sm:flex-row gap-2 items-start">
                    <Input
                      value={obj.objection}
                      onChange={(e) => {
                        const copy = [...objections];
                        copy[idx].objection = e.target.value;
                        setObjections(copy);
                      }}
                      placeholder="Objeção (ex: Está caro)"
                      className="sm:w-1/3 text-xs"
                    />
                    <Input
                      value={obj.response}
                      onChange={(e) => {
                        const copy = [...objections];
                        copy[idx].response = e.target.value;
                        setObjections(copy);
                      }}
                      placeholder="Resposta recomendada do SDR..."
                      className="flex-1 text-xs"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => setObjections(objections.filter((_, i) => i !== idx))}
                      className="h-9 w-9 text-muted-foreground hover:text-destructive shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <Button onClick={handleSaveConfig} disabled={saving}>
                {saving ? <Loader2 className="w-4 h-4 animate-spin mr-1.5" /> : <Save className="w-4 h-4 mr-1.5" />}
                Salvar Playbook SDR
              </Button>
            </div>
          </div>

          {/* Meetings / Calendar Section */}
          <div className="p-5 rounded-xl border bg-card space-y-4">
            <h3 className="text-base font-semibold flex items-center gap-2">
              <Calendar className="w-5 h-5 text-primary" /> Reuniões Agendadas & Calendário
            </h3>

            <form onSubmit={handleBookMeeting} className="grid grid-cols-1 sm:grid-cols-4 gap-2 p-3 rounded-lg bg-muted/20 border">
              <Input
                value={newMeetingTitle}
                onChange={(e) => setNewMeetingTitle(e.target.value)}
                placeholder="Título (ex: Demo Cliente X)"
                className="text-xs sm:col-span-2"
              />
              <Input
                type="datetime-local"
                value={newMeetingDate}
                onChange={(e) => setNewMeetingDate(e.target.value)}
                className="text-xs"
              />
              <Button type="submit" size="sm" disabled={bookingLoading} className="text-xs">
                {bookingLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin mr-1" /> : <Plus className="w-3.5 h-3.5 mr-1" />}
                Agendar (30m)
              </Button>
            </form>

            {meetings.length === 0 ? (
              <p className="text-xs text-muted-foreground text-center py-6">
                Nenhuma reunião agendada no momento.
              </p>
            ) : (
              <div className="space-y-2">
                {meetings.map((m) => (
                  <div key={m.id} className="p-3 rounded-lg border flex items-center justify-between text-xs">
                    <div>
                      <div className="font-semibold text-foreground">{m.title}</div>
                      <div className="text-muted-foreground flex items-center gap-2 mt-0.5">
                        <Clock className="w-3 h-3" />
                        {new Date(m.scheduled_start).toLocaleString('pt-BR')} • Provedor: <span className="uppercase font-medium">{m.provider}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {m.meeting_url && (
                        <a
                          href={m.meeting_url}
                          target="_blank"
                          rel="noreferrer"
                          className="text-primary hover:underline flex items-center gap-1"
                        >
                          Link <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                      <span className="px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-600 font-semibold uppercase text-[10px]">
                        {m.status}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Col: BANT Simulator */}
        <div className="space-y-6">
          <div className="p-5 rounded-xl border bg-card space-y-4">
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-primary" /> Simulador de Qualificação BANT
            </h3>
            <p className="text-xs text-muted-foreground">
              Teste como o Agente SDR avalia o nível BANT (Budget, Authority, Need, Timeline) e gera respostas.
            </p>

            <textarea
              value={simInput}
              onChange={(e) => setSimInput(e.target.value)}
              rows={3}
              className="w-full text-xs rounded-lg border bg-background p-2.5 focus:outline-none focus:ring-1 focus:ring-primary"
              placeholder="Simule uma mensagem do cliente..."
            />

            <Button onClick={handleSimulate} disabled={simLoading} size="sm" className="w-full text-xs">
              {simLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" /> : <Send className="w-3.5 h-3.5 mr-1.5" />}
              Avaliar Turno SDR
            </Button>

            {simResult && (
              <div className="p-3.5 rounded-lg border bg-muted/30 space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">BANT Score:</span>
                  <span className={`font-bold px-2 py-0.5 rounded ${
                    simResult.bant_score >= 70
                      ? 'bg-emerald-500/15 text-emerald-600'
                      : 'bg-amber-500/15 text-amber-600'
                  }`}>
                    {simResult.bant_score} / 100
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <div className="p-2 rounded bg-background border">
                    <span className="text-muted-foreground block">Budget</span>
                    <strong className="uppercase">{simResult.budget_status}</strong>
                  </div>
                  <div className="p-2 rounded bg-background border">
                    <span className="text-muted-foreground block">Authority</span>
                    <strong className="uppercase">{simResult.authority_status}</strong>
                  </div>
                  <div className="p-2 rounded bg-background border">
                    <span className="text-muted-foreground block">Timeline</span>
                    <strong className="uppercase">{simResult.timeline_status}</strong>
                  </div>
                  <div className="p-2 rounded bg-background border">
                    <span className="text-muted-foreground block">Handoff</span>
                    <strong className={simResult.should_handoff ? 'text-emerald-600' : ''}>
                      {simResult.should_handoff ? 'SIM (Pronto)' : 'Qualificando'}
                    </strong>
                  </div>
                </div>

                <div>
                  <span className="font-semibold block mb-1">Resposta do Agente SDR:</span>
                  <div className="p-2.5 rounded bg-background border text-foreground italic">
                    "{simResult.reply_text}"
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="p-5 rounded-xl border bg-card space-y-3">
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-primary" /> Últimas Qualificações BANT
            </h3>
            {qualifications.length === 0 ? (
              <p className="text-xs text-muted-foreground">Nenhuma conversa qualificada pelo SDR ainda.</p>
            ) : (
              <div className="space-y-2">
                {qualifications.slice(0, 5).map((q) => (
                  <div key={q.id} className="p-2.5 rounded-lg border text-xs flex items-center justify-between">
                    <div>
                      <div className="font-semibold">
                        {q.contacts?.name || q.prospecting_leads?.name || 'Lead'}
                      </div>
                      <div className="text-[11px] text-muted-foreground line-clamp-1">{q.need_summary}</div>
                    </div>
                    <span className="font-bold text-primary">{q.bant_score} pts</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
