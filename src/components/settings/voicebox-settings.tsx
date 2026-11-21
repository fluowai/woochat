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
  useEffect(() => { fetch('/api/voice/config').then((r) => r.json()).then((d) => d.config && setConfig(d.config)).catch(() => {}); }, []);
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
  </div>;
}
