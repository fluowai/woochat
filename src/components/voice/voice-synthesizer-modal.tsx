"use client";

import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Loader2, Mic, Play, Send, Sparkles, Volume2 } from "lucide-react";
import { DEFAULT_VOICE_PROFILES, type VoiceProfile } from "@/lib/voice/voicebox-client";
import { WootechLogo } from "@/components/brand/wootech-logo";
import { toast } from "sonner";

interface VoiceSynthesizerModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAudioGenerated: (audioUrl: string) => void;
  initialText?: string;
}

export function VoiceSynthesizerModal({
  open,
  onOpenChange,
  onAudioGenerated,
  initialText = "",
}: VoiceSynthesizerModalProps) {
  const [text, setText] = useState(initialText);
  const [selectedVoice, setSelectedVoice] = useState<string>(DEFAULT_VOICE_PROFILES[0].id);
  const [generating, setGenerating] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const handleGenerate = async () => {
    if (!text.trim()) {
      toast.error("Digite o texto a ser sintetizado");
      return;
    }

    try {
      setGenerating(true);
      const res = await fetch("/api/voice/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, voiceId: selectedVoice }),
      });

      if (!res.ok) {
        throw new Error("Falha ao sintetizar áudio");
      }

      const data = await res.json();
      if (data.audioUrl) {
        setPreviewUrl(data.audioUrl);
        toast.success("Áudio sintetizado com sucesso!");
      }
    } catch {
      toast.error("Erro ao gerar áudio com Voicebox");
    } finally {
      setGenerating(false);
    }
  };

  const handleSend = () => {
    if (!previewUrl) return;
    onAudioGenerated(previewUrl);
    onOpenChange(false);
    setPreviewUrl(null);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg border-border bg-card p-6 shadow-2xl">
        <DialogHeader className="items-center text-center pb-2">
          <div className="mb-1">
            <WootechLogo variant="horizontal" size="sm" showTagline={false} />
          </div>
          <DialogTitle className="text-xl font-bold text-foreground flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-primary" />
            Sintetizador de Voz Wootech AI
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            Converta seu texto em áudio realista do WhatsApp usando clonagem de voz do Voicebox
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 my-2">
          {/* Text input */}
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold text-foreground">
              Mensagem a ser falada:
            </Label>
            <Textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Olá! Como posso ajudar você hoje com os imóveis disponíveis?..."
              className="min-h-24 resize-none bg-background text-sm border-border focus-visible:ring-primary"
            />
          </div>

          {/* Voice selector */}
          <div className="space-y-2">
            <Label className="text-xs font-semibold text-foreground">
              Perfil de Voz (Voicebox Engine):
            </Label>
            <RadioGroup
              value={selectedVoice}
              onValueChange={setSelectedVoice}
              className="grid grid-cols-1 gap-2"
            >
              {DEFAULT_VOICE_PROFILES.map((profile) => (
                <label
                  key={profile.id}
                  htmlFor={profile.id}
                  className={`flex items-center justify-between p-3 rounded-xl border cursor-pointer transition-colors ${
                    selectedVoice === profile.id
                      ? "border-primary bg-primary/5 text-foreground ring-1 ring-primary/20"
                      : "border-border bg-background/50 hover:bg-muted text-muted-foreground"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <RadioGroupItem value={profile.id} id={profile.id} />
                    <div className="flex flex-col">
                      <span className="text-xs font-bold text-foreground flex items-center gap-1.5">
                        <Volume2 className="h-3.5 w-3.5 text-primary" />
                        {profile.name}
                        {profile.isCloned && (
                          <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-orange-500/10 text-primary font-semibold">
                            Clonada
                          </span>
                        )}
                      </span>
                      <span className="text-[11px] text-muted-foreground">
                        {profile.description}
                      </span>
                    </div>
                  </div>
                </label>
              ))}
            </RadioGroup>
          </div>

          {/* Audio Preview if generated */}
          {previewUrl && (
            <div className="p-3 rounded-xl bg-primary/5 border border-primary/20 flex flex-col gap-2 animate-in fade-in">
              <span className="text-xs font-semibold text-primary flex items-center gap-1">
                <Play className="h-3.5 w-3.5 fill-current" />
                Pré-visualização do Áudio:
              </span>
              {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
              <audio src={previewUrl} controls className="w-full h-8" />
            </div>
          )}
        </div>

        {/* Modal Actions */}
        <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
          <Button
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
            className="text-xs"
          >
            Cancelar
          </Button>

          {!previewUrl ? (
            <Button
              size="sm"
              onClick={handleGenerate}
              disabled={generating || !text.trim()}
              className="bg-primary text-primary-foreground hover:bg-primary/90 text-xs flex items-center gap-2"
            >
              {generating ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Sintetizando...
                </>
              ) : (
                <>
                  <Mic className="h-3.5 w-3.5" />
                  Gerar Áudio
                </>
              )}
            </Button>
          ) : (
            <Button
              size="sm"
              onClick={handleSend}
              className="bg-primary text-primary-foreground hover:bg-primary/90 text-xs flex items-center gap-2"
            >
              <Send className="h-3.5 w-3.5" />
              Inserir no Chat
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
