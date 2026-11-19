'use client';

import { useState, useRef } from 'react';
import { UploadCloud, FileJson, CheckCircle2, AlertCircle } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import { importFromTypebot } from '@/lib/flows/typebot-converter';
import type { BuilderNode } from './shared';

interface TypebotImportModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onFlowImported: (data: {
    name: string;
    trigger_config?: any;
    nodes: BuilderNode[];
  }) => void;
}

export function TypebotImportModal({
  open,
  onOpenChange,
  onFlowImported,
}: TypebotImportModalProps) {
  const [parsed, setParsed] = useState<{
    name: string;
    trigger_config?: any;
    nodes: BuilderNode[];
  } | null>(null);
  const [fileName, setFileName] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setFileName(file.name);
    setError(null);

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const json = JSON.parse(event.target?.result as string);
        const result = importFromTypebot(json);
        if (!result.nodes || result.nodes.length === 0) {
          throw new Error('Nenhum bloco compatível foi encontrado no arquivo Typebot.');
        }
        setParsed(result);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Arquivo JSON inválido.');
        setParsed(null);
      }
    };
    reader.readAsText(file);
  };

  const handleConfirm = () => {
    if (!parsed) return;
    onFlowImported(parsed);
    toast.success(`Funil "${parsed.name}" importado com sucesso! (${parsed.nodes.length} blocos)`);
    onOpenChange(false);
    setParsed(null);
    setFileName('');
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[520px] border-primary/20 bg-background/95 backdrop-blur-md">
        <DialogHeader>
          <div className="flex items-center gap-2 text-primary">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10">
              <FileJson className="h-5 w-5 text-primary" />
            </span>
            <DialogTitle className="text-xl font-bold">
              Importar Funil do Typebot (.json)
            </DialogTitle>
          </div>
          <DialogDescription className="text-muted-foreground pt-1">
            Selecione o arquivo exportado do Typebot. Todos os grupos, blocos de texto,
            botões, inputs e conexões serão convertidos automaticamente.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-4 py-3">
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleFileChange}
            className="hidden"
          />

          <div
            onClick={() => fileInputRef.current?.click()}
            className="flex cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed border-border/60 bg-muted/20 p-8 text-center transition hover:border-primary/50 hover:bg-primary/5"
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">
              <UploadCloud className="h-6 w-6" />
            </div>
            <div>
              <p className="text-sm font-semibold text-foreground">
                Clique para selecionar o arquivo Typebot (.json)
              </p>
              <p className="text-xs text-muted-foreground mt-0.5">
                Suporta esquemas Typebot v2, v3 e v6
              </p>
            </div>
            {fileName && (
              <span className="inline-flex items-center gap-1.5 rounded-md bg-muted px-2.5 py-1 text-xs font-mono text-foreground">
                <FileJson className="h-3.5 w-3.5 text-primary" />
                {fileName}
              </span>
            )}
          </div>

          {error && (
            <div className="flex items-center gap-2 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-400">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {parsed && (
            <div className="flex flex-col gap-2 rounded-lg border border-primary/30 bg-primary/5 p-3.5 text-xs text-foreground">
              <div className="flex items-center gap-2 font-semibold text-primary">
                <CheckCircle2 className="h-4 w-4" />
                <span>Arquivo reconhecido com sucesso!</span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-muted-foreground pt-1">
                <div>
                  <span className="font-medium text-foreground">Nome:</span> {parsed.name}
                </div>
                <div>
                  <span className="font-medium text-foreground">Blocos mapeados:</span> {parsed.nodes.length}
                </div>
              </div>
            </div>
          )}
        </div>

        <DialogFooter className="gap-2 sm:gap-0">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            Cancelar
          </Button>
          <Button
            type="button"
            onClick={handleConfirm}
            disabled={!parsed}
            className="bg-primary text-primary-foreground hover:bg-primary/90 font-medium"
          >
            Importar para o Canvas
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
