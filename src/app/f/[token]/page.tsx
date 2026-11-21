import React from 'react';
import { getFormSessionByToken } from '@/lib/flows/form-sessions';
import { FormClient } from './form-client';
import { AlertCircle, CheckCircle2, Clock } from 'lucide-react';
import type { Metadata } from 'next';

export async function generateMetadata(
  props: { params: Promise<{ token: string }> }
): Promise<Metadata> {
  const { token } = await props.params;
  const session = await getFormSessionByToken(token);
  return {
    title: session ? `${session.title} — ${session.brand.name}` : 'Formulário — WACRM',
    description: session?.description || 'Preencha suas informações para prosseguir.',
  };
}

export default async function FormPage(
  props: { params: Promise<{ token: string }> }
) {
  const { token } = await props.params;
  const session = await getFormSessionByToken(token);

  if (!session) {
    return (
      <main className="min-h-screen bg-slate-50 dark:bg-zinc-950 flex flex-col items-center justify-center p-4">
        <div className="w-full max-w-md bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl shadow-sm p-6 text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-red-100 dark:bg-red-950/40 text-red-600 dark:text-red-400 mx-auto flex items-center justify-center">
            <AlertCircle className="w-6 h-6" />
          </div>
          <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            Formulário não encontrado
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            O link acessado é inválido ou não existe mais. Por favor, volte ao WhatsApp e solicite um novo formulário.
          </p>
        </div>
      </main>
    );
  }

  if (session.status === 'expired') {
    return (
      <main className="min-h-screen bg-slate-50 dark:bg-zinc-950 flex flex-col items-center justify-center p-4">
        <div className="w-full max-w-md bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl shadow-sm p-6 text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-amber-100 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 mx-auto flex items-center justify-center">
            <Clock className="w-6 h-6" />
          </div>
          <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            Formulário expirado
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            O prazo para preenchimento deste formulário expirou. Volte para a conversa no WhatsApp para receber um novo link atualizado.
          </p>
        </div>
      </main>
    );
  }

  if (session.status === 'submitted' && !session.resume_pending) {
    return (
      <main className="min-h-screen bg-slate-50 dark:bg-zinc-950 flex flex-col items-center justify-center p-4">
        <div className="w-full max-w-md bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl shadow-sm p-6 text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-emerald-100 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 mx-auto flex items-center justify-center">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            Formulário já enviado
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
              {session.resume_needs_review
                ? 'Suas respostas foram salvas. Volte ao WhatsApp para solicitar a continuação do atendimento.'
                : 'Suas respostas já foram recebidas.'}
          </p>
        </div>
      </main>
    );
  }

  return <FormClient session={session} />;
}
