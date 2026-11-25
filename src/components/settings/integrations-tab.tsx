'use client';

import { useState, useEffect, useCallback } from 'react';
import {
  MapPin,
  Building2,
  Bot,
  Mail,
  Inbox,
  Calendar,
  Webhook,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  HelpCircle,
  RefreshCw,
  Trash2,
  KeyRound,
  Eye,
  EyeOff,
  ExternalLink,
  ShieldCheck,
  Loader2,
  Plus,
  CreditCard,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import type {
  IntegrationProviderType,
  TenantIntegrationRecord,
  IntegrationStatus,
} from '@/lib/integrations/tenant-integrations';

interface ProviderCardSpec {
  type: IntegrationProviderType;
  name: string;
  category: string;
  icon: typeof MapPin;
  description: string;
  fields: {
    key: string;
    label: string;
    type: 'text' | 'password' | 'select' | 'number';
    placeholder?: string;
    options?: { label: string; value: string }[];
    helperText?: string;
    required?: boolean;
    defaultValue?: string;
  }[];
}

const PROVIDER_SPECS: ProviderCardSpec[] = [
  {
    type: 'payment_provider',
    name: 'Pagamentos PIX e Checkout',
    category: 'Pagamentos',
    icon: CreditCard,
    description: 'Conecte Mercado Pago, PagBank/PagSeguro ou Stone/Infinito Pay para gerar PIX, QR Code, copia e cola e receber webhooks de confirmação nos funis.',
    fields: [
      {
        key: 'provider', label: 'Provedor', type: 'select', required: true,
        options: [
          { label: 'Mercado Pago (recomendado para testes)', value: 'mercadopago' },
          { label: 'PagBank / PagSeguro', value: 'pagbank' },
          { label: 'Stone / Infinito Pay', value: 'stone_infinity_pay' },
        ], defaultValue: 'mercadopago',
      },
      {
        key: 'environment', label: 'Ambiente', type: 'select',
        options: [{ label: 'Sandbox / Teste', value: 'sandbox' }, { label: 'Produção', value: 'production' }], defaultValue: 'sandbox',
        helperText: 'Para Mercado Pago, use um Access Token de teste APP_USR criado na conta de teste do painel Developers.',
      },
      { key: 'accessToken', label: 'Access Token / Token da API', type: 'password', required: true, placeholder: 'APP_USR-... (Mercado Pago) ou token do provedor' },
      { key: 'publicKey', label: 'Public Key (opcional)', type: 'password', placeholder: 'Somente se o checkout do provedor exigir' },
      { key: 'baseUrl', label: 'URL Base Stone/Infinito Pay', type: 'text', placeholder: 'https://api.seu-provedor.com.br', helperText: 'Preencha apenas para Stone/Infinito Pay, conforme o contrato da sua conta.' },
    ],
  },
  {
    type: 'google_places',
    name: 'Motor de Prospecção WooChat Leads',
    category: 'Prospecção B2B',
    icon: MapPin,
    description:
      'Busca inteligente de empresas e leads B2B por nicho e cidade. Inclui o Motor WooChat Instantâneo (100% gratuito, sem chaves) e opções dedicadas para alta escala.',
    fields: [
      {
        key: 'provider',
        label: 'Motor de Prospecção',
        type: 'select',
        options: [
          { label: 'Automático (WooChat Smart Router)', value: 'auto' },
          { label: 'WooChat Instantâneo (100% Gratuito, sem necessidade de chaves)', value: 'openstreetmap' },
          { label: 'WooChat Turbo Scraper (Motor Dedicado de Alta Velocidade)', value: 'gosom' },
          { label: 'WooChat Deep Search Kit (Varredura Profunda: Emails, Redes Sociais)', value: 'scraper_kit' },
          { label: 'WooChat Cloud Search (Motor em Nuvem de Alta Precisão)', value: 'serper' },
          { label: 'WooChat Cloud Places (Conexão Cloud Direta)', value: 'google_places' },
        ],
        defaultValue: 'auto',
      },
      {
        key: 'baseUrl',
        label: 'URL do Motor Dedicado (WooChat Turbo ou Deep Search)',
        type: 'text',
        placeholder: 'http://woocrm-scraper:8080 ou https://seu-motor.com.br',
        helperText: 'Necessário apenas para instâncias dedicadas (WooChat Turbo ou WooChat Deep Search Kit).',
      },
      {
        key: 'overpassUrl',
        label: 'URL do Servidor Overpass Local (Opcional — Docker OSM)',
        type: 'text',
        placeholder: 'http://woocrm-overpass/api/interpreter',
        helperText: 'Opcional. Quando vazio, usa automaticamente os servidores gratuitos da Overpass API.',
      },
      {
        key: 'apiKey',
        label: 'Chave de API / Token de Acesso (Opcional)',
        type: 'password',
        placeholder: 'Chave de autenticação do provedor ou token do motor',
        helperText: 'Opcional. Não é necessária para o modo WooChat Instantâneo gratuito.',
      },
    ],
  },
  {
    type: 'cnpj_provider',
    name: 'Consulta de CNPJ, Radar & Sócios (Receita)',
    category: 'Inteligência Cadastral',
    icon: Building2,
    description:
      'Enriquece leads e alimenta o Radar CNPJ com dados reais da Receita Federal (CNAE, porte, capital social, telefone, e-mail e QSA). Funciona gratuitamente sem chave via Minha Receita e suporta APIs comerciais.',
    fields: [
      {
        key: 'provider',
        label: 'Provedor de Consulta & Radar',
        type: 'select',
        options: [
          { label: 'Automático Gratuito (Minha Receita → OpenCNPJ → BrasilAPI → CNPJá → CNPJ.ws → ReceitaWS)', value: 'auto' },
          { label: 'Minha Receita (Gratuita / Radar Receita Federal / Docker Self-hosted)', value: 'minhareceita' },
          { label: 'OpenCNPJ (Pública e Gratuita)', value: 'opencnpj' },
          { label: 'BrasilAPI (Pública e Gratuita)', value: 'brasilapi' },
          { label: 'CNPJá (Pública Gratuita ou Comercial)', value: 'cnpja' },
          { label: 'CNPJ.ws (Pública 3 req/min ou Token Comercial)', value: 'cnpjws' },
          { label: 'Casa dos Dados v5 (API Comercial de Prospecção)', value: 'casadosdados' },
          { label: 'CNPJ.Today (API / Pesquisa)', value: 'cnpjtoday' },
          { label: 'ReceitaWS (Gratuita 3 req/min ou Token)', value: 'receitaws' },
          { label: 'PostgreSQL Dedicado (caiopizzol/cnpj-data-pipeline)', value: 'pg_local' },
        ],
        defaultValue: 'auto',
      },
      {
        key: 'baseUrl',
        label: 'URL Base Customizada (Opcional — Minha Receita Docker)',
        type: 'text',
        placeholder: 'https://minhareceita.org',
        helperText: 'O Radar CNPJ já funciona gratuitamente sem chave usando a Receita Federal (Minha Receita). Altere apenas se hospedar sua própria instância.',
      },
      {
        key: 'apiKey',
        label: 'Token / Chave de API (Opcional)',
        type: 'password',
        placeholder: 'Deixe vazio para provedores públicos gratuitos',
      },
    ],
  },
  {
    type: 'ai_provider',
    name: 'Inteligência Artificial (LLM & SDR)',
    category: 'IA & Qualificação',
    icon: Bot,
    description: 'Motor de IA para scoring de ICP (0-100), resumo empresarial e agente SDR de conversas.',
    fields: [
      {
        key: 'provider',
        label: 'Provedor de IA',
        type: 'select',
        options: [
          { label: 'FreeLLM Wootech (https://free.wootech.com.br/v1)', value: 'freellm' },
          { label: 'OpenAI (GPT-4o, GPT-4o-mini)', value: 'openai' },
          { label: 'Groq (Llama 3.3 70B - Ultra Rápido)', value: 'groq' },
          { label: 'Google Gemini (1.5 Pro / Flash)', value: 'gemini' },
          { label: 'Custom / Endpoint Local (Ollama, vLLM)', value: 'custom' },
        ],
        defaultValue: 'freellm',
      },
      {
        key: 'apiKey',
        label: 'Chave de API (API Key)',
        type: 'password',
        placeholder: 'Chave FreeLLM, OpenAI (sk-...) ou deixe vazio se usar créditos Mega',
        required: false,
      },
      {
        key: 'model',
        label: 'Modelo Padrão (Opcional)',
        type: 'text',
        placeholder: 'auto (FreeLLM), gpt-4o, llama-3.3-70b-versatile',
        defaultValue: 'auto',
      },
      {
        key: 'baseUrl',
        label: 'Base URL (Padrão FreeLLM: https://free.wootech.com.br/v1)',
        type: 'text',
        placeholder: 'https://free.wootech.com.br/v1',
        defaultValue: 'https://free.wootech.com.br/v1',
      },
    ],
  },
  {
    type: 'smtp',
    name: 'E-mail Outbound (SMTP)',
    category: 'Comunicação Multicanal',
    icon: Mail,
    description: 'Envia sequências frias de cadências utilizando o e-mail corporativo do próprio vendedor.',
    fields: [
      {
        key: 'host',
        label: 'Servidor SMTP',
        type: 'text',
        placeholder: 'smtp.gmail.com, smtp.office365.com',
        required: true,
      },
      {
        key: 'port',
        label: 'Porta SMTP',
        type: 'number',
        placeholder: '587 ou 465',
        defaultValue: '587',
        required: true,
      },
      {
        key: 'user',
        label: 'Usuário / E-mail Remetente',
        type: 'text',
        placeholder: 'voce@suaempresa.com.br',
        required: true,
      },
      {
        key: 'password',
        label: 'Senha de Aplicativo',
        type: 'password',
        placeholder: 'Senha de app gerada no Google/Outlook',
        required: true,
      },
      {
        key: 'fromName',
        label: 'Nome de Exibição',
        type: 'text',
        placeholder: 'Paulo da WooTech',
      },
    ],
  },
  {
    type: 'imap',
    name: 'E-mail Inbound (IMAP)',
    category: 'Comunicação Multicanal',
    icon: Inbox,
    description: 'Monitora respostas de e-mail dos leads para parar cadências e atualizar o Inbox.',
    fields: [
      {
        key: 'host',
        label: 'Servidor IMAP',
        type: 'text',
        placeholder: 'imap.gmail.com, outlook.office365.com',
        required: true,
      },
      {
        key: 'port',
        label: 'Porta IMAP',
        type: 'number',
        placeholder: '993',
        defaultValue: '993',
        required: true,
      },
      {
        key: 'user',
        label: 'Usuário / E-mail',
        type: 'text',
        placeholder: 'voce@suaempresa.com.br',
        required: true,
      },
      {
        key: 'password',
        label: 'Senha de Aplicativo',
        type: 'password',
        required: true,
      },
    ],
  },
  {
    type: 'calendar',
    name: 'Calendário de Agendamento Comercial',
    category: 'Vendas & SDR',
    icon: Calendar,
    description: 'Link onde o agente SDR direciona o lead qualificado para marcar demonstrações.',
    fields: [
      {
        key: 'bookingUrl',
        label: 'Link de Agendamento da Equipe',
        type: 'text',
        placeholder: 'https://cal.com/sua-empresa/demo ou Calendly',
        helperText: 'Insira a URL pública do seu Cal.com, Calendly ou Google Calendar.',
        required: true,
      },
    ],
  },
  {
    type: 'webhook',
    name: 'Webhooks Externos de Eventos',
    category: 'Automações & Webhooks',
    icon: Webhook,
    description: 'Notifica seu ERP ou ferramenta externa quando novos leads forem qualificados.',
    fields: [
      {
        key: 'url',
        label: 'URL de Destino do Webhook',
        type: 'text',
        placeholder: 'https://webhook.site/... ou seu endpoint',
        required: true,
      },
      {
        key: 'secret',
        label: 'Segredo HMAC (Opcional)',
        type: 'password',
        placeholder: 'Chave secreta para assinatura de payload',
      },
    ],
  },
];

export function IntegrationsTab() {
  const [integrations, setIntegrations] = useState<TenantIntegrationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [testingType, setTestingType] = useState<string | null>(null);
  const [modalSpec, setModalSpec] = useState<ProviderCardSpec | null>(null);
  const [formData, setFormData] = useState<Record<string, string>>({});
  const [showPassword, setShowPassword] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState(false);

  const loadIntegrations = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/account/integrations');
      const data = await res.json();
      if (res.ok) {
        setIntegrations(data.integrations || []);
      }
    } catch {
      toast.error('Erro ao carregar integrações cadastradas.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadIntegrations();
  }, [loadIntegrations]);

  const handleOpenConfig = (spec: ProviderCardSpec) => {
    setModalSpec(spec);
    const existing = integrations.find((i) => i.providerType === spec.type);
    const initial: Record<string, string> = {};

    spec.fields.forEach((f) => {
      if (existing) {
        const val = existing.config[f.key] ?? existing.credentialsMasked[f.key];
        initial[f.key] = val !== undefined ? String(val) : f.defaultValue || '';
      } else {
        initial[f.key] = f.defaultValue || '';
      }
    });

    setFormData(initial);
  };

  const handleSave = async () => {
    if (!modalSpec) return;

    // Validate required fields
    for (const f of modalSpec.fields) {
      if (f.required && !formData[f.key]?.trim()) {
        toast.error(`O campo "${f.label}" é obrigatório.`);
        return;
      }
    }

    setSaving(true);
    try {
      const credentials: Record<string, unknown> = {};
      const config: Record<string, unknown> = {};

      modalSpec.fields.forEach((f) => {
        const val = formData[f.key];
        if (f.type === 'password' || f.key === 'apiKey' || f.key === 'password' || f.key === 'secret') {
          // If the user didn't change the masked password (e.g. "sk-p…5678"), don't overwrite if existing
          if (!val?.includes('…')) {
            credentials[f.key] = val;
          }
        } else if (f.type === 'number') {
          config[f.key] = Number(val);
        } else {
          config[f.key] = val;
        }
      });

      const res = await fetch('/api/account/integrations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          providerType: modalSpec.type,
          providerName: modalSpec.name,
          credentials,
          config,
        }),
      });

      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || 'Falha ao salvar integração.');
      }

      toast.success(`${modalSpec.name} salva com sucesso!`);
      setModalSpec(null);
      await loadIntegrations();

      // Trigger automatic probe test right after saving
      handleTest(modalSpec.type);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async (providerType: IntegrationProviderType) => {
    setTestingType(providerType);
    try {
      const res = await fetch('/api/account/integrations/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ providerType }),
      });

      const json = await res.json();
      if (json.ok) {
        toast.success(json.message);
      } else {
        toast.error(json.message || 'Falha na validação da conexão.');
      }
      await loadIntegrations();
    } catch {
      toast.error('Erro ao conectar com o serviço de teste.');
    } finally {
      setTestingType(null);
    }
  };

  const handleDelete = async (providerType: IntegrationProviderType) => {
    if (!confirm('Deseja realmente remover esta integração da sua empresa?')) return;

    try {
      const res = await fetch(`/api/account/integrations/${providerType}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error('Falha ao excluir.');
      toast.success('Integração removida.');
      await loadIntegrations();
    } catch {
      toast.error('Erro ao remover integração.');
    }
  };

  const getStatusBadge = (status?: IntegrationStatus) => {
    switch (status) {
      case 'active':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
            <CheckCircle2 className="h-3.5 w-3.5" /> Ativa & Validada
          </span>
        );
      case 'error':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-rose-500/10 text-rose-600 border border-rose-500/20">
            <XCircle className="h-3.5 w-3.5" /> Erro de Conexão
          </span>
        );
      case 'untested':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-amber-500/10 text-amber-600 border border-amber-500/20">
            <AlertTriangle className="h-3.5 w-3.5" /> Salva (Não testada)
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-muted text-muted-foreground border border-border/40">
            <HelpCircle className="h-3.5 w-3.5" /> Não configurada
          </span>
        );
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner Header */}
      <div className="p-5 rounded-2xl bg-gradient-to-r from-primary/10 via-amber-500/5 to-transparent border border-primary/20">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <KeyRound className="h-5 w-5 text-primary" />
              <h2 className="text-lg font-bold text-foreground">
                Central de Integrações e Variáveis por Empresa
              </h2>
            </div>
            <p className="mt-1 text-sm text-muted-foreground max-w-3xl">
              Cadastre e gerencie individualmente as chaves de API, contas de e-mail e provedores de IA da sua empresa. Todos os segredos são protegidos com <strong>criptografia autenticada AES-256-GCM</strong> diretamente no banco de dados.
            </p>
          </div>
          <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-3 py-1.5 rounded-lg border border-emerald-500/20">
              <ShieldCheck className="h-4 w-4" /> Isolamento por Tenant Ativo
            </div>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center p-16">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {PROVIDER_SPECS.map((spec) => {
            const current = integrations.find((i) => i.providerType === spec.type);
            const Icon = spec.icon;
            const isTesting = testingType === spec.type;

            return (
              <div
                key={spec.type}
                className="flex flex-col justify-between p-5 rounded-2xl border border-border/70 bg-card hover:border-primary/40 transition-all shadow-xs"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="p-2.5 rounded-xl bg-primary/10 text-primary">
                        <Icon className="h-5 w-5" />
                      </div>
                      <div>
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                          {spec.category}
                        </span>
                        <h3 className="font-semibold text-foreground text-sm leading-tight">
                          {spec.name}
                        </h3>
                      </div>
                    </div>
                  </div>

                  <p className="mt-3 text-xs text-muted-foreground leading-relaxed">
                    {spec.description}
                  </p>

                  <div className="mt-4 pt-3 border-t border-border/50 flex flex-col gap-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-muted-foreground">Status:</span>
                      {getStatusBadge(current?.status)}
                    </div>

                    {current?.lastTestedAt && (
                      <div className="text-[11px] text-muted-foreground flex justify-between">
                        <span>Último teste:</span>
                        <span>{new Date(current.lastTestedAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' })}</span>
                      </div>
                    )}

                    {current?.lastError && (
                      <div className="mt-1 p-2 rounded-lg bg-rose-500/10 border border-rose-500/20 text-[11px] text-rose-600 dark:text-rose-400 break-words line-clamp-2">
                        {current.lastError}
                      </div>
                    )}
                  </div>
                </div>

                <div className="mt-5 pt-3 border-t border-border/50 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleOpenConfig(spec)}
                      className="text-xs h-8"
                    >
                      {current ? 'Editar' : 'Configurar'}
                    </Button>

                    {current && (
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={isTesting}
                        onClick={() => handleTest(spec.type)}
                        className="text-xs h-8 text-primary hover:text-primary"
                        title="Testar Conexão em tempo real"
                      >
                        {isTesting ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <RefreshCw className="h-3.5 w-3.5 mr-1" />
                        )}
                        Testar
                      </Button>
                    )}
                  </div>

                  {current && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => handleDelete(spec.type)}
                      className="text-xs h-8 text-muted-foreground hover:text-destructive px-2"
                      title="Remover configuração"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Edit / Config Modal */}
      {modalSpec && (
        <Dialog open={true} onOpenChange={() => setModalSpec(null)}>
          <DialogContent className="max-w-md sm:max-w-lg">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <modalSpec.icon className="h-5 w-5 text-primary" />
                Configurar {modalSpec.name}
              </DialogTitle>
              <DialogDescription>
                {modalSpec.description}
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-3">
              {modalSpec.fields.map((field) => (
                <div key={field.key} className="space-y-1.5">
                  <Label htmlFor={field.key} className="text-xs font-semibold">
                    {field.label} {field.required && <span className="text-destructive">*</span>}
                  </Label>

                  {field.type === 'select' ? (
                    <select
                      id={field.key}
                      value={formData[field.key] || ''}
                      onChange={(e) =>
                        setFormData((prev) => ({ ...prev, [field.key]: e.target.value }))
                      }
                      className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                    >
                      {field.options?.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  ) : field.type === 'password' ? (
                    <div className="relative">
                      <Input
                        id={field.key}
                        type={showPassword[field.key] ? 'text' : 'password'}
                        placeholder={field.placeholder}
                        value={formData[field.key] || ''}
                        onChange={(e) =>
                          setFormData((prev) => ({ ...prev, [field.key]: e.target.value }))
                        }
                        className="pr-10 text-sm font-mono"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setShowPassword((prev) => ({ ...prev, [field.key]: !prev[field.key] }))
                        }
                        className="absolute right-3 top-2.5 text-muted-foreground hover:text-foreground"
                      >
                        {showPassword[field.key] ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  ) : (
                    <Input
                      id={field.key}
                      type={field.type}
                      placeholder={field.placeholder}
                      value={formData[field.key] || ''}
                      onChange={(e) =>
                        setFormData((prev) => ({ ...prev, [field.key]: e.target.value }))
                      }
                      className="text-sm"
                    />
                  )}

                  {field.helperText && (
                    <p className="text-[11px] text-muted-foreground">{field.helperText}</p>
                  )}
                </div>
              ))}

              <div className="p-3 rounded-lg bg-muted/60 border border-border/50 text-xs text-muted-foreground flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
                <span>As credenciais são gravadas com criptografia simétrica AES-256 vinculada à sua conta.</span>
              </div>
            </div>

            <DialogFooter>
              <Button variant="outline" onClick={() => setModalSpec(null)} disabled={saving}>
                Cancelar
              </Button>
              <Button onClick={handleSave} disabled={saving} className="bg-primary text-primary-foreground">
                {saving ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" /> Salvando...
                  </>
                ) : (
                  'Salvar Configuração'
                )}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
