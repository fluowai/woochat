import Link from 'next/link';
import { ArrowRight, Building2, Car, Gavel, HeartPulse } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { VERTICAL_MODULES } from '@/lib/verticals/catalog';

const icons = { real_estate: Building2, medical_clinic: HeartPulse, legal_services: Gavel, automotive: Car } as const;

export default function ModulesPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Módulos do negócio</h1>
        <p className="mt-1 text-sm text-muted-foreground">Escolha um módulo para organizar os dados e o atendimento do seu nicho.</p>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {VERTICAL_MODULES.map((module) => {
          const Icon = icons[module.code];
          return <Link href={`/modules/${module.slug}`} key={module.code} className="group">
            <Card className="h-full transition-colors group-hover:border-primary/50">
              <CardHeader className="flex flex-row items-start justify-between gap-4"><div><div className="mb-3 flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary"><Icon className="size-5" /></div><CardTitle>{module.name}</CardTitle></div><ArrowRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-1" /></CardHeader>
              <CardContent><p className="text-sm text-muted-foreground">{module.description}</p><p className="mt-4 text-xs font-medium text-primary">Cadastrar {module.recordLabel}s</p></CardContent>
            </Card>
          </Link>;
        })}
      </div>
    </div>
  );
}
