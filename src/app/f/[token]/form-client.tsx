'use client';

import React, { useState } from 'react';
import type { FormSessionPublicData } from '@/lib/flows/form-sessions';
import { CheckCircle2, Send, Smartphone, AlertCircle, Loader2 } from 'lucide-react';

export function FormClient({ session }: { session: FormSessionPublicData }) {
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const primaryColor = session.brand.primaryColor || '#FF6A00';

  const formatCpfCnpj = (value: string) => {
    const digits = value.replace(/\D/g, '');
    if (digits.length <= 11) {
      return digits
        .replace(/(\d{3})(\d)/, '$1.$2')
        .replace(/(\d{3})(\d)/, '$1.$2')
        .replace(/(\d{3})(\d{1,2})$/, '$1-$2')
        .slice(0, 14);
    }
    return digits
      .replace(/^(\d{2})(\d)/, '$1.$2')
      .replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3')
      .replace(/\.(\d{3})(\d)/, '.$1/$2')
      .replace(/(\d{4})(\d{1,2})$/, '$1-$2')
      .slice(0, 18);
  };

  const formatPhone = (value: string) => {
    const digits = value.replace(/\D/g, '');
    if (digits.length <= 10) {
      return digits
        .replace(/^(\d{2})(\d)/, '($1) $2')
        .replace(/(\d{4})(\d{1,4})$/, '$1-$2')
        .slice(0, 14);
    }
    return digits
      .replace(/^(\d{2})(\d)/, '($1) $2')
      .replace(/(\d{5})(\d{1,4})$/, '$1-$2')
      .slice(0, 15);
  };

  const handleFieldChange = (id: string, rawValue: string, type: string) => {
    let val = rawValue;
    if (type === 'cpf_cnpj') {
      val = formatCpfCnpj(String(rawValue));
    } else if (type === 'phone') {
      val = formatPhone(String(rawValue));
    }
    setAnswers((prev) => ({ ...prev, [id]: val }));
    if (error) setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    // Validação cliente de campos obrigatórios
    for (const field of session.resume_pending ? [] : session.schema) {
      if (field.required) {
        const val = answers[field.id];
        if (val === undefined || val === null || String(val).trim() === '') {
          setError(`Por favor, preencha o campo "${field.label}".`);
          return;
        }
      }
    }

    setSubmitting(true);
    try {
      const res = await fetch(`/api/flows/public/form/${session.token}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ answers }),
      });

      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(data?.error || 'Erro ao enviar respostas.');
      }

      setSubmitted(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha na conexão. Tente novamente.');
    } finally {
      setSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <main className="min-h-screen bg-slate-50 dark:bg-zinc-950 flex flex-col items-center justify-center p-4">
        <div className="w-full max-w-md bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-3xl shadow-lg p-8 text-center space-y-6 animate-in fade-in zoom-in-95 duration-300">
          <div
            className="w-16 h-16 rounded-full mx-auto flex items-center justify-center text-white shadow-md"
            style={{ backgroundColor: primaryColor }}
          >
            <CheckCircle2 className="w-9 h-9" />
          </div>

          <div className="space-y-2">
            <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
              Informações Recebidas!
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Obrigado por preencher. Seus dados foram salvos e a nossa conversa no WhatsApp continuará agora mesmo.
            </p>
          </div>

          <div className="pt-2">
            <button
              type="button"
              onClick={() => {
                if (typeof window !== 'undefined') {
                  window.close();
                  // Fallback se window.close() for bloqueado pelo navegador
                  window.history.back();
                }
              }}
              className="w-full py-3.5 px-6 rounded-2xl font-medium text-white shadow-sm flex items-center justify-center gap-2 transition-transform active:scale-[0.98]"
              style={{ backgroundColor: primaryColor }}
            >
              <Smartphone className="w-4 h-4" />
              <span>Voltar para o WhatsApp</span>
            </button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-50 dark:bg-zinc-950 flex flex-col items-center justify-start sm:justify-center p-4 sm:p-6 py-8">
      <div className="w-full max-w-md bg-white dark:bg-zinc-900 border border-slate-200/80 dark:border-zinc-800 rounded-3xl shadow-xl overflow-hidden">
        {/* Header com Branding */}
        <div className="p-6 pb-5 border-b border-slate-100 dark:border-zinc-800/80 bg-slate-50/50 dark:bg-zinc-900/50">
          <div className="flex items-center gap-3">
            {session.brand.logoUrl ? (
              <img
                src={session.brand.logoUrl}
                alt={session.brand.name}
                className="w-9 h-9 rounded-xl object-contain bg-white dark:bg-zinc-800 p-1 border border-slate-200 dark:border-zinc-700"
              />
            ) : (
              <div
                className="w-9 h-9 rounded-xl flex items-center justify-center text-white font-semibold text-sm shadow-sm"
                style={{ backgroundColor: primaryColor }}
              >
                {session.brand.name.slice(0, 1).toUpperCase()}
              </div>
            )}
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                {session.brand.name}
              </p>
              <h1 className="text-base font-bold text-slate-900 dark:text-slate-100 leading-tight">
                {session.title}
              </h1>
            </div>
          </div>
          {session.description && (
            <p className="mt-3 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              {session.description}
            </p>
          )}
        </div>

        {/* Formulário */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {session.resume_pending && (
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Suas respostas estão salvas. Você pode tentar continuar o atendimento.
            </p>
          )}
          {error && (
            <div className="p-3.5 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/50 flex items-start gap-2.5 text-xs text-red-600 dark:text-red-400">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {!session.resume_pending && session.schema.map((field) => (
            <div key={field.id} className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                {field.label}
                {field.required && <span className="text-red-500 ml-1">*</span>}
              </label>

              {field.type === 'select' ? (
                <select
                  value={answers[field.id] || ''}
                  onChange={(e) => handleFieldChange(field.id, e.target.value, field.type)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-800/80 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-offset-1 transition"
                  style={{ '--tw-ring-color': primaryColor } as React.CSSProperties}
                  required={field.required}
                >
                  <option value="">Selecione uma opção...</option>
                  {(field.options || []).map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              ) : field.type === 'radio' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                  {(field.options || []).map((opt) => {
                    const isSelected = answers[field.id] === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => handleFieldChange(field.id, opt.value, field.type)}
                        className={`px-3 py-2 text-xs font-medium rounded-xl border text-left transition flex items-center justify-between ${
                          isSelected
                            ? 'border-transparent text-white shadow-sm'
                            : 'border-slate-200 dark:border-zinc-700 bg-slate-50/50 dark:bg-zinc-800/50 text-slate-700 dark:text-slate-300'
                        }`}
                        style={isSelected ? { backgroundColor: primaryColor } : {}}
                      >
                        <span>{opt.label}</span>
                        {isSelected && <CheckCircle2 className="w-3.5 h-3.5" />}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <input
                  type={
                    field.type === 'email'
                      ? 'email'
                      : field.type === 'number'
                      ? 'number'
                      : field.type === 'date'
                      ? 'date'
                      : 'text'
                  }
                  value={answers[field.id] || ''}
                  onChange={(e) => handleFieldChange(field.id, e.target.value, field.type)}
                  placeholder={field.placeholder || `Digite ${field.label.toLowerCase()}...`}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-800/80 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-offset-1 transition"
                  style={{ '--tw-ring-color': primaryColor } as React.CSSProperties}
                  required={field.required}
                />
              )}
            </div>
          ))}

          <div className="pt-3">
            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 px-6 rounded-2xl font-semibold text-sm text-white shadow-md flex items-center justify-center gap-2 transition-all active:scale-[0.98] disabled:opacity-70 disabled:cursor-not-allowed"
              style={{ backgroundColor: primaryColor }}
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Enviando dados...</span>
                </>
              ) : (
                <>
                  <Send className="w-4 h-4" />
                  <span>{session.resume_pending ? 'Continuar atendimento' : session.submit_label || 'Enviar Informações'}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>

      <p className="mt-4 text-[11px] text-slate-400 dark:text-zinc-600 flex items-center gap-1">
        <span>Ambiente seguro protegido por</span>
        <span className="font-semibold text-slate-600 dark:text-zinc-400">{session.brand.name}</span>
      </p>
    </main>
  );
}
