'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import {
  Sparkles,
  Building2,
  Palette,
  Database,
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
  Eye,
  ShieldCheck,
  Server,
  Plug,
  Check,
} from 'lucide-react';

import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { useBrand } from '@/components/brand/brand-provider';
import type { ResellerBranding } from '@/lib/resellers/types';
import type {
  DataSourceStorageProvider,
  MaskedDataSource,
} from '@/lib/resellers/data-source';

const THEME_PRESETS = [
  { id: 'emerald', name: 'Emerald', desc: 'Verde Moderno', color: '#059669' },
  { id: 'indigo', name: 'Indigo', desc: 'Tecnologia & SaaS', color: '#4F46E5' },
  { id: 'violet', name: 'Violet', desc: 'Inovação & IA', color: '#7C3AED' },
  {
    id: 'wootech',
    name: 'Orange',
    desc: 'Energia & Conversão',
    color: '#FF6600',
  },
  { id: 'sky', name: 'Sky', desc: 'Clean & Corporativo', color: '#0284C7' },
  { id: 'slate', name: 'Slate', desc: 'Minimalista Neutro', color: '#475569' },
  { id: 'rose', name: 'Rose', desc: 'Vibrante & Moderno', color: '#E11D48' },
];

export default function ResellerOnboardingPage() {
  const router = useRouter();
  const brandContext = useBrand();

  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testingInfra, setTestingInfra] = useState(false);
  const [infraStatus, setInfraStatus] = useState<{
    supabase?: string;
    minio?: string;
  }>({});

  // Step 1: Branding
  const [brandName, setBrandName] = useState('');
  const [brandShort, setBrandShort] = useState('');
  const [tagline, setTagline] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [faviconUrl, setFaviconUrl] = useState('');
  const [domain, setDomain] = useState('');
  const [domainStatus, setDomainStatus] = useState<'pending' | 'active' | 'failed' | null>(null);

  // Step 2: Theme
  const [primaryColor, setPrimaryColor] = useState('#059669');
  const [themePreset, setThemePreset] = useState('emerald');

  // Step 3: Infra (Isolated Supabase & MinIO)
  const [supabaseUrl, setSupabaseUrl] = useState('');
  const [anonKey, setAnonKey] = useState('');
  const [serviceKey, setServiceKey] = useState('');
  const [storageProvider, setStorageProvider] =
    useState<DataSourceStorageProvider>('supabase');
  const [endpoint, setEndpoint] = useState('');
  const [region, setRegion] = useState('');
  const [bucket, setBucket] = useState('');
  const [accessKeyId, setAccessKeyId] = useState('');
  const [secretAccessKey, setSecretAccessKey] = useState('');
  const [existingDataSource, setExistingDataSource] =
    useState<MaskedDataSource | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadInitial() {
      try {
        // Load existing branding
        const brandingRes = await fetch('/api/reseller/branding', {
          cache: 'no-store',
        });
        if (brandingRes.ok) {
          const bData = (await brandingRes.json()) as {
            resellerName?: string;
            branding?: ResellerBranding;
          };
          if (!cancelled && bData) {
            const b = bData.branding ?? {};
            setBrandName(
              b.brand_name ?? bData.resellerName ?? 'Meu CRM White-Label'
            );
            setBrandShort(b.brand_short ?? '');
            setTagline(
              b.tagline ?? 'Atendimento e Automação de WhatsApp para Empresas'
            );
            setLogoUrl(b.logo_url ?? '');
            setFaviconUrl(b.favicon_url ?? '');
            setPrimaryColor(b.primary_color ?? '#059669');
            setThemePreset(b.theme_preset ?? 'emerald');
          }
        }

        // Load existing infra
        const infraRes = await fetch('/api/reseller/infra', {
          cache: 'no-store',
        });
        if (infraRes.ok) {
          const iData = (await infraRes.json()) as {
            dataSource?: MaskedDataSource | null;
          };
          if (!cancelled && iData.dataSource) {
            setExistingDataSource(iData.dataSource);
            setSupabaseUrl(iData.dataSource.supabaseUrl ?? '');
            setStorageProvider(iData.dataSource.storageProvider ?? 'supabase');
            if (iData.dataSource.minio) {
              setEndpoint(iData.dataSource.minio.endpoint ?? '');
              setRegion(iData.dataSource.minio.region ?? '');
              setBucket(iData.dataSource.minio.bucket ?? '');
            }
          }
        }
        const domainRes = await fetch('/api/reseller/domain', {
          cache: 'no-store',
        });
        if (domainRes.ok) {
          const dData = (await domainRes.json()) as { domain?: string | null; status?: 'pending' | 'active' | 'failed' | null };
          if (!cancelled) {
            setDomain(dData.domain ?? '');
            setDomainStatus(dData.status ?? null);
          }
        }
      } catch (err) {
        console.error('[Onboarding] load error:', err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadInitial();
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleTestInfra() {
    setTestingInfra(true);
    try {
      // First save if credentials were changed
      if (supabaseUrl && (anonKey || serviceKey || !existingDataSource)) {
        await fetch('/api/reseller/infra', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            supabaseUrl: supabaseUrl.trim(),
            supabaseAnonKey: anonKey.trim(),
            supabaseServiceRoleKey: serviceKey.trim(),
            storageProvider,
            minio:
              storageProvider === 'minio'
                ? {
                    endpoint: endpoint.trim(),
                    region: region.trim(),
                    bucket: bucket.trim(),
                    accessKeyId: accessKeyId.trim(),
                    secretAccessKey: secretAccessKey.trim(),
                  }
                : null,
          }),
        });
      }

      const res = await fetch('/api/reseller/infra/test', { method: 'POST' });
      const payload = (await res.json().catch(() => ({}))) as {
        supabase?: string;
        minio?: string;
        error?: string;
      };

      if (!res.ok) {
        toast.error('Teste de conexão falhou', { description: payload.error });
        setInfraStatus({ supabase: 'error', minio: 'error' });
        return;
      }

      setInfraStatus({
        supabase: payload.supabase,
        minio: payload.minio,
      });

      if (payload.supabase === 'ok') {
        toast.success('Conexão com o Supabase estabelecida com sucesso!');
      } else {
        toast.error('Falha ao conectar com o Supabase');
      }

      if (storageProvider === 'minio') {
        if (payload.minio === 'ok') {
          toast.success('Conexão com o MinIO (S3) estabelecida com sucesso!');
        } else {
          toast.error('Falha ao conectar com o bucket MinIO');
        }
      }
    } catch (err) {
      console.error('[Onboarding] test error:', err);
      toast.error('Erro de conexão ao testar infraestrutura.');
    } finally {
      setTestingInfra(false);
    }
  }

  async function handleFinish() {
    if (!brandName.trim()) {
      toast.error('O nome da sua marca é obrigatório.');
      setStep(1);
      return;
    }

    setSaving(true);
    try {
      if (!domain.trim()) {
        toast.error('O domínio da sua plataforma é obrigatório.');
        setStep(1);
        return;
      }
      const domainRes = await fetch('/api/reseller/domain', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ domain: domain.trim() }),
      });
      if (!domainRes.ok) {
        const payload = await domainRes.json().catch(() => ({}));
        toast.error('Falha ao salvar domínio', { description: payload.error });
        return;
      }
      const domainPayload = (await domainRes.json()) as { status?: 'pending' | 'active' | 'failed'; message?: string | null };
      setDomainStatus(domainPayload.status ?? null);
      // 1. Save Branding with onboarding_completed = true
      const bRes = await fetch('/api/reseller/branding', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          brand_name: brandName.trim(),
          brand_short: brandShort.trim() || brandName.trim().slice(0, 15),
          tagline: tagline.trim() || null,
          logo_url: logoUrl.trim() || null,
          favicon_url: faviconUrl.trim() || null,
          primary_color: primaryColor,
          theme_preset: themePreset,
          onboarding_completed: true,
        }),
      });

      if (!bRes.ok) {
        const payload = await bRes.json().catch(() => ({}));
        toast.error('Falha ao salvar marca', { description: payload.error });
        return;
      }

      // 2. Save Infra if filled out
      if (supabaseUrl.trim() && anonKey.trim() && serviceKey.trim()) {
        await fetch('/api/reseller/infra', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            supabaseUrl: supabaseUrl.trim(),
            supabaseAnonKey: anonKey.trim(),
            supabaseServiceRoleKey: serviceKey.trim(),
            storageProvider,
            minio:
              storageProvider === 'minio'
                ? {
                    endpoint: endpoint.trim(),
                    region: region.trim(),
                    bucket: bucket.trim(),
                    accessKeyId: accessKeyId.trim(),
                    secretAccessKey: secretAccessKey.trim(),
                  }
                : null,
          }),
        });
      }

      toast.success(
        domainPayload.status === 'active'
          ? 'Ambiente White-Label configurado; domínio e SSL publicados.'
          : 'Ambiente salvo. O domínio será publicado automaticamente pelo edge.'
      );
      await brandContext.refreshBranding();
      router.push('/reseller');
    } catch (err) {
      console.error('[Onboarding] finish error:', err);
      toast.error('Erro ao finalizar o onboarding.');
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="flex h-[80vh] items-center justify-center">
        <div className="text-muted-foreground flex items-center gap-2">
          <Sparkles className="text-primary size-5 animate-spin" />
          <span>Preparando assistente de configuração...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-10">
      {/* Header Wizard Progress */}
      <div className="mb-8 text-center">
        <Badge
          variant="outline"
          className="mb-2 text-xs uppercase"
          style={{ color: primaryColor, borderColor: primaryColor }}
        >
          Assistente de Configuração White-Label
        </Badge>
        <h1 className="text-foreground text-3xl font-extrabold tracking-tight">
          Configure a sua Plataforma Própria
        </h1>
        <p className="text-muted-foreground mt-1 text-sm">
          Personalize a identidade da sua marca, tema visual e conecte a sua
          infraestrutura isolada em poucos passos.
        </p>

        {/* Step Indicator */}
        <div className="mt-8 flex items-center justify-center gap-2 sm:gap-4">
          {[
            { num: 1, label: 'Identidade & Marca', icon: Building2 },
            { num: 2, label: 'Cores & Estilo', icon: Palette },
            {
              num: 3,
              label: 'Infraestrutura (Supabase/MinIO)',
              icon: Database,
            },
          ].map((s) => {
            const Icon = s.icon;
            const isCurrent = step === s.num;
            const isDone = step > s.num;
            return (
              <div
                key={s.num}
                className="flex items-center gap-2"
                onClick={() => setStep(s.num)}
                role="button"
                tabIndex={0}
              >
                <div
                  className={`flex size-9 items-center justify-center rounded-full text-xs font-bold transition-all ${
                    isCurrent
                      ? 'text-white shadow-md'
                      : isDone
                        ? 'border border-emerald-500/30 bg-emerald-500/10 text-emerald-500'
                        : 'bg-muted text-muted-foreground'
                  }`}
                  style={
                    isCurrent ? { backgroundColor: primaryColor } : undefined
                  }
                >
                  {isDone ? (
                    <Check className="size-4" />
                  ) : (
                    <Icon className="size-4" />
                  )}
                </div>
                <span
                  className={`hidden text-xs font-semibold sm:inline ${
                    isCurrent ? 'text-foreground' : 'text-muted-foreground'
                  }`}
                >
                  {s.label}
                </span>
                {s.num < 3 && (
                  <div className="bg-border hidden h-px w-8 sm:block" />
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* STEP 1: IDENTIDADE DA MARCA */}
      {step === 1 && (
        <Card className="border-border bg-card shadow-sm">
          <CardHeader>
            <CardTitle className="text-xl">
              Passo 1: Identidade da sua Marca
            </CardTitle>
            <CardDescription>
              Defina como seus clientes verão o sistema: nome, logotipo e
              slogan.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="step-brand-name">
                  Nome Completo da Marca *
                </Label>
                <Input
                  id="step-brand-name"
                  value={brandName}
                  onChange={(e) => setBrandName(e.target.value)}
                  placeholder="Ex: MeuZap CRM"
                  className="text-base font-medium"
                />
                <p className="text-muted-foreground text-xs">
                  Aparece nas telas de login, barra lateral e comunicações.
                </p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="step-brand-short">Nome Curto / Sigla</Label>
                <Input
                  id="step-brand-short"
                  value={brandShort}
                  onChange={(e) => setBrandShort(e.target.value)}
                  placeholder="Ex: MeuZap"
                />
                <p className="text-muted-foreground text-xs">
                  Para cabeçalhos compactos e visualizações mobile.
                </p>
              </div>
            </div>

            <div className="border-primary/20 bg-primary/5 space-y-2 rounded-lg border p-4">
              <Label htmlFor="step-domain">Domínio da sua plataforma *</Label>
              <Input
                id="step-domain"
                value={domain}
                onChange={(e) => setDomain(e.target.value.toLowerCase())}
                placeholder="crm.suaempresa.com.br"
              />
              <p className="text-muted-foreground text-xs">
                Cadastre o domínio e a plataforma publicará o host no edge,
                incluindo o certificado SSL automático. O DNS deve apontar
                para a infraestrutura Wootech.
              </p>
              {domainStatus && (
                <p className="text-xs font-medium">
                  Status: {domainStatus === 'active' ? 'Ativo (SSL provisionado)' : domainStatus === 'pending' ? 'Pendente de publicação' : 'Falha na publicação'}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="step-tagline">Slogan ou Descrição Curta</Label>
              <Input
                id="step-tagline"
                value={tagline}
                onChange={(e) => setTagline(e.target.value)}
                placeholder="Ex: Plataforma Inteligente de Vendas e Atendimento WhatsApp"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="step-logo">URL do Logotipo</Label>
                <Input
                  id="step-logo"
                  value={logoUrl}
                  onChange={(e) => setLogoUrl(e.target.value)}
                  placeholder="https://exemplo.com/logo.png"
                />
                <p className="text-muted-foreground text-xs">
                  Imagem PNG transparente ou SVG (recomendado: 40px de altura).
                </p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="step-favicon">
                  URL do Favicon (.ico ou .png)
                </Label>
                <Input
                  id="step-favicon"
                  value={faviconUrl}
                  onChange={(e) => setFaviconUrl(e.target.value)}
                  placeholder="https://exemplo.com/favicon.png"
                />
                <p className="text-muted-foreground text-xs">
                  Ícone exibido na aba do navegador.
                </p>
              </div>
            </div>

            {/* Live Preview Card */}
            <div className="border-border/80 bg-muted/40 rounded-xl border p-4">
              <div className="text-muted-foreground mb-2 flex items-center justify-between text-xs font-semibold tracking-wider uppercase">
                <span className="flex items-center gap-1.5">
                  <Eye className="size-3.5" /> Prévia da Marca
                </span>
                <span>Tempo Real</span>
              </div>
              <div className="border-border bg-background flex items-center gap-4 rounded-lg border p-4">
                {logoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={logoUrl}
                    alt={brandName}
                    className="h-10 max-w-[140px] object-contain"
                    onError={(e) => {
                      (e.target as HTMLElement).style.display = 'none';
                    }}
                  />
                ) : (
                  <div
                    className="flex size-10 items-center justify-center rounded-lg font-bold text-white shadow-xs"
                    style={{ backgroundColor: primaryColor }}
                  >
                    {(brandShort || brandName || 'WL')
                      .slice(0, 2)
                      .toUpperCase()}
                  </div>
                )}
                <div>
                  <h3 className="text-foreground text-base font-bold">
                    {brandName || 'Meu CRM'}
                  </h3>
                  <p className="text-muted-foreground text-xs">
                    {tagline || 'Painel de Atendimento'}
                  </p>
                </div>
              </div>
            </div>
          </CardContent>
          <CardFooter className="border-border flex justify-end gap-3 border-t pt-4">
            <Button
              onClick={() => {
                if (!brandName.trim()) {
                  toast.error('Por favor, informe o nome da sua marca.');
                  return;
                }
                setStep(2);
              }}
              className="gap-2"
              style={{ backgroundColor: primaryColor }}
            >
              <span>Avançar para Cores & Estilo</span>
              <ArrowRight className="size-4" />
            </Button>
          </CardFooter>
        </Card>
      )}

      {/* STEP 2: CORES & TEMA */}
      {step === 2 && (
        <Card className="border-border bg-card shadow-sm">
          <CardHeader>
            <CardTitle className="text-xl">
              Passo 2: Paleta de Cores & Estilo
            </CardTitle>
            <CardDescription>
              Escolha a cor primária que combina com a sua empresa. O sistema
              ajusta contrastes automaticamente.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
              {THEME_PRESETS.map((p) => {
                const isSelected =
                  primaryColor.toLowerCase() === p.color.toLowerCase();
                return (
                  <div
                    key={p.id}
                    onClick={() => {
                      setThemePreset(p.id);
                      setPrimaryColor(p.color);
                    }}
                    role="button"
                    tabIndex={0}
                    className={`flex cursor-pointer items-center justify-between rounded-xl border p-3 transition-all ${
                      isSelected
                        ? 'border-foreground bg-accent ring-ring shadow-sm ring-1'
                        : 'border-border bg-background hover:bg-muted/50'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className="size-7 rounded-full border border-black/10 shadow-xs"
                        style={{ backgroundColor: p.color }}
                      />
                      <div>
                        <div className="text-foreground text-sm font-semibold">
                          {p.name}
                        </div>
                        <div className="text-muted-foreground text-xs">
                          {p.desc}
                        </div>
                      </div>
                    </div>
                    {isSelected && <Check className="text-foreground size-4" />}
                  </div>
                );
              })}
            </div>

            <div className="border-border bg-muted/20 flex flex-col gap-3 rounded-lg border p-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <Label
                  htmlFor="custom-color-picker"
                  className="text-foreground font-semibold"
                >
                  Ou escolha uma cor personalizada (Hex)
                </Label>
                <p className="text-muted-foreground text-xs">
                  Digite a cor exata do manual de marca da sua empresa.
                </p>
              </div>
              <div className="flex items-center gap-3">
                <input
                  id="custom-color-picker"
                  type="color"
                  value={primaryColor}
                  onChange={(e) => setPrimaryColor(e.target.value)}
                  className="border-input size-10 cursor-pointer rounded-md border p-0.5"
                />
                <Input
                  value={primaryColor}
                  onChange={(e) => setPrimaryColor(e.target.value)}
                  className="w-28 font-mono uppercase"
                  placeholder="#059669"
                />
              </div>
            </div>

            {/* Live Interactive UI Components Preview */}
            <div className="border-border bg-card rounded-xl border p-5">
              <span className="text-muted-foreground text-xs font-semibold tracking-wider uppercase">
                Exemplo de Interface com a sua Cor
              </span>
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <Button style={{ backgroundColor: primaryColor }}>
                  Botão Primário
                </Button>
                <Button
                  variant="outline"
                  style={{ borderColor: primaryColor, color: primaryColor }}
                >
                  Botão Contornado
                </Button>
                <Badge
                  style={{
                    backgroundColor: `${primaryColor}20`,
                    color: primaryColor,
                  }}
                >
                  Status Ativo
                </Badge>
                <span
                  className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold text-white"
                  style={{ backgroundColor: primaryColor }}
                >
                  <Sparkles className="size-3" /> Destaque
                </span>
              </div>
            </div>
          </CardContent>
          <CardFooter className="border-border flex justify-between border-t pt-4">
            <Button
              variant="outline"
              onClick={() => setStep(1)}
              className="gap-2"
            >
              <ArrowLeft className="size-4" />
              <span>Voltar</span>
            </Button>
            <Button
              onClick={() => setStep(3)}
              className="gap-2"
              style={{ backgroundColor: primaryColor }}
            >
              <span>Avançar para Infraestrutura</span>
              <ArrowRight className="size-4" />
            </Button>
          </CardFooter>
        </Card>
      )}

      {/* STEP 3: INFRAESTRUTURA DEDICADA */}
      {step === 3 && (
        <Card className="border-border bg-card shadow-sm">
          <CardHeader>
            <CardTitle className="text-xl">
              Passo 3: Infraestrutura Isolada (Supabase & MinIO)
            </CardTitle>
            <CardDescription>
              Cada parceiro white-label possui seu próprio banco de dados e
              armazenamento S3 dedicado, garantindo 100% de sigilo e isolamento
              dos dados dos seus clientes.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="text-foreground/90 rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4 text-xs">
              <div className="flex items-center gap-2 font-semibold text-emerald-600 dark:text-emerald-400">
                <ShieldCheck className="size-4" />
                <span>Isolamento Total de Dados (Zero Data-Mixing)</span>
              </div>
              <p className="text-muted-foreground mt-1">
                Se você já configurou as variáveis de ambiente no container ou
                stack Portainer, os dados abaixo foram pré-carregados. Você pode
                testar a conexão diretamente agora.
              </p>
            </div>

            {/* Supabase Section */}
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Database className="text-primary size-4" />
                  <h3 className="text-foreground font-semibold">
                    Banco de Dados & Autenticação (Supabase)
                  </h3>
                </div>
                {infraStatus.supabase === 'ok' && (
                  <Badge className="border-emerald-500/20 bg-emerald-500/10 text-emerald-500">
                    Conexão OK
                  </Badge>
                )}
                {infraStatus.supabase === 'error' && (
                  <Badge variant="destructive">Falha na Conexão</Badge>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="step-supabase-url">
                  URL da Instância Supabase
                </Label>
                <Input
                  id="step-supabase-url"
                  value={supabaseUrl}
                  onChange={(e) => setSupabaseUrl(e.target.value)}
                  placeholder="https://meusupabase.empresa.com.br"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="step-anon-key">Chave Anon (Pública)</Label>
                  <Input
                    id="step-anon-key"
                    type="password"
                    value={anonKey}
                    onChange={(e) => setAnonKey(e.target.value)}
                    placeholder={
                      existingDataSource
                        ? '•••• salva (digite para trocar)'
                        : 'eyJhbGci...'
                    }
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="step-service-key">
                    Chave Service Role (Privada)
                  </Label>
                  <Input
                    id="step-service-key"
                    type="password"
                    value={serviceKey}
                    onChange={(e) => setServiceKey(e.target.value)}
                    placeholder={
                      existingDataSource
                        ? '•••• salva (digite para trocar)'
                        : 'eyJhbGci...'
                    }
                  />
                </div>
              </div>
            </div>

            {/* Storage Provider Selection */}
            <div className="border-border space-y-4 border-t pt-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Server className="text-primary size-4" />
                  <h3 className="text-foreground font-semibold">
                    Provedor de Armazenamento de Mídia
                  </h3>
                </div>
                {storageProvider === 'minio' && infraStatus.minio === 'ok' && (
                  <Badge className="border-emerald-500/20 bg-emerald-500/10 text-emerald-500">
                    MinIO OK
                  </Badge>
                )}
              </div>

              <RadioGroup
                value={storageProvider}
                onValueChange={(val) =>
                  setStorageProvider(val as DataSourceStorageProvider)
                }
                className="grid gap-3 sm:grid-cols-2"
              >
                <div className="border-border flex items-center space-x-2 rounded-lg border p-3">
                  <RadioGroupItem value="supabase" id="r-supabase" />
                  <Label
                    htmlFor="r-supabase"
                    className="cursor-pointer text-sm font-medium"
                  >
                    Supabase Storage Interno
                  </Label>
                </div>
                <div className="border-border flex items-center space-x-2 rounded-lg border p-3">
                  <RadioGroupItem value="minio" id="r-minio" />
                  <Label
                    htmlFor="r-minio"
                    className="cursor-pointer text-sm font-medium"
                  >
                    MinIO Dedicado (S3 Compatible)
                  </Label>
                </div>
              </RadioGroup>

              {storageProvider === 'minio' && (
                <div className="border-border bg-muted/20 space-y-3 rounded-lg border p-4">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="step-minio-endpoint">
                        Endpoint do MinIO
                      </Label>
                      <Input
                        id="step-minio-endpoint"
                        value={endpoint}
                        onChange={(e) => setEndpoint(e.target.value)}
                        placeholder="https://minio.suaempresa.com.br"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="step-minio-bucket">Bucket de Mídia</Label>
                      <Input
                        id="step-minio-bucket"
                        value={bucket}
                        onChange={(e) => setBucket(e.target.value)}
                        placeholder="crm-uploads"
                      />
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="step-minio-access">Access Key ID</Label>
                      <Input
                        id="step-minio-access"
                        value={accessKeyId}
                        onChange={(e) => setAccessKeyId(e.target.value)}
                        placeholder={
                          existingDataSource?.minio
                            ? '•••• salvo'
                            : 'minioadmin'
                        }
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="step-minio-secret">
                        Secret Access Key
                      </Label>
                      <Input
                        id="step-minio-secret"
                        type="password"
                        value={secretAccessKey}
                        onChange={(e) => setSecretAccessKey(e.target.value)}
                        placeholder={
                          existingDataSource?.minio
                            ? '•••• salvo'
                            : 'miniopassword'
                        }
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Test Connection Button */}
            <div className="border-border bg-background flex items-center justify-between rounded-lg border p-4">
              <div className="text-muted-foreground text-xs">
                Valide se o servidor consegue conectar no seu banco e no seu
                storage.
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleTestInfra}
                disabled={testingInfra}
                className="gap-2"
              >
                <Plug className="size-3.5" />
                <span>
                  {testingInfra
                    ? 'Testando Conexão...'
                    : 'Testar Conexão Agora'}
                </span>
              </Button>
            </div>
          </CardContent>
          <CardFooter className="border-border flex justify-between border-t pt-4">
            <Button
              variant="outline"
              onClick={() => setStep(2)}
              className="gap-2"
            >
              <ArrowLeft className="size-4" />
              <span>Voltar</span>
            </Button>
            <Button
              onClick={handleFinish}
              disabled={saving}
              className="gap-2 font-semibold text-white"
              style={{ backgroundColor: primaryColor }}
            >
              <CheckCircle2 className="size-4" />
              <span>
                {saving
                  ? 'Concluindo...'
                  : 'Concluir Onboarding & Entrar no Painel'}
              </span>
            </Button>
          </CardFooter>
        </Card>
      )}
    </div>
  );
}
