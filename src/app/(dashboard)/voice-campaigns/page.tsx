'use client';

import { useEffect, useState } from 'react';

type Campaign = { id: string; name: string; status: string; campaign_type: string; dial_mode: string; created_at: string };

export default function VoiceCampaignsPage() {
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load() {
    setLoading(true);
    const response = await fetch('/api/voice-campaigns');
    const body = await response.json().catch(() => ({}));
    if (!response.ok) setError(body.error || 'Não foi possível carregar as campanhas.');
    else setCampaigns(body.campaigns || []);
    setLoading(false);
  }

  useEffect(() => { void load(); }, []);

  async function createCampaign() {
    if (!name.trim()) return;
    const response = await fetch('/api/voice-campaigns', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name }) });
    if (!response.ok) { const body = await response.json().catch(() => ({})); setError(body.error || 'Não foi possível criar a campanha.'); return; }
    setName('');
    await load();
  }

  return (
    <main className="mx-auto max-w-6xl space-y-6 p-6">
      <header>
        <p className="text-sm font-medium text-orange-600">Voice SDR</p>
        <h1 className="text-2xl font-semibold tracking-tight">Discadora IA</h1>
        <p className="mt-1 text-sm text-muted-foreground">Importe, valide e transforme mailings em conversas qualificadas e reuniões.</p>
      </header>
      <section className="rounded-xl border bg-card p-5 shadow-sm">
        <h2 className="font-semibold">Nova campanha</h2>
        <div className="mt-3 flex max-w-xl gap-2">
          <input className="min-w-0 flex-1 rounded-md border bg-background px-3 py-2 text-sm" placeholder="Nome da campanha" value={name} onChange={(event) => setName(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') void createCampaign(); }} />
          <button className="rounded-md bg-orange-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50" disabled={!name.trim()} onClick={() => void createCampaign()}>Criar</button>
        </div>
      </section>
      {error && <p className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <section className="rounded-xl border bg-card shadow-sm">
        <div className="border-b p-5"><h2 className="font-semibold">Campanhas</h2></div>
        {loading ? <p className="p-5 text-sm text-muted-foreground">Carregando…</p> : campaigns.length === 0 ? <p className="p-5 text-sm text-muted-foreground">Nenhuma campanha criada.</p> : <div className="divide-y">{campaigns.map((campaign) => <div className="flex items-center justify-between p-5" key={campaign.id}><div><p className="font-medium">{campaign.name}</p><p className="text-xs text-muted-foreground">{campaign.campaign_type} · {campaign.dial_mode}</p></div><span className="rounded-full bg-muted px-3 py-1 text-xs">{campaign.status}</span></div>)}</div>}
      </section>
    </main>
  );
}
