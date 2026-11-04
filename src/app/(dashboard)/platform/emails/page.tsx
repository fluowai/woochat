'use client';

import Link from 'next/link';
import { useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  Mail,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

const templates = [
  {
    id: 'verification',
    title: 'Confirmação de e-mail',
    description: 'Ativação de novas contas e validação do endereço.',
  },
  {
    id: 'password_reset',
    title: 'Recuperação de senha',
    description: 'Link seguro para redefinir a senha em até 1 hora.',
  },
  {
    id: 'invitation',
    title: 'Convite de equipe',
    description: 'Acesso de novos membros à conta da empresa.',
  },
] as const;

export default function PlatformEmailsPage() {
  const [to, setTo] = useState('');
  const [kind, setKind] =
    useState<(typeof templates)[number]['id']>('password_reset');
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);

  async function sendTest() {
    setFeedback(null);
    setSending(true);
    try {
      const response = await fetch('/api/platform/emails/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ to, kind }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok)
        throw new Error(data.error || 'Não foi possível enviar o e-mail.');
      setFeedback({ ok: true, text: 'E-mail de teste enviado com sucesso.' });
    } catch (error) {
      setFeedback({
        ok: false,
        text: error instanceof Error ? error.message : 'Falha no envio.',
      });
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <Link
            href="/platform"
            className="text-muted-foreground hover:text-foreground mb-3 inline-flex items-center gap-1 text-xs"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Voltar à plataforma
          </Link>
          <div className="flex items-center gap-2">
            <Mail className="text-primary h-6 w-6" />
            <h1 className="text-2xl font-bold tracking-tight">
              E-mails transacionais
            </h1>
          </div>
          <p className="text-muted-foreground mt-1 text-sm">
            Gerencie os envios automáticos de autenticação e operação.
          </p>
        </div>
        <Badge className="w-fit gap-1.5 border-emerald-500/30 bg-emerald-500/10 text-emerald-600">
          <CheckCircle2 className="h-3.5 w-3.5" /> Resend integrado
        </Badge>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Provedor</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xl font-semibold">Resend</p>
            <p className="text-muted-foreground mt-1 text-xs">
              SDK instalado e usado no servidor
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Remetente</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="truncate text-xl font-semibold">
              {process.env.NEXT_PUBLIC_BRAND_NAME || 'Wootech CRM'}
            </p>
            <p className="text-muted-foreground mt-1 text-xs">
              Definido por RESEND_FROM_EMAIL
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Segurança</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="flex items-center gap-1.5 text-xl font-semibold">
              <ShieldCheck className="h-5 w-5 text-emerald-500" /> Servidor
            </p>
            <p className="text-muted-foreground mt-1 text-xs">
              A chave nunca chega ao navegador
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Card>
          <CardHeader>
            <CardTitle>Templates ativos</CardTitle>
            <CardDescription>
              Fluxos atualmente conectados ao serviço de e-mail.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {templates.map((template) => (
              <button
                key={template.id}
                type="button"
                onClick={() => setKind(template.id)}
                className={`flex w-full items-start gap-3 rounded-xl border p-4 text-left transition-colors ${kind === template.id ? 'border-primary bg-primary/5' : 'border-border hover:bg-muted/40'}`}
              >
                <Mail className="text-primary mt-0.5 h-4 w-4" />
                <span>
                  <span className="block text-sm font-medium">
                    {template.title}
                  </span>
                  <span className="text-muted-foreground mt-1 block text-xs">
                    {template.description}
                  </span>
                </span>
                <Badge variant="outline" className="ml-auto text-[10px]">
                  Ativo
                </Badge>
              </button>
            ))}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Enviar teste</CardTitle>
            <CardDescription>
              Confirme domínio, remetente e layout antes de publicar.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="test-email">Destinatário</Label>
              <Input
                id="test-email"
                type="email"
                value={to}
                onChange={(event) => setTo(event.target.value)}
                placeholder="seu@email.com.br"
              />
            </div>
            <Button
              onClick={sendTest}
              disabled={sending || !to}
              className="w-full gap-2"
            >
              <Send className="h-4 w-4" />
              {sending ? 'Enviando…' : 'Enviar e-mail de teste'}
            </Button>
            {feedback && (
              <p
                className={`text-xs ${feedback.ok ? 'text-emerald-600' : 'text-destructive'}`}
              >
                {feedback.text}
              </p>
            )}
            <p className="text-muted-foreground text-xs">
              Requer o papel Mega Admin. O teste usa um link demonstrativo e não
              altera usuários.
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Configuração de produção</CardTitle>
          <CardDescription>
            Variáveis necessárias no ambiente do servidor.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 text-sm sm:flex-row sm:items-center sm:justify-between">
          <code className="bg-muted rounded-lg px-3 py-2 text-xs">
            RESEND_API_KEY · RESEND_FROM_EMAIL · RESEND_FROM_NAME
          </code>
          <a
            href="https://resend.com/domains"
            target="_blank"
            rel="noreferrer"
            className="text-primary inline-flex items-center gap-1 text-xs hover:underline"
          >
            Verificar domínio <ExternalLink className="h-3 w-3" />
          </a>
        </CardContent>
      </Card>
    </div>
  );
}
