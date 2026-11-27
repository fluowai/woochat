'use client';

import { useState } from 'react';
import { Loader2, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/use-auth';
import { resolveSegment, type SegmentId } from '@/lib/segments';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { NichePicker } from './niche-picker';

export function NicheOnboardingModal() {
  const {
    needsNicheOnboarding,
    accountSegment,
    refreshProfile,
    refreshModules,
  } = useAuth();
  const [selected, setSelected] = useState<SegmentId>(accountSegment);
  const [saving, setSaving] = useState(false);

  if (!needsNicheOnboarding) return null;

  async function submitNiche(segmentId: SegmentId) {
    setSaving(true);
    try {
      const res = await fetch('/api/account/modules', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          segment: segmentId,
          applyPreset: true,
          completeOnboarding: true,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Não foi possível salvar o nicho.');
      }

      await Promise.all([refreshProfile(), refreshModules()]);
      toast.success(
        `Ambiente configurado para ${resolveSegment(segmentId).name}!`,
      );
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Erro ao configurar o ambiente.',
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={needsNicheOnboarding}>
      <DialogContent
        showCloseButton={false}
        className="max-h-[90vh] overflow-y-auto sm:max-w-2xl"
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg">
            <Sparkles className="size-5 text-primary" />
            Qual é o nicho do seu negócio?
          </DialogTitle>
          <DialogDescription>
            Vamos deixar o menu e o funil inicial prontos com apenas os módulos que fazem sentido para a sua operação. Você pode personalizar isso a qualquer momento em Configurações.
          </DialogDescription>
        </DialogHeader>

        <div className="py-2">
          <NichePicker
            value={selected}
            onChange={setSelected}
            disabled={saving}
            compact
          />
        </div>

        <DialogFooter className="gap-2 sm:justify-between">
          <Button
            type="button"
            variant="ghost"
            disabled={saving}
            onClick={() => void submitNiche('generico')}
          >
            Manter padrão
          </Button>
          <Button
            type="button"
            disabled={saving}
            onClick={() => void submitNiche(selected)}
            className="gap-2"
          >
            {saving ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Configurando...
              </>
            ) : (
              <>
                <Sparkles className="size-4" />
                Personalizar meu sistema
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
