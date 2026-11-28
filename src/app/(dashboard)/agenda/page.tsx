'use client';

import { useEffect, useState } from 'react';
import { CalendarDays, Check, Sparkles } from 'lucide-react';

type Draft = {
  services: Array<Record<string, unknown>>;
  staff: Array<Record<string, unknown>>;
  availability: Array<Record<string, unknown>>;
  explanation?: string;
};
const weekdays = [
  'Domingo',
  'Segunda',
  'Terça',
  'Quarta',
  'Quinta',
  'Sexta',
  'Sábado',
];

export default function AgendaPage() {
  const [prompt, setPrompt] = useState('');
  const [draft, setDraft] = useState<Draft>({
    services: [],
    staff: [],
    availability: [],
  });
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    fetch('/api/scheduling/config')
      .then((r) => r.json())
      .then((data) => {
        if (!data.error)
          setDraft({
            services: data.services ?? [],
            staff: data.staff ?? [],
            availability: data.availability ?? [],
          });
      });
  }, []);
  async function generate() {
    setLoading(true);
    setMessage('');
    const response = await fetch('/api/scheduling/ai-draft', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt }),
    });
    const data = await response.json();
    setLoading(false);
    if (data.draft) setDraft(data.draft);
    else setMessage(data.error || 'Não foi possível gerar o rascunho.');
  }
  async function save() {
    setLoading(true);
    const response = await fetch('/api/scheduling/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(draft),
    });
    const data = await response.json();
    setLoading(false);
    setMessage(data.error || 'Agenda salva com sucesso.');
  }
  const setService = (key: string, value: string) =>
    setDraft((d) => ({
      ...d,
      services: [
        {
          ...(d.services[0] ?? {}),
          [key]:
            key === 'duration_minutes' || key === 'price'
              ? Number(value)
              : value,
        },
      ],
    }));
  const setStaff = (value: string) =>
    setDraft((d) => ({
      ...d,
      staff: [{ ...(d.staff[0] ?? {}), name: value }],
    }));
  return (
    <main className="mx-auto max-w-6xl space-y-6 p-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-primary text-sm font-medium">Operação</p>
          <h1 className="text-3xl font-semibold tracking-tight">
            Agenda nativa
          </h1>
          <p className="text-muted-foreground mt-1">
            Configure serviços, profissionais, preços e horários para qualquer
            nicho.
          </p>
        </div>
        <CalendarDays className="text-primary mt-2 h-8 w-8" />
      </div>
      <section className="border-primary/20 bg-primary/5 rounded-2xl border p-5">
        <div className="flex items-center gap-2 font-semibold">
          <Sparkles className="text-primary h-5 w-5" /> Criar agenda com IA
        </div>
        <p className="text-muted-foreground mt-1 text-sm">
          Descreva sua operação em linguagem natural e revise o rascunho antes
          de salvar.
        </p>
        <div className="mt-4 flex flex-col gap-3 md:flex-row">
          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Ex.: Tenho uma clínica com Ana e João. Ofereço avaliação de 60 minutos por R$ 180, de segunda a sexta, das 8h às 18h."
            className="bg-background ring-primary min-h-24 flex-1 rounded-xl border p-3 text-sm outline-none focus:ring-2"
          />
          <button
            onClick={generate}
            disabled={loading || prompt.length < 10}
            className="bg-primary text-primary-foreground rounded-xl px-5 py-3 font-medium disabled:opacity-50"
          >
            {loading ? 'Gerando…' : 'Gerar rascunho'}
          </button>
        </div>
      </section>
      {draft.explanation && (
        <p className="bg-muted/40 rounded-xl border p-3 text-sm">
          {draft.explanation}
        </p>
      )}
      <section className="grid gap-5 lg:grid-cols-3">
        <div className="rounded-2xl border p-5">
          <h2 className="font-semibold">Serviço</h2>
          <label className="mt-4 block text-sm">
            Nome
            <input
              value={String(draft.services[0]?.name ?? '')}
              onChange={(e) => setService('name', e.target.value)}
              className="bg-background mt-1 w-full rounded-lg border p-2"
            />
          </label>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <label className="text-sm">
              Duração (min)
              <input
                type="number"
                value={Number(draft.services[0]?.duration_minutes ?? 60)}
                onChange={(e) => setService('duration_minutes', e.target.value)}
                className="bg-background mt-1 w-full rounded-lg border p-2"
              />
            </label>
            <label className="text-sm">
              Preço
              <input
                type="number"
                value={Number(draft.services[0]?.price ?? 0)}
                onChange={(e) => setService('price', e.target.value)}
                className="bg-background mt-1 w-full rounded-lg border p-2"
              />
            </label>
          </div>
        </div>
        <div className="rounded-2xl border p-5">
          <h2 className="font-semibold">Profissional</h2>
          <label className="mt-4 block text-sm">
            Nome
            <input
              value={String(draft.staff[0]?.name ?? '')}
              onChange={(e) => setStaff(e.target.value)}
              className="bg-background mt-1 w-full rounded-lg border p-2"
            />
          </label>
          <p className="text-muted-foreground mt-3 text-xs">
            Depois você poderá adicionar outros profissionais e vincular
            serviços diferentes a cada um.
          </p>
        </div>
        <div className="rounded-2xl border p-5">
          <h2 className="font-semibold">Horários</h2>
          <div className="mt-4 space-y-2">
            {draft.availability.map((slot, index) => (
              <div
                key={`${slot.weekday}-${index}`}
                className="bg-muted/40 flex items-center justify-between rounded-lg px-3 py-2 text-sm"
              >
                <span>{weekdays[Number(slot.weekday)]}</span>
                <span>
                  {String(slot.start_time).slice(0, 5)} –{' '}
                  {String(slot.end_time).slice(0, 5)}
                </span>
              </div>
            ))}
            {!draft.availability.length && (
              <p className="text-muted-foreground text-sm">
                Gere um rascunho para preencher os horários.
              </p>
            )}
          </div>
        </div>
      </section>
      <div className="flex items-center justify-end gap-3">
        {message && (
          <span className="text-muted-foreground text-sm">{message}</span>
        )}
        <button
          onClick={save}
          disabled={loading || !draft.services.length || !draft.staff.length}
          className="bg-foreground text-background inline-flex items-center gap-2 rounded-xl px-5 py-3 font-medium disabled:opacity-50"
        >
          <Check className="h-4 w-4" /> Salvar agenda
        </button>
      </div>
    </main>
  );
}
