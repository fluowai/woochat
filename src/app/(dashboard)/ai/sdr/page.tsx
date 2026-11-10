'use client';

import { ShieldCheck } from 'lucide-react';
import { SdrConfigTab } from '@/components/agents/sdr-config-tab';

export default function SdrPage() {
  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <div>
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-6 w-6 text-primary" />
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Agente SDR Autônomo & Agenda de Reuniões
          </h1>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          Configure qualificação BANT, playbook de contorno de objeções e agendamento direto em calendário integrado.
        </p>
      </div>

      <SdrConfigTab />
    </div>
  );
}
