'use client';

import { useState, useEffect } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {
  Copy,
  Check,
  ExternalLink,
  QrCode as QrCodeIcon,
  Code2,
  Globe,
  Share2,
  Sparkles,
  Smartphone,
  Eye,
  GitBranch,
} from 'lucide-react';
import { toast } from 'sonner';
import QRCode from 'qrcode';
import type { FlowRow } from '@/lib/flows/types';
import { PipelineDestinationModal } from './pipeline-destination-modal';

interface ShareModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  flow: FlowRow;
}

export function ShareModal({ open, onOpenChange, flow }: ShareModalProps) {
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedEmbed, setCopiedEmbed] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [activeTab, setActiveTab] = useState<'link' | 'qr' | 'embed'>('link');
  const [showPipelineModal, setShowPipelineModal] = useState(false);

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const publicUrl = `${origin}/bot/${flow.id}`;
  const embedCode = `<iframe\n  src="${publicUrl}"\n  width="100%"\n  height="650"\n  style="border: none; border-radius: 16px; box-shadow: 0 10px 30px rgba(0,0,0,0.1);"\n  allow="microphone"\n></iframe>`;

  useEffect(() => {
    if (open && publicUrl) {
      QRCode.toDataURL(publicUrl, {
        width: 300,
        margin: 2,
        color: {
          dark: '#0f172a',
          light: '#ffffff',
        },
      })
        .then((url) => setQrDataUrl(url))
        .catch(() => {});
    }
  }, [open, publicUrl]);

  const handleCopyLink = () => {
    if (!publicUrl) return;
    navigator.clipboard.writeText(publicUrl);
    setCopiedLink(true);
    toast.success('Link do funil copiado para a área de transferência!');
    setTimeout(() => setCopiedLink(false), 2500);
  };

  const handleCopyEmbed = () => {
    navigator.clipboard.writeText(embedCode);
    setCopiedEmbed(true);
    toast.success('Código de incorporação copiado!');
    setTimeout(() => setCopiedEmbed(false), 2500);
  };

  const handleOpenPreview = () => {
    window.open(publicUrl, '_blank');
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl border-border bg-card p-6 shadow-2xl">
        <DialogHeader className="pb-3 border-b border-border/60">
          <div className="flex items-center gap-2.5 mb-1">
            <div className="size-9 rounded-xl bg-primary/10 text-primary border border-primary/20 flex items-center justify-center">
              <Share2 className="size-4" />
            </div>
            <div>
              <DialogTitle className="text-lg font-bold text-foreground flex items-center gap-2">
                <span>Compartilhar Funil de Atendimento</span>
                <Badge variant="outline" className="border-emerald-500/30 bg-emerald-500/10 text-emerald-400 text-[10px]">
                  Web Chat Público
                </Badge>
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground">
                Envie o link para leads ou incorpore o chat conversacional diretamente em seu site.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {/* Tab switchers */}
        <div className="grid grid-cols-3 gap-1 rounded-xl bg-muted/50 p-1 text-xs border border-border/60">
          <button
            type="button"
            onClick={() => setActiveTab('link')}
            className={`flex items-center justify-center gap-2 py-2 rounded-lg font-medium transition-all ${
              activeTab === 'link'
                ? 'bg-background text-foreground shadow-xs ring-1 ring-border/80'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <Globe className="size-3.5" />
            <span>Link Direto</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('qr')}
            className={`flex items-center justify-center gap-2 py-2 rounded-lg font-medium transition-all ${
              activeTab === 'qr'
                ? 'bg-background text-foreground shadow-xs ring-1 ring-border/80'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <QrCodeIcon className="size-3.5" />
            <span>QR Code</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('embed')}
            className={`flex items-center justify-center gap-2 py-2 rounded-lg font-medium transition-all ${
              activeTab === 'embed'
                ? 'bg-background text-foreground shadow-xs ring-1 ring-border/80'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <Code2 className="size-3.5" />
            <span>Incorporar (Embed)</span>
          </button>
        </div>

        {/* TAB 1: LINK DIRETO */}
        {activeTab === 'link' && (
          <div className="space-y-4 pt-2">
            <div className="space-y-2">
              <Label className="text-xs font-semibold text-foreground">
                URL Pública do Chat
              </Label>
              <div className="flex items-center gap-2">
                <Input
                  readOnly
                  value={publicUrl}
                  className="font-mono text-xs bg-muted/40 select-all"
                />
                <Button
                  type="button"
                  onClick={handleCopyLink}
                  className="gap-1.5 shrink-0 text-xs bg-primary hover:bg-primary/90 text-primary-foreground shadow-xs"
                >
                  {copiedLink ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                  {copiedLink ? 'Copiado!' : 'Copiar'}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={handleOpenPreview}
                  className="shrink-0 text-muted-foreground hover:text-foreground"
                  title="Abrir em nova aba"
                >
                  <ExternalLink className="size-4" />
                </Button>
              </div>
            </div>

            <div className="p-3.5 rounded-xl border border-emerald-500/30 bg-emerald-500/5 text-xs text-muted-foreground space-y-1">
              <div className="flex items-center gap-1.5 font-semibold text-emerald-400">
                <Sparkles className="size-3.5" />
                <span>Pronto para Compartilhamento</span>
              </div>
              <p className="text-[11px] leading-relaxed">
                Este link pode ser enviado por WhatsApp, redes sociais, email ou colocado em anúncios. O lead abrirá um chat interativo com a experiência completa do seu funil.
              </p>
            </div>
          </div>
        )}

        {/* TAB 2: QR CODE */}
        {activeTab === 'qr' && (
          <div className="flex flex-col items-center justify-center space-y-4 py-2">
            {qrDataUrl ? (
              <div className="p-4 bg-white rounded-2xl border border-border shadow-md">
                <img
                  src={qrDataUrl}
                  alt={`QR Code para ${flow.name}`}
                  className="w-48 h-48 object-contain"
                />
              </div>
            ) : (
              <div className="w-48 h-48 rounded-2xl bg-muted/40 animate-pulse flex items-center justify-center text-xs text-muted-foreground">
                Gerando QR Code...
              </div>
            )}

            <div className="text-center space-y-1">
              <p className="text-xs font-semibold text-foreground">
                Escaneie com a câmera do celular
              </p>
              <p className="text-[11px] text-muted-foreground max-w-sm">
                Ideal para cartões de visita, pontos de venda físicos, eventos e materiais impressos.
              </p>
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                const a = document.createElement('a');
                a.href = qrDataUrl;
                a.download = `qrcode-${flow.name.toLowerCase().replace(/\s+/g, '-')}.png`;
                a.click();
              }}
              className="text-xs gap-1.5"
            >
              <QrCodeIcon className="size-3.5" />
              Baixar Imagem do QR Code
            </Button>
          </div>
        )}

        {/* TAB 3: INCORPORAR (EMBED) */}
        {activeTab === 'embed' && (
          <div className="space-y-4 pt-2">
            <div className="space-y-2">
              <Label className="text-xs font-semibold text-foreground">
                Código Iframe para Sites e Landing Pages
              </Label>
              <div className="relative">
                <textarea
                  readOnly
                  rows={4}
                  value={embedCode}
                  className="w-full font-mono text-[11px] bg-muted/50 p-3 rounded-xl border border-border resize-none select-all text-foreground"
                />
              </div>
            </div>

            <div className="flex items-center justify-between">
              <p className="text-[11px] text-muted-foreground">
                Cole este código no HTML do seu site, WordPress, Webflow ou Elementor.
              </p>
              <Button
                type="button"
                size="sm"
                onClick={handleCopyEmbed}
                className="gap-1.5 text-xs bg-primary hover:bg-primary/90 text-primary-foreground shrink-0 shadow-xs"
              >
                {copiedEmbed ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                {copiedEmbed ? 'Copiado!' : 'Copiar Código'}
              </Button>
            </div>
          </div>
        )}

        {/* Pipeline destination card */}
        <div className="p-3 rounded-xl border border-blue-500/30 bg-blue-500/5 flex items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="size-8 rounded-lg bg-blue-500/15 text-blue-400 flex items-center justify-center shrink-0">
              <GitBranch className="size-4" />
            </div>
            <div className="min-w-0">
              <h5 className="font-semibold text-foreground truncate">
                Funil do Pipeline de Destino
              </h5>
              <p className="text-[11px] text-muted-foreground truncate">
                Configure qual pipeline e etapa receberão os leads capturados por este link.
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setShowPipelineModal(true)}
            className="text-xs h-8 shrink-0 border-blue-500/40 text-blue-400 hover:bg-blue-500/10 shadow-2xs"
          >
            Escolher Funil
          </Button>
        </div>

        {/* Footer */}
        <div className="pt-3 border-t border-border/60 flex items-center justify-between">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleOpenPreview}
            className="text-xs gap-1.5 text-primary hover:bg-primary/10"
          >
            <Eye className="size-3.5" />
            Testar em Tela Cheia
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
            className="text-xs"
          >
            Fechar
          </Button>
        </div>
      </DialogContent>

      <PipelineDestinationModal
        open={showPipelineModal}
        onOpenChange={setShowPipelineModal}
        flowId={flow.id}
        initialPipelineId={(flow.trigger_config as any)?.pipeline_id}
        initialStageId={(flow.trigger_config as any)?.stage_id}
        initialChannelId={(flow.trigger_config as any)?.channel_id}
        initialAutoCreateDeal={(flow.trigger_config as any)?.auto_create_deal ?? true}
      />
    </Dialog>
  );
}
