'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';

type Instance = {
  id: string;
  name: string;
  sessionId: string;
  connectedPhone?: string | null;
  waba_id?: string | null;
  status?: string;
  last_error?: string | null;
  qrCode?: string | null;
  me?: { id?: string; pushName?: string } | null;
};

const statusLabel = (status?: string) => {
  const value = String(status || '').toUpperCase();
  return value.includes('SCAN')
    ? 'Aguardando QR Code'
    : value.includes('WORKING') ||
        value.includes('CONNECTED') ||
        value.includes('ONLINE')
      ? 'Conectado'
      : value.includes('STARTING')
        ? 'Iniciando'
        : 'Desconectado';
};

const statusTone = (status?: string) =>
  statusLabel(status) === 'Conectado'
    ? 'text-emerald-600'
    : statusLabel(status) === 'Aguardando QR Code'
      ? 'text-amber-600'
      : 'text-muted-foreground';

export default function ChannelsPage() {
  const [instances, setInstances] = useState<Instance[]>([]);
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    const response = await fetch('/api/whatsapp/instances', {
      cache: 'no-store',
    });
    const data = await response.json().catch(() => ({}));
    setInstances(Array.isArray(data.instances) ? data.instances : []);
    if (!response.ok) {
      setError(data.error || 'Não foi possível consultar as instâncias.');
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    const needsPolling = instances.some((inst) => {
      const label = statusLabel(inst.status);
      return label === 'Iniciando' || label === 'Aguardando QR Code';
    });
    if (!needsPolling) return;
    const timer = window.setInterval(() => {
      void refresh();
    }, 4000);
    return () => window.clearInterval(timer);
  }, [instances, refresh]);

  async function create(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError('');
    try {
      const response = await fetch('/api/whatsapp/instances', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.error || 'Não foi possível criar a instância.');
      }
      setName('');
      await refresh();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível criar a instância.'
      );
    } finally {
      setLoading(false);
    }
  }

  async function action(
    instance: Instance,
    actionName: 'reconnect' | 'disconnect' | 'delete'
  ) {
    if (
      actionName === 'delete' &&
      !window.confirm(
        `Excluir a instância “${instance.name}”? Esta ação não pode ser desfeita.`
      )
    ) {
      return;
    }
    setLoading(true);
    setError('');
    try {
      const response =
        actionName === 'delete'
          ? await fetch(
              `/api/whatsapp/instances?id=${encodeURIComponent(instance.id)}`,
              { method: 'DELETE' }
            )
          : await fetch('/api/whatsapp/instances', {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ id: instance.id, action: actionName }),
            });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(
          data.error || 'Não foi possível atualizar a instância.'
        );
      }
      await refresh();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível atualizar a instância.'
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6 p-6">
      <div>
        <h1 className="text-2xl font-semibold">Canais</h1>
        <p className="text-muted-foreground mt-1 text-sm">
          Crie e gerencie as conexões WhatsApp do seu plano. Cada instância
          possui sessão WAHA isolada e nome próprio.
        </p>
      </div>
      <form onSubmit={create} className="flex max-w-xl gap-2">
        <Input
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Nome da instância (ex: Comercial 01)"
          maxLength={80}
          required
          aria-label="Nome da instância"
        />
        <Button type="submit" disabled={loading}>
          {loading ? 'Criando…' : 'Nova instância'}
        </Button>
      </form>
      {error && (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      )}
      {!instances.length ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            Nenhuma instância criada. Informe um nome acima para começar.
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {instances.map((instance) => (
            <Card key={instance.id}>
              <CardHeader>
                <CardTitle className="flex items-center justify-between gap-3">
                  <span className="truncate">{instance.name}</span>
                  <span
                    className={`text-xs font-medium ${statusTone(instance.status)}`}
                  >
                    {statusLabel(instance.status)}
                  </span>
                </CardTitle>
                <p className="text-muted-foreground truncate font-mono text-xs">
                  Sessão: {instance.sessionId}
                </p>
              </CardHeader>
              <CardContent className="space-y-4">
                {instance.qrCode ? (
                  <img
                    src={instance.qrCode}
                    alt={`QR Code para conectar ${instance.name}`}
                    className="mx-auto size-56 rounded border p-2"
                  />
                ) : (
                  <div className="flex h-56 flex-col items-center justify-center rounded border border-dashed px-4 text-center text-sm text-muted-foreground">
                    <span>
                      {statusLabel(instance.status) === 'Conectado'
                        ? 'WhatsApp conectado'
                        : 'QR Code indisponível'}
                    </span>
                    {(instance.connectedPhone ||
                      instance.waba_id ||
                      instance.me?.id) && (
                      <span className="mt-1 text-xs font-medium text-emerald-600">
                        {instance.me?.pushName
                          ? `${instance.me.pushName} (+${instance.connectedPhone || instance.waba_id || instance.me?.id?.split('@')[0]})`
                          : `+${instance.connectedPhone || instance.waba_id || instance.me?.id?.split('@')[0]}`}
                      </span>
                    )}
                  </div>
                )}
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    onClick={() => void action(instance, 'reconnect')}
                    disabled={loading}
                  >
                    Reconectar
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => void action(instance, 'disconnect')}
                    disabled={loading}
                  >
                    Desconectar
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={() => void action(instance, 'delete')}
                    disabled={loading}
                  >
                    Excluir
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => void refresh()}
                    disabled={loading}
                  >
                    Atualizar
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
