'use client';

import { useState, useEffect } from 'react';
import {
  Sparkles,
  Bot,
  Search,
  CheckCircle2,
  Play,
  Copy,
  ChevronRight,
  ShieldCheck,
  Building2,
  Laptop,
  BookmarkCheck,
  RotateCcw,
  Plus,
  Loader2,
  ExternalLink,
  MessageSquare,
  Zap,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { AGENT_TEMPLATES, type AgentTemplate, type AgentCategory } from '@/lib/ai/agent-templates';

interface AgentTemplatesTabProps {
  onActivateSuccess?: () => void;
  onGoToPlayground?: () => void;
}

export function AgentTemplatesTab({ onActivateSuccess, onGoToPlayground }: AgentTemplatesTabProps) {
  const [categoryFilter, setCategoryFilter] = useState<AgentCategory | 'all'>('all');
  const [search, setSearch] = useState('');
  const [selectedTemplate, setSelectedTemplate] = useState<AgentTemplate | null>(null);
  const [applyingId, setApplyingId] = useState<string | null>(null);

  // AI Generator State
  const [generatorOpen, setGeneratorOpen] = useState(false);
  const [nicheInput, setNicheInput] = useState('');
  const [businessNameInput, setBusinessNameInput] = useState('');
  const [toneInput, setToneInput] = useState('consultive');
  const [goalInput, setGoalInput] = useState('schedule');
  const [detailsInput, setDetailsInput] = useState('');
  const [generating, setGenerating] = useState(false);
  const [generatedAgent, setGeneratedAgent] = useState<any | null>(null);

  // Saved presets from DB
  const [savedPresets, setSavedPresets] = useState<any[]>([]);
  const [loadingPresets, setLoadingPresets] = useState(false);

  useEffect(() => {
    loadPresets();
  }, []);

  async function loadPresets() {
    setLoadingPresets(true);
    try {
      const res = await fetch('/api/ai/presets');
      if (res.ok) {
        const data = await res.json();
        setSavedPresets(data.saved || []);
      }
    } catch {
      // Ignora erro silencioso
    } finally {
      setLoadingPresets(false);
    }
  }

  // Filtragem dos modelos built-in
  const filteredTemplates = AGENT_TEMPLATES.filter((tpl) => {
    const matchesCategory = categoryFilter === 'all' || tpl.category === categoryFilter;
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      tpl.name.toLowerCase().includes(q) ||
      tpl.niche.toLowerCase().includes(q) ||
      tpl.description.toLowerCase().includes(q) ||
      tpl.companyPitch.toLowerCase().includes(q);
    return matchesCategory && matchesSearch;
  });

  // Filtragem dos modelos salvos
  const filteredSaved = savedPresets.filter((p) => {
    const q = search.trim().toLowerCase();
    return (
      !q ||
      p.name?.toLowerCase().includes(q) ||
      p.niche?.toLowerCase().includes(q) ||
      p.description?.toLowerCase().includes(q)
    );
  });

  async function handleApplyTemplate(template: AgentTemplate) {
    setApplyingId(template.id);
    try {
      const res = await fetch('/api/ai/presets/apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ templateId: template.id }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Erro ao aplicar modelo');
      }

      toast.success(`Agente "${template.name}" ativado com sucesso!`, {
        description: 'Prompt do sistema e regras de objeções configurados para WhatsApp e Playground.',
      });

      setSelectedTemplate(null);
      if (onActivateSuccess) onActivateSuccess();
    } catch (err: any) {
      toast.error(err.message || 'Falha ao ativar o agente');
    } finally {
      setApplyingId(null);
    }
  }

  async function handleApplyCustom(agentData: any) {
    setApplyingId('custom');
    try {
      const res = await fetch('/api/ai/presets/apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ customAgent: agentData }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Erro ao aplicar agente');
      }

      toast.success(`Agente "${agentData.agent_name || agentData.name}" ativado!`, {
        description: 'Configurado no WhatsApp da sua empresa.',
      });

      setGeneratorOpen(false);
      if (onActivateSuccess) onActivateSuccess();
    } catch (err: any) {
      toast.error(err.message || 'Falha ao ativar agente');
    } finally {
      setApplyingId(null);
    }
  }

  async function handleSaveCustom(agentData: any) {
    try {
      const res = await fetch('/api/ai/presets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: agentData.agent_name || agentData.name,
          niche: agentData.niche,
          category: agentData.category || 'custom',
          description: agentData.company_pitch?.slice(0, 150) || '',
          avatar_emoji: agentData.avatar_emoji || '🤖',
          system_prompt: agentData.system_prompt,
          company_pitch: agentData.company_pitch,
          objection_playbook: agentData.objection_playbook || [],
          sample_messages: agentData.suggested_questions || [],
        }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Falha ao salvar preset');
      }

      toast.success('Agente salvo na sua biblioteca pessoal!');
      loadPresets();
    } catch (err: any) {
      toast.error(err.message || 'Falha ao salvar');
    }
  }

  async function handleGenerateWithAi() {
    if (!nicheInput.trim()) {
      toast.error('Informe o nicho da empresa para a IA gerar o agente.');
      return;
    }

    setGenerating(true);
    setGeneratedAgent(null);

    try {
      const res = await fetch('/api/ai/generate-agent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          niche: nicheInput.trim(),
          businessName: businessNameInput.trim(),
          tone: toneInput,
          goal: goalInput,
          customDetails: detailsInput.trim(),
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Falha ao gerar agente');
      }

      setGeneratedAgent(data.agent);
      toast.success('Agente gerado com sucesso pela IA!');
    } catch (err: any) {
      toast.error(err.message || 'Erro ao gerar agente com IA');
    } finally {
      setGenerating(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Hero / Banner do Criador Inteligente */}
      <div className="relative overflow-hidden rounded-2xl border border-primary/20 bg-gradient-to-r from-primary/10 via-background to-primary/5 p-6 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
              <Sparkles className="h-3.5 w-3.5" />
              Arquiteto de Agentes com IA
            </div>
            <h2 className="text-2xl font-bold tracking-tight text-foreground">
              Biblioteca de Agentes & Criador por Nicho
            </h2>
            <p className="max-w-2xl text-sm text-muted-foreground">
              Escolha entre mais de 24 modelos pré-configurados de alta conversão para negócios locais e infoprodutos, ou diga seu nicho para nossa IA criar um agente personalizado em segundos.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Button
              onClick={() => setGeneratorOpen(true)}
              className="gap-2 shadow-sm font-semibold"
            >
              <Sparkles className="h-4 w-4" />
              Criar Agente com IA
            </Button>
            {onGoToPlayground && (
              <Button
                variant="outline"
                onClick={onGoToPlayground}
                className="gap-2"
              >
                <Play className="h-4 w-4" />
                Testar no Playground
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Controles de Busca e Filtro */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
        {/* Filtros de Categoria */}
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant={categoryFilter === 'all' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setCategoryFilter('all')}
            className="rounded-full text-xs"
          >
            Todos ({AGENT_TEMPLATES.length})
          </Button>
          <Button
            variant={categoryFilter === 'local_business' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setCategoryFilter('local_business')}
            className="rounded-full text-xs gap-1.5"
          >
            <Building2 className="h-3.5 w-3.5" />
            Negócios Locais (12)
          </Button>
          <Button
            variant={categoryFilter === 'infoproduct' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setCategoryFilter('infoproduct')}
            className="rounded-full text-xs gap-1.5"
          >
            <Laptop className="h-3.5 w-3.5" />
            Infoprodutos & Digital (12)
          </Button>
          {savedPresets.length > 0 && (
            <Button
              variant={categoryFilter === 'custom' ? 'default' : 'outline'}
              size="sm"
              onClick={() => setCategoryFilter('custom')}
              className="rounded-full text-xs gap-1.5"
            >
              <BookmarkCheck className="h-3.5 w-3.5" />
              Meus Agentes ({savedPresets.length})
            </Button>
          )}
        </div>

        {/* Campo de Busca */}
        <div className="relative w-full sm:w-72">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Buscar nicho ou profissão..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9 h-9 text-xs"
          />
        </div>
      </div>

      {/* Se a categoria for custom ou all e houver salvos */}
      {(categoryFilter === 'all' || categoryFilter === 'custom') && savedPresets.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <BookmarkCheck className="h-4 w-4 text-primary" />
            <h3 className="text-sm font-semibold text-foreground">Meus Agentes Salvos</h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredSaved.map((preset) => (
              <Card key={preset.id} className="border-primary/30 shadow-xs hover:border-primary transition-all">
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-2xl">{preset.avatar_emoji || '🤖'}</span>
                      <div>
                        <CardTitle className="text-base font-semibold">{preset.name}</CardTitle>
                        <p className="text-xs text-muted-foreground">{preset.niche}</p>
                      </div>
                    </div>
                    <Badge variant="secondary" className="text-[10px]">Personalizado</Badge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  <p className="text-xs text-muted-foreground line-clamp-2">
                    {preset.company_pitch || preset.description || 'Agente customizado'}
                  </p>
                  <div className="flex items-center justify-between pt-2 border-t border-border/50">
                    <span className="text-[11px] text-muted-foreground">
                      {preset.objection_playbook?.length || 0} objeções no playbook
                    </span>
                    <Button
                      size="sm"
                      onClick={() => handleApplyCustom(preset)}
                      disabled={applyingId === 'custom'}
                      className="h-8 text-xs gap-1"
                    >
                      {applyingId === 'custom' ? <Loader2 className="h-3 w-3 animate-spin" /> : <Zap className="h-3 w-3" />}
                      Ativar no WhatsApp
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* Grid de Modelos Built-In */}
      {categoryFilter !== 'custom' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Bot className="h-4 w-4 text-primary" />
              <h3 className="text-sm font-semibold text-foreground">
                Modelos de Alta Performance Disponíveis ({filteredTemplates.length})
              </h3>
            </div>
            <span className="text-xs text-muted-foreground">
              Clique em &quot;Ver Detalhes&quot; para inspecionar o prompt e playbook
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredTemplates.map((template) => {
              const isLocal = template.category === 'local_business';
              const isApplying = applyingId === template.id;

              return (
                <Card
                  key={template.id}
                  className="flex flex-col justify-between border-border/70 hover:border-primary/50 transition-all hover:shadow-md"
                >
                  <CardHeader className="pb-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span className="text-2xl p-2 rounded-xl bg-muted/60 border border-border/40">
                          {template.icon}
                        </span>
                        <div>
                          <CardTitle className="text-base font-semibold text-foreground line-clamp-1">
                            {template.name}
                          </CardTitle>
                          <span className="text-xs font-medium text-primary">
                            {template.niche}
                          </span>
                        </div>
                      </div>
                      <Badge
                        variant={isLocal ? 'outline' : 'secondary'}
                        className="text-[10px] shrink-0"
                      >
                        {template.badge}
                      </Badge>
                    </div>
                  </CardHeader>

                  <CardContent className="space-y-3 flex-1 flex flex-col justify-between">
                    <p className="text-xs text-muted-foreground line-clamp-2">
                      {template.description}
                    </p>

                    <div className="space-y-2 pt-2 border-t border-border/40">
                      <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                        <span className="flex items-center gap-1">
                          <ShieldCheck className="h-3 w-3 text-emerald-500" />
                          {template.objectionPlaybook.length} quebras de objeção
                        </span>
                        <span className="capitalize font-medium">
                          {template.primaryGoal === 'schedule' && '📅 Agendamento'}
                          {template.primaryGoal === 'qualify' && '🎯 Qualificação BANT'}
                          {template.primaryGoal === 'direct_sale' && '💳 Venda Direta'}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 pt-1">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setSelectedTemplate(template)}
                          className="flex-1 h-8 text-xs"
                        >
                          Ver Detalhes
                        </Button>
                        <Button
                          size="sm"
                          onClick={() => handleApplyTemplate(template)}
                          disabled={isApplying}
                          className="flex-1 h-8 text-xs gap-1.5 font-medium"
                        >
                          {isApplying ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <CheckCircle2 className="h-3.5 w-3.5 text-white" />
                          )}
                          Ativar Agente
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      )}

      {/* Modal / Dialog de Detalhes do Template */}
      <Dialog open={Boolean(selectedTemplate)} onOpenChange={(open) => !open && setSelectedTemplate(null)}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          {selectedTemplate && (
            <div className="space-y-5">
              <DialogHeader>
                <div className="flex items-center gap-3">
                  <span className="text-3xl">{selectedTemplate.icon}</span>
                  <div>
                    <DialogTitle className="text-xl font-bold flex items-center gap-2">
                      {selectedTemplate.name}
                      <Badge variant="outline" className="text-xs">
                        {selectedTemplate.badge}
                      </Badge>
                    </DialogTitle>
                    <DialogDescription className="text-xs mt-0.5">
                      Nicho: <span className="font-semibold text-foreground">{selectedTemplate.niche}</span>
                    </DialogDescription>
                  </div>
                </div>
              </DialogHeader>

              <div className="space-y-4 text-xs">
                {/* Proposta de Valor */}
                <div className="rounded-lg bg-muted/60 p-3 space-y-1 border border-border/50">
                  <span className="font-semibold text-foreground block">Proposta de Valor da Empresa:</span>
                  <p className="text-muted-foreground">{selectedTemplate.companyPitch}</p>
                </div>

                {/* Playbook de Objeções */}
                <div className="space-y-2">
                  <span className="font-semibold text-foreground block">
                    Playbook de Quebra de Objeções ({selectedTemplate.objectionPlaybook.length}):
                  </span>
                  <div className="space-y-2">
                    {selectedTemplate.objectionPlaybook.map((rule, idx) => (
                      <div key={idx} className="rounded-lg border border-border p-3 space-y-1 bg-card">
                        <p className="font-medium text-primary">Se o cliente questionar: &ldquo;{rule.objection}&rdquo;</p>
                        <p className="text-muted-foreground">Resposta: {rule.response}</p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Perguntas sugeridas para teste */}
                <div className="space-y-2">
                  <span className="font-semibold text-foreground block">Perguntas Comuns de Clientes (para testar):</span>
                  <div className="flex flex-wrap gap-1.5">
                    {selectedTemplate.suggestedQuestions.map((q, idx) => (
                      <span key={idx} className="rounded-md bg-muted px-2.5 py-1 text-[11px] text-muted-foreground">
                        {q}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Prompt do Sistema */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-foreground">Prompt do Sistema (Instruções WhatsApp):</span>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        navigator.clipboard.writeText(selectedTemplate.systemPrompt);
                        toast.success('Prompt copiado para a área de transferência!');
                      }}
                      className="h-6 text-[10px] gap-1 px-2"
                    >
                      <Copy className="h-3 w-3" /> Copiar
                    </Button>
                  </div>
                  <Textarea
                    readOnly
                    rows={6}
                    value={selectedTemplate.systemPrompt}
                    className="font-mono text-[11px] bg-muted/30"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-border">
                <Button variant="outline" size="sm" onClick={() => setSelectedTemplate(null)}>
                  Fechar
                </Button>
                <Button
                  size="sm"
                  onClick={() => handleApplyTemplate(selectedTemplate)}
                  disabled={applyingId === selectedTemplate.id}
                  className="gap-2 font-semibold"
                >
                  {applyingId === selectedTemplate.id ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Zap className="h-4 w-4" />
                  )}
                  Ativar no WhatsApp da Minha Conta
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Modal / Dialog do Gerador de Agentes por Nicho com IA */}
      <Dialog open={generatorOpen} onOpenChange={setGeneratorOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-xl font-bold">
              <Sparkles className="h-5 w-5 text-primary" />
              Criar Agente de IA para Qualquer Nicho
            </DialogTitle>
            <DialogDescription className="text-xs">
              Informe o nicho do seu cliente ou empresa e nossa IA construirá persona, prompt de alta conversão para WhatsApp e playbook de objeções completo.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 pt-2">
            {/* Input do Nicho */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">
                Nicho ou Ramo de Atuação da Empresa <span className="text-destructive">*</span>
              </label>
              <Input
                placeholder="Ex: Clínica Odontológica de Implantes, Curso de Tráfego Pago, Imobiliária de Luxo..."
                value={nicheInput}
                onChange={(e) => setNicheInput(e.target.value)}
                className="text-xs"
              />
              {/* Sugestões rápidas de 1 clique */}
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <span className="text-[10px] text-muted-foreground">Exemplos:</span>
                {[
                  'Clínica de Fisioterapia e Pilates',
                  'Mentoria para Donos de Restaurantes',
                  'Escritório de Arquitetura e Reformas',
                  'Distribuidora de Carnes e Alimentos',
                ].map((sug, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setNicheInput(sug)}
                    className="rounded-full bg-muted/80 hover:bg-primary/10 hover:text-primary px-2 py-0.5 text-[10px] text-muted-foreground transition-colors"
                  >
                    + {sug}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Nome da Empresa */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground">Nome da Empresa (opcional)</label>
                <Input
                  placeholder="Ex: OdontoPrime, TráfegoPro..."
                  value={businessNameInput}
                  onChange={(e) => setBusinessNameInput(e.target.value)}
                  className="text-xs"
                />
              </div>

              {/* Tom de Voz */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground">Tom de Voz</label>
                <Select value={toneInput} onValueChange={(v) => setToneInput(v || 'consultive')}>
                  <SelectTrigger className="text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="consultive">Consultivo & Especialista (Recomendado)</SelectItem>
                    <SelectItem value="friendly">Amigável, Acolhedor & Empático</SelectItem>
                    <SelectItem value="direct">Direto, Ágil & Focado em Ação</SelectItem>
                    <SelectItem value="premium">Executivo, Premium & Sofisticado</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Objetivo Principal */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">Objetivo Principal do Agente</label>
              <Select value={goalInput} onValueChange={(v) => setGoalInput(v || 'schedule')}>
                <SelectTrigger className="text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="schedule">📅 Agendar Reunião, Consulta ou Visita</SelectItem>
                  <SelectItem value="qualify">🎯 Qualificar Leads BANT (Orçamento, Decisor, Urgência)</SelectItem>
                  <SelectItem value="direct_sale">💳 Enviar Link de Checkout / Venda Direta</SelectItem>
                  <SelectItem value="support">💬 Atendimento, Dúvidas e Transbordo Humano</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Detalhes Adicionais */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">
                Diferenciais ou Informações Específicas (opcional)
              </label>
              <Textarea
                rows={2}
                placeholder="Ex: Atendemos somente região metropolitana, parcelamos em 10x sem juros, temos mais de 10 anos de experiência..."
                value={detailsInput}
                onChange={(e) => setDetailsInput(e.target.value)}
                className="text-xs"
              />
            </div>

            <Button
              onClick={handleGenerateWithAi}
              disabled={generating || !nicheInput.trim()}
              className="w-full gap-2 font-semibold shadow-xs"
            >
              {generating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Criando agente personalizado com IA...
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  Gerar Agente Especialista Agora
                </>
              )}
            </Button>

            {/* Resultado do Agente Gerado */}
            {generatedAgent && (
              <div className="space-y-4 pt-3 border-t border-border animate-in fade-in-50 duration-300">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-2xl">{generatedAgent.avatar_emoji || '🤖'}</span>
                    <div>
                      <h4 className="font-bold text-sm text-foreground">{generatedAgent.agent_name}</h4>
                      <p className="text-xs text-muted-foreground">{generatedAgent.niche}</p>
                    </div>
                  </div>
                  <Badge variant="default" className="text-xs">Agente Gerado</Badge>
                </div>

                <div className="rounded-lg bg-muted/60 p-3 text-xs space-y-1">
                  <span className="font-semibold block text-foreground">Pitch Comercial:</span>
                  <p className="text-muted-foreground">{generatedAgent.company_pitch}</p>
                </div>

                {/* Objeções Geradas */}
                {Array.isArray(generatedAgent.objection_playbook) && generatedAgent.objection_playbook.length > 0 && (
                  <div className="space-y-2">
                    <span className="text-xs font-semibold text-foreground block">
                      Objeções que este agente sabe quebrar ({generatedAgent.objection_playbook.length}):
                    </span>
                    <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                      {generatedAgent.objection_playbook.map((obj: any, idx: number) => (
                        <div key={idx} className="rounded-md border border-border p-2 text-[11px] bg-card">
                          <span className="font-medium text-primary block">Cliente: {obj.objection}</span>
                          <span className="text-muted-foreground">Agente: {obj.response}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Ações para o agente gerado */}
                <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-border">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleSaveCustom(generatedAgent)}
                    className="text-xs gap-1.5"
                  >
                    <BookmarkCheck className="h-3.5 w-3.5" />
                    Salvar na Minha Biblioteca
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => handleApplyCustom(generatedAgent)}
                    disabled={applyingId === 'custom'}
                    className="text-xs gap-1.5 font-semibold"
                  >
                    {applyingId === 'custom' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Zap className="h-3.5 w-3.5" />
                    )}
                    Ativar no WhatsApp Agora
                  </Button>
                </div>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
