'use client';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { SettingsPanelHead } from './settings-panel-head';

export function WhatsAppConfig() {
  return (
    <section className="space-y-6">
      <SettingsPanelHead
        title="WhatsApp"
        description="A conexão não oficial anterior foi removida. A integração WAHA será planejada separadamente."
      />
      <Card>
        <CardHeader><CardTitle>Integração em transição</CardTitle></CardHeader>
        <CardContent className="text-muted-foreground text-sm">
          A configuração do provedor estará disponível após a definição da arquitetura WAHA.
        </CardContent>
      </Card>
    </section>
  );
}
