'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { toast } from 'sonner';

export function VoiceboxSettings() {
  const [config, setConfig] = useState({ enabled: false, default_voice_id: 'woochat-consultant-pt', default_speed: 1, fallback_to_text: true, max_chars: 1200 });
  const [saving, setSaving] = useState(false);
  const [profiles, setProfiles] = useState<Array<{ id: string; name: string; status: string }>>([]);
  const [channels, setChannels] = useState<Array<{ id: string; name: string; voice?: { profile_id: string | null; enabled: boolean; reply_mode: string } | null }>>([]);
  const [profileName, setProfileName] = useState('Minha voz');
  const [audio, setAudio] = useState<File | null>(null);
  const [consent, setConsent] = useState(false);
  const [uploading, setUploading] = useState(false);
  async function loadVoiceAssets() { const [p, c] = await Promise.all([fetch('/api/voice/profiles'), fetch('/api/voice/channels')]); const pd = await p.json(); const cd = await c.json(); setProfiles(pd.profiles ?? []); setChannels(cd.channels ?? []); }
  useEffect(() => { fetch('/api/voice/config').then((r) => r.json()).then((d) => d.config && setConfig(d.config)).catch(() => {}); loadVoiceAssets().catch(() => {}); }, []);
  async function uploadProfile() { if (!audio || !consent) return; setUploading(true); try { const body = new FormData(); body.append('audio', audio); body.append('name', profileName); body.append('consent', 'true'); const res = await fetch('/api/voice/profiles', { method: 'POST', body }); if (!res.ok) throw new Error((await res.json()).error || 'Falha ao cadastrar voz.'); toast.success('Voz cadastrada.'); setAudio(null); setConsent(false); await loadVoiceAssets(); } catch (e) { toast.error(e instanceof Error ? e.message : 'Falha ao cadastrar voz.'); } finally { setUploading(false); } }
  async function saveChannel(channelId: string, value: string) { const res = await fetch('/api/voice/channels', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ channel_id: channelId, profile_id: value || null, enabled: Boolean(value) }) }); if (!res.ok) toast.error('Não foi possível vincular o canal.'); else await loadVoiceAssets(); }
  async function save() {
    setSaving(true);
    try {
      const res = await fetch('/api/voice/config', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(config) });
      if (!res.ok) throw new Error('Não foi possível salvar a configuração de voz.');
      toast.success('Voz WooChat configurada.');
    } catch (error) { toast.error(error instanceof Error ? error.message : 'Erro ao salvar.'); }
    finally { setSaving(false); }
  }
  return <div className="rounded-xl border bg-card p-5 space-y-5">
    <div><h2 className="text-lg font-semibold">Voz WooChat</h2><p className="text-sm text-muted-foreground">Respostas em português do Brasil usando o Voicebox no backend.</p></div>
    <div className="flex items-center justify-between rounded-lg border p-3"><div><Label>Ativar Voicebox</Label><p className="text-xs text-muted-foreground">Permite agentes configurados responderem com áudio.</p></div><Switch checked={config.enabled} onCheckedChange={(enabled) => setConfig({ ...config, enabled })} /></div>
    <div className="grid gap-4 sm:grid-cols-2"><div><Label>Perfil de voz padrão</Label><Input value={config.default_voice_id} onChange={(e) => setConfig({ ...config, default_voice_id: e.target.value })} className="mt-1" /></div><div><Label>Velocidade</Label><Input type="number" min="0.5" max="2" step="0.05" value={config.default_speed} onChange={(e) => setConfig({ ...config, default_speed: Number(e.target.value) })} className="mt-1" /></div></div>
    <div><Label>Limite de caracteres por áudio</Label><Input type="number" min="100" max="5000" value={config.max_chars} onChange={(e) => setConfig({ ...config, max_chars: Number(e.target.value) })} className="mt-1 max-w-xs" /></div>
    <div className="flex items-center justify-between"><Label>Voltar para texto se o Voicebox falhar</Label><Switch checked={config.fallback_to_text} onCheckedChange={(fallback_to_text) => setConfig({ ...config, fallback_to_text })} /></div>
    <Button onClick={save} disabled={saving}>{saving ? 'Salvando…' : 'Salvar configuração'}</Button>
    <div className="space-y-3 border-t pt-5"><div><h3 className="font-semibold">Voz própria / clonada</h3><p className="text-xs text-muted-foreground">Use somente uma gravação sua ou com autorização documentada.</p></div><div className="grid gap-3 sm:grid-cols-2"><Input value={profileName} onChange={(e) => setProfileName(e.target.value)} placeholder="Nome da voz" /><Input type="file" accept="audio/*" onChange={(e) => setAudio(e.target.files?.[0] ?? null)} /></div><label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} /> Confirmo que tenho direitos e autorização para clonar e usar esta voz.</label><Button variant="outline" onClick={uploadProfile} disabled={!audio || !consent || uploading}>{uploading ? 'Processando…' : 'Adicionar voz'}</Button>{profiles.length > 0 && <p className="text-xs text-muted-foreground">{profiles.length} voz(es) disponível(is).</p>}</div>
    <div className="space-y-3 border-t pt-5"><div><h3 className="font-semibold">Canais que usarão voz</h3><p className="text-xs text-muted-foreground">Defina a voz por número conectado.</p></div>{channels.length === 0 ? <p className="text-sm text-muted-foreground">Nenhum canal WhatsApp cadastrado.</p> : channels.map((channel) => <div key={channel.id} className="flex items-center justify-between gap-3 rounded-lg border p-3"><span className="text-sm">{channel.name}</span><select className="rounded-md border bg-background px-2 py-1 text-sm" value={channel.voice?.profile_id ?? ''} onChange={(e) => saveChannel(channel.id, e.target.value)}><option value="">Desativado</option>{profiles.map((profile) => <option key={profile.id} value={profile.id}>{profile.name}</option>)}<option value="woochat-consultant-pt">Voz padrão WooChat</option></select></div>)}</div>
  </div>;
}
