'use client';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { SettingsPanelHead } from './settings-panel-head';

export function WhatsAppConfig() {
  return (
    <section className="space-y-6">
      <SettingsPanelHead
        title="WhatsApp"
        description="Gerencie a integração WooChat API e a conexão oficial da Meta."
      />
      <Card>
        <CardHeader><CardTitle>WooChat API</CardTitle></CardHeader>
        <CardContent className="text-muted-foreground text-sm">
          A conexão por QR Code usa a WooChat API. As credenciais e instâncias ficam disponíveis na área de Canais.
        </CardContent>
      </Card>
    </section>
  );
}
