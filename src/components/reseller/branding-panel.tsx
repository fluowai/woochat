'use client';

import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import {
  Palette,
  Sparkles,
  Save,
  Check,
  RotateCcw,
  ExternalLink,
  Eye,
  Building2,
  Wand2,
} from 'lucide-react';
import Link from 'next/link';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { useBrand } from '@/components/brand/brand-provider';
import type { ResellerBranding } from '@/lib/resellers/types';

const THEME_PRESETS = [
  { id: 'emerald', name: 'Emerald (Verde)', color: '#059669' },
  { id: 'indigo', name: 'Indigo (Tech)', color: '#4F46E5' },
  { id: 'violet', name: 'Violet (Inovação)', color: '#7C3AED' },
  { id: 'wootech', name: 'Orange (Energia)', color: '#FF6600' },
  { id: 'sky', name: 'Sky (Clean Blue)', color: '#0284C7' },
  { id: 'slate', name: 'Slate (Corporativo)', color: '#475569' },
  { id: 'rose', name: 'Rose (Vibrante)', color: '#E11D48' },
];

export function BrandingPanel({ canEdit }: { canEdit: boolean }) {
  const brandContext = useBrand();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [brandName, setBrandName] = useState('');
  const [brandShort, setBrandShort] = useState('');
  const [tagline, setTagline] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [logoDarkUrl, setLogoDarkUrl] = useState('');
  const [faviconUrl, setFaviconUrl] = useState('');
  const [primaryColor, setPrimaryColor] = useState('#059669');
  const [themePreset, setThemePreset] = useState('emerald');
  const [supportUrl, setSupportUrl] = useState('');
  const [termsUrl, setTermsUrl] = useState('');
  const [onboardingCompleted, setOnboardingCompleted] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const res = await fetch('/api/reseller/branding', { cache: 'no-store' });
        if (!res.ok) {
          toast.error('Não foi possível carregar as configurações de marca.');
          return;
        }
        const data = (await res.json()) as {
          resellerName?: string;
          branding?: ResellerBranding;
        };
        if (cancelled) return;

        const b = data.branding ?? {};
        setBrandName(b.brand_name ?? data.resellerName ?? '');
        setBrandShort(b.brand_short ?? '');
        setTagline(b.tagline ?? '');
        setLogoUrl(b.logo_url ?? '');
        setLogoDarkUrl(b.logo_dark_url ?? '');
        setFaviconUrl(b.favicon_url ?? '');
        setPrimaryColor(b.primary_color ?? '#059669');
        setThemePreset(b.theme_preset ?? 'emerald');
        setSupportUrl(b.support_url ?? '');
        setTermsUrl(b.terms_url ?? '');
        setOnboardingCompleted(b.onboarding_completed ?? true);
      } catch (err) {
        console.error('[BrandingPanel] load error:', err);
        toast.error('Erro de conexão ao carregar configurações de marca.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  function handlePresetSelect(preset: (typeof THEME_PRESETS)[0]) {
    setThemePreset(preset.id);
    setPrimaryColor(preset.color);
  }

  async function handleSave() {
    if (!canEdit) {
      toast.error('Apenas Super Admins podem alterar a marca da revenda.');
      return;
    }

    if (!brandName.trim()) {
      toast.error('O nome da marca é obrigatório.');
      return;
    }

    setSaving(true);
    try {
      const res = await fetch('/api/reseller/branding', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          brand_name: brandName.trim(),
          brand_short: brandShort.trim() || brandName.trim().slice(0, 15),
          tagline: tagline.trim() || null,
          logo_url: logoUrl.trim() || null,
          logo_dark_url: logoDarkUrl.trim() || null,
          favicon_url: faviconUrl.trim() || null,
          primary_color: primaryColor,
          theme_preset: themePreset,
          support_url: supportUrl.trim() || null,
          terms_url: termsUrl.trim() || null,
          onboarding_completed: onboardingCompleted,
        }),
      });

      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error('Erro ao salvar marca', { description: payload.error });
        return;
      }

      toast.success('Identidade visual e marca atualizadas com sucesso!');
      await brandContext.refreshBranding();
    } catch (err) {
      console.error('[BrandingPanel] save error:', err);
      toast.error('Erro de comunicação com o servidor.');
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <Card className="border-border bg-card">
        <CardContent className="flex h-48 items-center justify-center">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Sparkles className="size-4 animate-spin text-primary" />
            <span>Carregando configurações de marca...</span>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <Card className="border-border bg-card">
        <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Palette className="size-5 text-primary" />
              <CardTitle className="text-lg">Identidade Visual & White-Label</CardTitle>
            </div>
            <CardDescription>
              Personalize o nome da plataforma, logotipos, favicon e cores da sua marca para os seus clientes.
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <Link href="/reseller/onboarding">
              <Button variant="outline" size="sm" className="gap-1.5">
                <Wand2 className="size-3.5 text-primary" />
                <span>Assistente de Onboarding</span>
              </Button>
            </Link>
            {canEdit && (
              <Button
                onClick={handleSave}
                disabled={saving}
                size="sm"
                className="gap-1.5"
                style={{ backgroundColor: primaryColor }}
              >
                <Save className="size-3.5" />
                <span>{saving ? 'Salvando...' : 'Salvar Alterações'}</span>
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-8">
          {/* Live Preview Bar */}
          <div className="rounded-xl border border-border/80 bg-muted/30 p-4">
            <div className="mb-2 flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                <Eye className="size-3.5" />
                Pré-visualização da Sua Marca
              </span>
              <Badge variant="outline" className="text-xs" style={{ borderColor: primaryColor, color: primaryColor }}>
                Ao Vivo
              </Badge>
            </div>

            <div className="flex flex-col gap-4 rounded-lg border border-border bg-background p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3">
                {logoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={logoUrl}
                    alt={brandName}
                    className="h-9 max-w-[140px] object-contain"
                    onError={(e) => {
                      (e.target as HTMLElement).style.display = 'none';
                    }}
                  />
                ) : (
                  <div
                    className="flex size-9 items-center justify-center rounded-lg font-bold text-white shadow-sm"
                    style={{ backgroundColor: primaryColor }}
                  >
                    {(brandShort || brandName || 'WL').slice(0, 2).toUpperCase()}
                  </div>
                )}
                <div>
                  <div className="text-base font-bold tracking-tight text-foreground">
                    {brandName || 'Sua Marca CRM'}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {tagline || 'Painel de Atendimento e Automação WhatsApp'}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Badge
                  className="text-xs"
                  style={{
                    backgroundColor: `${primaryColor}20`,
                    color: primaryColor,
                    borderColor: `${primaryColor}40`,
                  }}
                >
                  Plano White-Label
                </Badge>
                <Button
                  size="sm"
                  className="text-xs"
                  style={{ backgroundColor: primaryColor }}
                >
                  Acessar Portal
                </Button>
              </div>
            </div>
          </div>

          {/* Form Grid */}
          <div className="grid gap-x-10 gap-y-8 md:grid-cols-2 xl:grid-cols-3">
            {/* Left Column: Brand Names & URLs */}
            <div className="space-y-5">
              <div className="space-y-2">
                <Label htmlFor="brand-name">Nome da Marca</Label>
                <Input
                  id="brand-name"
                  value={brandName}
                  onChange={(e) => setBrandName(e.target.value)}
                  placeholder="Ex: Minha Empresa CRM"
                  disabled={!canEdit || saving}
                />
                <p className="text-xs text-muted-foreground">
                  Exibido na barra lateral, e-mails e páginas de login.
                </p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="brand-short">Nome Curto / Sigla</Label>
                <Input
                  id="brand-short"
                  value={brandShort}
                  onChange={(e) => setBrandShort(e.target.value)}
                  placeholder="Ex: MinhaEmpresa"
                  disabled={!canEdit || saving}
                />
                <p className="text-xs text-muted-foreground">
                  Utilizado em cabeçalhos compactos e mobile.
                </p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="brand-tagline">Slogan / Tagline</Label>
                <Input
                  id="brand-tagline"
                  value={tagline}
                  onChange={(e) => setTagline(e.target.value)}
                  placeholder="Ex: O seu CRM inteligente para vendas no WhatsApp"
                  disabled={!canEdit || saving}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="support-url">URL de Suporte ou Ajuda</Label>
                <Input
                  id="support-url"
                  value={supportUrl}
                  onChange={(e) => setSupportUrl(e.target.value)}
                  placeholder="https://suporte.suaempresa.com.br"
                  disabled={!canEdit || saving}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="terms-url">URL dos Termos de Uso</Label>
                <Input
                  id="terms-url"
                  value={termsUrl}
                  onChange={(e) => setTermsUrl(e.target.value)}
                  placeholder="https://suaempresa.com.br/termos"
                  disabled={!canEdit || saving}
                />
              </div>
            </div>

            {/* Right Column: Logos, Favicon & Color */}
            <div className="space-y-5 md:col-span-1 xl:col-span-2 xl:grid xl:grid-cols-2 xl:gap-x-8 xl:gap-y-5 xl:space-y-0">
              <div className="space-y-2">
                <Label htmlFor="logo-url">URL do Logotipo (Modo Claro)</Label>
                <Input
                  id="logo-url"
                  value={logoUrl}
                  onChange={(e) => setLogoUrl(e.target.value)}
                  placeholder="https://exemplo.com/logo.png"
                  disabled={!canEdit || saving}
                />
                <p className="text-xs text-muted-foreground">
                  Formato PNG ou SVG com fundo transparente (altura recomendada: 36px a 48px).
                </p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="logo-dark-url">URL do Logotipo (Modo Escuro)</Label>
                <Input
                  id="logo-dark-url"
                  value={logoDarkUrl}
                  onChange={(e) => setLogoDarkUrl(e.target.value)}
                  placeholder="https://exemplo.com/logo-white.png"
                  disabled={!canEdit || saving}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="favicon-url">URL do Favicon (.ico / .png)</Label>
                <Input
                  id="favicon-url"
                  value={faviconUrl}
                  onChange={(e) => setFaviconUrl(e.target.value)}
                  placeholder="https://exemplo.com/favicon.ico"
                  disabled={!canEdit || saving}
                />
                <p className="text-xs text-muted-foreground">
                  Ícone que aparece na aba do navegador.
                </p>
              </div>

              {/* Theme & Color Picker */}
              <div className="space-y-2 pt-2 xl:col-span-2">
                <Label>Cor Primária da Marca</Label>
                <div className="flex flex-wrap gap-2 pt-1">
                  {THEME_PRESETS.map((p) => {
                    const isSelected = primaryColor.toLowerCase() === p.color.toLowerCase();
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => handlePresetSelect(p)}
                        disabled={!canEdit || saving}
                        className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-all ${
                          isSelected
                            ? 'border-foreground bg-accent shadow-xs'
                            : 'border-border bg-background hover:bg-muted'
                        }`}
                      >
                        <span
                          className="size-3.5 rounded-full border border-black/10 shadow-xs"
                          style={{ backgroundColor: p.color }}
                        />
                        <span>{p.name.split(' ')[0]}</span>
                        {isSelected && <Check className="size-3 text-foreground" />}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-3 pt-2">
                  <input
                    type="color"
                    value={primaryColor}
                    onChange={(e) => setPrimaryColor(e.target.value)}
                    disabled={!canEdit || saving}
                    className="size-9 cursor-pointer rounded-md border border-input p-0.5"
                  />
                  <Input
                    value={primaryColor}
                    onChange={(e) => setPrimaryColor(e.target.value)}
                    placeholder="#059669"
                    className="w-32 font-mono uppercase"
                    disabled={!canEdit || saving}
                  />
                  <span className="text-xs text-muted-foreground">
                    Código Hexadecimal da cor primária
                  </span>
                </div>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
