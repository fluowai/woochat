'use client';

import { FormEvent, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Plus, Loader2 } from 'lucide-react';
import { useParams } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ModuleGate } from '@/components/layout/module-gate';
import { getVerticalModule, type VerticalModuleDefinition } from '@/lib/verticals/catalog';

type RecordRow = { id: string; title: string; data: Record<string, string> };

function VerticalModuleContent({ activeModule }: { activeModule: VerticalModuleDefinition }) {
  const moduleSlug = activeModule.slug;
  const [records, setRecords] = useState<RecordRow[]>([]);
  const [title, setTitle] = useState('');
  const [data, setData] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    void fetch(`/api/verticals/${moduleSlug}/records`)
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error);
        setRecords(body.records ?? []);
      })
      .catch((reason: unknown) =>
        setError(reason instanceof Error ? reason.message : 'Falha ao carregar registros.')
      )
      .finally(() => setLoading(false));
  }, [moduleSlug]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      const response = await fetch(`/api/verticals/${activeModule.slug}/records`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ title, data }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error);
      setRecords((current) => [body.record, ...current]);
      setTitle('');
      setData({});
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Não foi possível salvar.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <Link href="/modules" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Módulos
      </Link>
      <div>
        <h1 className="text-2xl font-bold">{activeModule.name}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{activeModule.description}</p>
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <Card>
          <CardHeader>
            <CardTitle>
              {activeModule.recordLabel[0].toUpperCase() + activeModule.recordLabel.slice(1)}s cadastrados
            </CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <Loader2 className="size-5 animate-spin text-muted-foreground" />
            ) : records.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Nenhum registro ainda. Use o formulário ao lado para começar.
              </p>
            ) : (
              <div className="divide-y">
                {records.map((record) => (
                  <div className="py-3 first:pt-0" key={record.id}>
                    <p className="font-medium">{record.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {Object.values(record.data ?? {}).filter(Boolean).join(' · ') || 'Sem detalhes adicionais'}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Plus className="size-4" /> Novo {activeModule.recordLabel}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form className="space-y-4" onSubmit={submit}>
              <div className="space-y-2">
                <Label htmlFor="record-title">Nome ou identificação</Label>
                <Input
                  id="record-title"
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  placeholder={
                    activeModule.recordLabel === 'imóvel'
                      ? 'Ex.: Apartamento Vila Mariana'
                      : `Nome do ${activeModule.recordLabel}`
                  }
                  required
                />
              </div>
              {activeModule.fields.map((field) => (
                <div className="space-y-2" key={field.key}>
                  <Label htmlFor={field.key}>{field.label}</Label>
                  <Input
                    id={field.key}
                    value={data[field.key] ?? ''}
                    onChange={(event) =>
                      setData((current) => ({ ...current, [field.key]: event.target.value }))
                    }
                    placeholder={field.placeholder}
                  />
                </div>
              ))}
              {error && <p className="text-sm text-destructive">{error}</p>}
              <Button className="w-full" disabled={saving}>
                {saving && <Loader2 className="mr-2 size-4 animate-spin" />}
                Cadastrar
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default function VerticalModulePage() {
  const params = useParams<{ module: string }>();
  const verticalModule = getVerticalModule(params.module);

  if (!verticalModule) {
    return (
      <div className="py-16 text-center">
        <h1 className="text-xl font-semibold">Módulo não encontrado</h1>
        <Link className="mt-3 inline-block text-sm text-primary" href="/modules">
          Voltar para módulos
        </Link>
      </div>
    );
  }

  return (
    <ModuleGate
      moduleCode={verticalModule.code}
      title={verticalModule.name}
      description={verticalModule.description}
    >
      <VerticalModuleContent activeModule={verticalModule} />
    </ModuleGate>
  );
}
