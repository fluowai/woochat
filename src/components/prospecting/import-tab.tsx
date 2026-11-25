'use client';

import { FileSpreadsheet, Loader2, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface ImportTabProps {
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  importingFile: boolean;
  onFileUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
}

export function ImportTab({
  fileInputRef,
  importingFile,
  onFileUpload,
}: ImportTabProps) {
  return (
    <div className="p-8 rounded-2xl border border-dashed border-border/80 bg-card text-center space-y-4">
      <div className="mx-auto size-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center">
        <FileSpreadsheet className="h-6 w-6" />
      </div>

      <div>
        <h3 className="text-base font-bold text-foreground">
          Importe suas planilhas de Leads (Excel ou CSV)
        </h3>
        <p className="text-xs text-muted-foreground max-w-md mx-auto mt-1">
          Suporta arquivos <strong>.xlsx, .xls e .csv</strong>. Mapeia automaticamente colunas de Nome, Empresa, Telefone, WhatsApp, E-mail, CNPJ, Cidade e UF sem duplicar CNPJs.
        </p>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept=".xlsx,.xls,.csv"
        onChange={onFileUpload}
        className="hidden"
      />

      <Button
        onClick={() => fileInputRef.current?.click()}
        disabled={importingFile}
        className="bg-primary text-primary-foreground text-sm"
      >
        {importingFile ? (
          <>
            <Loader2 className="h-4 w-4 mr-2 animate-spin" /> Processando Planilha...
          </>
        ) : (
          <>
            <Upload className="h-4 w-4 mr-2" /> Selecionar Arquivo do Computador
          </>
        )}
      </Button>
    </div>
  );
}
