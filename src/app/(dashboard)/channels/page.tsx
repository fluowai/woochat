'use client';

import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

type ChannelState = { status?: string; sessionId?: string; error?: string; qrCode?: string | null };

export default function ChannelsPage() {
  const [state, setState] = useState<ChannelState>({ status: 'disconnected' });
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    const response = await fetch('/api/whatsapp/instances', { cache: 'no-store' });
    const data = await response.json().catch(() => ({}));
    setState(data);
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  async function start() {
    setLoading(true);
    try {
      const response = await fetch('/api/whatsapp/instances', { method: 'POST' });
      setState(await response.json().catch(() => ({ error: 'Resposta inválida do WAHA' })));
    } finally {
      setLoading(false);
    }
  }

  async function disconnect() {
    setLoading(true);
    try {
      await fetch('/api/whatsapp/instances', { method: 'DELETE' });
      await refresh();
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6 p-6">
      <div>
        <h1 className="text-2xl font-semibold">Canais</h1>
        <p className="text-muted-foreground mt-1 text-sm">Conecte uma sessão WhatsApp pelo WAHA.</p>
      </div>
      <Card>
        <CardHeader><CardTitle>WhatsApp WAHA</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm">Status: <span className="font-medium">{state.status || 'desconhecido'}</span></p>
          {state.error && <p className="text-destructive text-sm">{state.error}</p>}
          {state.qrCode && <img src={state.qrCode} alt="QR Code para conectar o WhatsApp" className="size-64 rounded border p-2" />}
          <div className="flex gap-2">
            <Button onClick={start} disabled={loading}>{loading ? 'Conectando…' : 'Conectar via QR Code'}</Button>
            <Button variant="outline" onClick={refresh} disabled={loading}>Atualizar</Button>
            <Button variant="destructive" onClick={disconnect} disabled={loading}>Desconectar</Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
