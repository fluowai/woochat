'use client';

import { useState, useEffect, useCallback } from 'react';
import {
  MapPin,
  Star,
  ExternalLink,
  Plus,
  Trash2,
  Edit2,
  Navigation,
  Sparkles,
  Link as LinkIcon,
  Copy,
  Check,
  Building,
  Phone,
  Compass,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { parseCoordinates, buildGoogleReviewUrl } from '@/lib/google-business/haversine';
import type { PlaceLocation, PlaceCategory, GoogleBusinessConfig } from '@/lib/google-business/types';

export function GoogleBusinessTab() {
  const [locations, setLocations] = useState<PlaceLocation[]>([]);
  const [categories, setCategories] = useState<PlaceCategory[]>([]);
  const [config, setConfig] = useState<GoogleBusinessConfig | null>(null);
  const [loading, setLoading] = useState(true);

  // Dialogs
  const [isLocationDialogOpen, setIsLocationDialogOpen] = useState(false);
  const [isCategoryDialogOpen, setIsCategoryDialogOpen] = useState(false);
  const [editingLocation, setEditingLocation] = useState<PlaceLocation | null>(null);

  // Location Form
  const [locName, setLocName] = useState('');
  const [locAddress, setLocAddress] = useState('');
  const [locPhone, setLocPhone] = useState('');
  const [locLat, setLocLat] = useState('');
  const [locLng, setLocLng] = useState('');
  const [locCategoryId, setLocCategoryId] = useState('');
  const [locPlaceId, setLocPlaceId] = useState('');
  const [savingLocation, setSavingLocation] = useState(false);

  // Category Form
  const [catName, setCatName] = useState('');
  const [catRank, setCatRank] = useState('10');
  const [savingCategory, setSavingCategory] = useState(false);

  // Config Form
  const [businessName, setBusinessName] = useState('');
  const [mainPlaceId, setMainPlaceId] = useState('');
  const [reviewLink, setReviewLink] = useState('');
  const [autoReview, setAutoReview] = useState(false);
  const [savingConfig, setSavingConfig] = useState(false);

  // Copy helper
  const [copiedLink, setCopiedLink] = useState(false);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [locsRes, catsRes, cfgRes] = await Promise.all([
        fetch('/api/google-business/locations'),
        fetch('/api/google-business/categories'),
        fetch('/api/google-business/config'),
      ]);

      if (locsRes.ok) {
        const locsData = await locsRes.json().catch(() => ({}));
        if (locsData.locations) setLocations(locsData.locations);
      }
      if (catsRes.ok) {
        const catsData = await catsRes.json().catch(() => ({}));
        if (catsData.categories) setCategories(catsData.categories);
      }
      if (cfgRes.ok) {
        const cfgData = await cfgRes.json().catch(() => ({}));
        if (cfgData.config) {
          setConfig(cfgData.config);
          setBusinessName(cfgData.config.business_name || '');
          setMainPlaceId(cfgData.config.main_place_id || '');
          setReviewLink(cfgData.config.review_link || '');
          setAutoReview(Boolean(cfgData.config.auto_review_request));
        }
      }
    } catch {
      toast.error('Erro ao carregar dados do Google Meu Negócio.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleCoordinatePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const text = e.clipboardData.getData('text');
    const parsed = parseCoordinates(text);
    if (parsed) {
      e.preventDefault();
      setLocLat(String(parsed.latitude));
      setLocLng(String(parsed.longitude));
      toast.success('Coordenadas de latitude e longitude identificadas e preenchidas!');
    }
  };

  const handleOpenAddLocation = () => {
    setEditingLocation(null);
    setLocName('');
    setLocAddress('');
    setLocPhone('');
    setLocLat('');
    setLocLng('');
    setLocCategoryId('');
    setLocPlaceId('');
    setIsLocationDialogOpen(true);
  };

  const handleOpenEditLocation = (loc: PlaceLocation) => {
    setEditingLocation(loc);
    setLocName(loc.name);
    setLocAddress(loc.address || '');
    setLocPhone(loc.phone || '');
    setLocLat(String(loc.latitude));
    setLocLng(String(loc.longitude));
    setLocCategoryId(loc.category_id || '');
    setLocPlaceId(loc.google_place_id || '');
    setIsLocationDialogOpen(true);
  };

  const handleSaveLocation = async () => {
    const lat = parseFloat(locLat);
    const lng = parseFloat(locLng);

    if (!locName.trim()) {
      toast.error('Informe o nome da unidade.');
      return;
    }
    if (isNaN(lat) || isNaN(lng)) {
      toast.error('Informe coordenadas válidas de latitude e longitude.');
      return;
    }

    setSavingLocation(true);
    try {
      const payload = {
        name: locName.trim(),
        address: locAddress.trim() || null,
        phone: locPhone.trim() || null,
        latitude: lat,
        longitude: lng,
        category_id: locCategoryId || null,
        google_place_id: locPlaceId.trim() || null,
      };

      const url = editingLocation
        ? `/api/google-business/locations/${editingLocation.id}`
        : '/api/google-business/locations';
      const method = editingLocation ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao salvar local');

      toast.success(editingLocation ? 'Unidade atualizada!' : 'Nova unidade adicionada!');
      setIsLocationDialogOpen(false);
      fetchData();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Falha ao salvar');
    } finally {
      setSavingLocation(false);
    }
  };

  const handleDeleteLocation = async (id: string) => {
    if (!confirm('Deseja realmente remover esta unidade física?')) return;
    try {
      const res = await fetch(`/api/google-business/locations/${id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Falha ao remover');
      toast.success('Unidade removida com sucesso.');
      fetchData();
    } catch {
      toast.error('Erro ao excluir unidade.');
    }
  };

  const handleSaveCategory = async () => {
    if (!catName.trim()) {
      toast.error('Informe o nome da categoria.');
      return;
    }
    setSavingCategory(true);
    try {
      const res = await fetch('/api/google-business/categories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: catName.trim(), rank: parseInt(catRank, 10) || 10 }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao criar categoria');
      toast.success('Categoria criada!');
      setIsCategoryDialogOpen(false);
      setCatName('');
      fetchData();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Erro ao criar categoria');
    } finally {
      setSavingCategory(false);
    }
  };

  const handleSaveConfig = async () => {
    setSavingConfig(true);
    try {
      let finalReviewLink = reviewLink.trim();
      if (mainPlaceId.trim() && !finalReviewLink) {
        finalReviewLink = buildGoogleReviewUrl(mainPlaceId.trim());
        setReviewLink(finalReviewLink);
      }

      const res = await fetch('/api/google-business/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          business_name: businessName.trim() || null,
          main_place_id: mainPlaceId.trim() || null,
          review_link: finalReviewLink || null,
          auto_review_request: autoReview,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Falha ao salvar configurações');
      toast.success('Configurações do Google Meu Negócio salvas!');
      fetchData();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Erro ao salvar');
    } finally {
      setSavingConfig(false);
    }
  };

  const gmbWhatsAppLink = `https://wa.me/?text=${encodeURIComponent(
    `Olá! Vi sua empresa no Google Meu Negócio (${businessName || 'sua loja'}) e gostaria de atendimento.`
  )}`;

  const handleCopyLink = () => {
    navigator.clipboard.writeText(gmbWhatsAppLink);
    setCopiedLink(true);
    toast.success('Link do WhatsApp para o Google Meu Negócio copiado!');
    setTimeout(() => setCopiedLink(false), 2500);
  };

  return (
    <div className="space-y-6">
      {/* Cabeçalho */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b pb-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <MapPin className="w-5 h-5 text-emerald-600" />
            Google Meu Negócio & Locais Próximos (Places Near Me)
          </h2>
          <p className="text-sm text-muted-foreground mt-1">
            Gerencie suas unidades físicas e filiais no Google Maps, calcule rotas automáticas no WhatsApp e colete avaliações com 5 estrelas.
          </p>
        </div>
      </div>

      {/* Grid de Seções */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Painel de Avaliações & Perfil da Empresa */}
        <Card className="lg:col-span-1 shadow-sm border">
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Star className="w-4 h-4 text-amber-500 fill-amber-500" />
              Perfil & Avaliações Google
            </CardTitle>
            <CardDescription>
              Aumente sua autoridade local no Google Maps enviando links diretos de avaliação 5★ após o atendimento.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Label className="text-xs">Nome no Perfil da Empresa</Label>
              <Input
                placeholder="Ex: Minha Clínica / Minha Loja"
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                className="mt-1"
              />
            </div>

            <div>
              <Label className="text-xs">Place ID do Google Maps (Opcional)</Label>
              <Input
                placeholder="Ex: ChIJN1t_tDeuEmsRUsoyG83frY4"
                value={mainPlaceId}
                onChange={(e) => {
                  setMainPlaceId(e.target.value);
                  if (e.target.value.trim() && !reviewLink) {
                    setReviewLink(buildGoogleReviewUrl(e.target.value.trim()));
                  }
                }}
                className="mt-1 font-mono text-xs"
              />
              <p className="text-[11px] text-muted-foreground mt-1">
                Gera automaticamente o link oficial direto de avaliação.
              </p>
            </div>

            <div>
              <Label className="text-xs">Link Direto de Avaliação (5 Estrelas)</Label>
              <div className="flex gap-2 mt-1">
                <Input
                  placeholder="https://search.google.com/local/writereview?placeid=..."
                  value={reviewLink}
                  onChange={(e) => setReviewLink(e.target.value)}
                  className="text-xs font-mono"
                />
                {reviewLink && (
                  <Button
                    variant="outline"
                    size="icon"
                    onClick={() => window.open(reviewLink, '_blank')}
                    title="Testar link de avaliação"
                  >
                    <ExternalLink className="w-4 h-4 text-emerald-600" />
                  </Button>
                )}
              </div>
            </div>

            <div className="pt-2 border-t space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-foreground">Solicitar Avaliação Pós-Atendimento</p>
                  <p className="text-[11px] text-muted-foreground">Dispara link após finalizar conversa com sucesso</p>
                </div>
                <input
                  type="checkbox"
                  checked={autoReview}
                  onChange={(e) => setAutoReview(e.target.checked)}
                  className="h-4 w-4 rounded border-gray-300 text-emerald-600 focus:ring-emerald-500"
                />
              </div>

              <Button
                className="w-full bg-emerald-600 hover:bg-emerald-700 text-white"
                size="sm"
                onClick={handleSaveConfig}
                disabled={savingConfig}
              >
                {savingConfig ? 'Salvando...' : 'Salvar Configurações Google'}
              </Button>
            </div>

            {/* Gerador de Link para Perfil do Google */}
            <div className="p-3 bg-muted/40 rounded-lg border text-xs space-y-2 mt-4">
              <div className="flex items-center gap-1.5 font-medium text-foreground">
                <LinkIcon className="w-3.5 h-3.5 text-emerald-600" />
                Link de WhatsApp para Botão do Google
              </div>
              <p className="text-[11px] text-muted-foreground">
                Insira este link no botão &quot;Enviar Mensagem&quot; do seu Perfil da Empresa no Google:
              </p>
              <div className="flex items-center gap-2">
                <Input value={gmbWhatsAppLink} readOnly className="text-[11px] font-mono h-8" />
                <Button variant="outline" size="sm" onClick={handleCopyLink} className="h-8 px-2.5">
                  {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Painel de Locais Físicos e Filiais (Places Near Me) */}
        <Card className="lg:col-span-2 shadow-sm border">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-base flex items-center gap-2">
                <Building className="w-4 h-4 text-emerald-600" />
                Unidades Físicas & Filiais ({locations.length})
              </CardTitle>
              <CardDescription>
                Pontos de atendimento físico georreferenciados para envio automático de alfinete e rota no WhatsApp.
              </CardDescription>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => setIsCategoryDialogOpen(true)}>
                Categorias ({categories.length})
              </Button>
              <Button size="sm" onClick={handleOpenAddLocation} className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5">
                <Plus className="w-4 h-4" />
                Nova Unidade
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {loading ? (
              <p className="text-sm text-muted-foreground py-8 text-center">Carregando unidades...</p>
            ) : locations.length === 0 ? (
              <div className="text-center py-10 border border-dashed rounded-lg bg-muted/20">
                <Compass className="w-8 h-8 text-muted-foreground mx-auto mb-2 opacity-50" />
                <p className="text-sm font-medium text-foreground">Nenhuma filial cadastrada ainda</p>
                <p className="text-xs text-muted-foreground max-w-sm mx-auto mt-1">
                  Cadastre sua primeira loja ou consultório para permitir que o bot localize a unidade mais próxima do cliente no WhatsApp.
                </p>
                <Button size="sm" onClick={handleOpenAddLocation} className="mt-4 bg-emerald-600 text-white hover:bg-emerald-700">
                  Adicionar Primeira Unidade
                </Button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b text-muted-foreground text-left">
                      <th className="py-2.5 px-3 font-medium">Nome / Unidade</th>
                      <th className="py-2.5 px-3 font-medium">Categoria</th>
                      <th className="py-2.5 px-3 font-medium">Coordenadas</th>
                      <th className="py-2.5 px-3 font-medium">Google Maps</th>
                      <th className="py-2.5 px-3 font-medium text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {locations.map((loc) => (
                      <tr key={loc.id} className="hover:bg-muted/30 transition-colors">
                        <td className="py-3 px-3">
                          <p className="font-semibold text-foreground">{loc.name}</p>
                          {loc.address && <p className="text-[11px] text-muted-foreground truncate max-w-[200px]">{loc.address}</p>}
                        </td>
                        <td className="py-3 px-3">
                          <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                            {loc.category?.name || 'Geral'}
                          </span>
                        </td>
                        <td className="py-3 px-3 font-mono text-[11px] text-muted-foreground">
                          {loc.latitude.toFixed(4)}, {loc.longitude.toFixed(4)}
                        </td>
                        <td className="py-3 px-3">
                          {loc.google_maps_url ? (
                            <a
                              href={loc.google_maps_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-emerald-600 hover:underline"
                            >
                              <Navigation className="w-3.5 h-3.5" />
                              Ver Rota
                            </a>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="py-3 px-3 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 text-muted-foreground hover:text-foreground"
                              onClick={() => handleOpenEditLocation(loc)}
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 text-red-500 hover:text-red-700 hover:bg-red-50"
                              onClick={() => handleDeleteLocation(loc.id)}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Dialog de Nova/Editar Unidade */}
      <Dialog open={isLocationDialogOpen} onOpenChange={setIsLocationDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <MapPin className="w-5 h-5 text-emerald-600" />
              {editingLocation ? 'Editar Unidade' : 'Nova Unidade / Filial'}
            </DialogTitle>
            <DialogDescription>
              Cadastre as coordenadas físicas da filial para o bot calcular a distância no WhatsApp.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3.5 py-2">
            <div>
              <Label className="text-xs">Nome da Unidade *</Label>
              <Input
                placeholder="Ex: Filial Paulista / Loja Centro"
                value={locName}
                onChange={(e) => setLocName(e.target.value)}
                className="mt-1 text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs">Categoria</Label>
                <select
                  value={locCategoryId}
                  onChange={(e) => setLocCategoryId(e.target.value)}
                  className="mt-1 w-full text-xs rounded-md border border-input bg-background px-3 py-2"
                >
                  <option value="">Sem categoria (Geral)</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <Label className="text-xs">Telefone / WhatsApp</Label>
                <Input
                  placeholder="(11) 99999-9999"
                  value={locPhone}
                  onChange={(e) => setLocPhone(e.target.value)}
                  className="mt-1 text-xs"
                />
              </div>
            </div>

            <div>
              <Label className="text-xs">Endereço Completo</Label>
              <Input
                placeholder="Av. Paulista, 1000 - Bela Vista, São Paulo - SP"
                value={locAddress}
                onChange={(e) => setLocAddress(e.target.value)}
                className="mt-1 text-xs"
              />
            </div>

            {/* Coordenadas com Auto-Paste */}
            <div className="p-3 bg-muted/40 rounded-lg border space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-foreground flex items-center gap-1.5">
                  <Compass className="w-3.5 h-3.5 text-emerald-600" />
                  Coordenadas GPS *
                </span>
                <span className="text-[10px] text-muted-foreground">Cole &quot;lat, lng&quot; do Google Maps</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label className="text-[11px] text-muted-foreground">Latitude</Label>
                  <Input
                    placeholder="-23.5505"
                    value={locLat}
                    onChange={(e) => setLocLat(e.target.value)}
                    onPaste={handleCoordinatePaste}
                    className="text-xs font-mono"
                  />
                </div>
                <div>
                  <Label className="text-[11px] text-muted-foreground">Longitude</Label>
                  <Input
                    placeholder="-46.6333"
                    value={locLng}
                    onChange={(e) => setLocLng(e.target.value)}
                    onPaste={handleCoordinatePaste}
                    className="text-xs font-mono"
                  />
                </div>
              </div>
            </div>

            <div>
              <Label className="text-xs">Place ID do Google Maps (Opcional)</Label>
              <Input
                placeholder="Ex: ChIJN1t_tDeuEmsRUsoyG83frY4"
                value={locPlaceId}
                onChange={(e) => setLocPlaceId(e.target.value)}
                className="mt-1 text-xs font-mono"
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setIsLocationDialogOpen(false)}>
              Cancelar
            </Button>
            <Button
              size="sm"
              onClick={handleSaveLocation}
              disabled={savingLocation}
              className="bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              {savingLocation ? 'Salvando...' : editingLocation ? 'Salvar Alterações' : 'Adicionar Unidade'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog de Categorias */}
      <Dialog open={isCategoryDialogOpen} onOpenChange={setIsCategoryDialogOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-base">Categorias de Locais</DialogTitle>
            <DialogDescription className="text-xs">
              Agrupe suas filiais (ex: Clínicas, Lojas, Pontos de Retirada).
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2">
            <div>
              <Label className="text-xs">Nome da Categoria</Label>
              <Input
                placeholder="Ex: Clínicas Zona Sul"
                value={catName}
                onChange={(e) => setCatName(e.target.value)}
                className="mt-1 text-xs"
              />
            </div>
            <div>
              <Label className="text-xs">Prioridade / Rank (Padrão 10)</Label>
              <Input
                type="number"
                value={catRank}
                onChange={(e) => setCatRank(e.target.value)}
                className="mt-1 text-xs"
              />
            </div>

            <Button
              className="w-full bg-emerald-600 hover:bg-emerald-700 text-white mt-2"
              size="sm"
              onClick={handleSaveCategory}
              disabled={savingCategory}
            >
              {savingCategory ? 'Salvando...' : 'Adicionar Categoria'}
            </Button>

            {categories.length > 0 && (
              <div className="pt-3 border-t">
                <p className="text-xs font-medium text-foreground mb-2">Categorias Existentes:</p>
                <div className="space-y-1.5 max-h-40 overflow-y-auto">
                  {categories.map((c) => (
                    <div key={c.id} className="flex items-center justify-between text-xs p-2 bg-muted/40 rounded">
                      <span className="font-medium text-foreground">{c.name}</span>
                      <span className="text-muted-foreground text-[10px]">Rank {c.rank}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
