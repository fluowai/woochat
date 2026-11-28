import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import Link from 'next/link';

const API_HOST = 'minhaapi.wootech.com.br';

function WooApiLanding() {
  return (
    <main className="min-h-screen bg-[#07111f] text-white">
      <div className="mx-auto max-w-6xl px-6 py-6 lg:px-10">
        <header className="flex items-center justify-between">
          <Link href="/" className="text-xl font-semibold tracking-tight">
            Woo<span className="text-[#ff7a45]">API</span>
          </Link>
          <nav className="flex items-center gap-3 text-sm">
            <a href="#documentation" className="hidden text-slate-300 transition hover:text-white sm:inline">
              Documentação
            </a>
            <a href="/login" className="rounded-full border border-white/15 px-4 py-2 text-slate-200 transition hover:border-white/35 hover:text-white">
              Entrar
            </a>
          </nav>
        </header>

        <section className="grid gap-14 pb-20 pt-24 lg:grid-cols-[1.1fr_.9fr] lg:items-center lg:pb-28 lg:pt-32">
          <div>
            <p className="mb-5 text-sm font-semibold uppercase tracking-[0.22em] text-[#ff9b6d]">
              API de WhatsApp da Wootech
            </p>
            <h1 className="max-w-3xl text-5xl font-semibold leading-[1.04] tracking-[-0.04em] sm:text-6xl">
              Conecte seu sistema ao WhatsApp sem construir a infraestrutura do zero.
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-8 text-slate-300">
              Envie mensagens, receba eventos e integre seus fluxos com uma API REST pronta, chaves seguras e webhooks em tempo real.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <a href="/signup" className="rounded-full bg-[#ff7043] px-6 py-3 font-semibold text-white transition hover:bg-[#ff855e]">
                Começar agora
              </a>
              <a href="#documentation" className="rounded-full border border-white/15 px-6 py-3 font-semibold text-slate-200 transition hover:border-white/35 hover:text-white">
                Ver como funciona
              </a>
            </div>
            <p className="mt-5 text-sm text-slate-400">Um produto dedicado. Nada de CRM, automações ou módulos extras.</p>
          </div>

          <div className="rounded-3xl border border-white/10 bg-white/[0.06] p-5 shadow-2xl shadow-black/20">
            <div className="rounded-2xl border border-white/10 bg-[#0d1b2d] p-5 font-mono text-sm leading-7 text-slate-300">
              <div className="mb-4 flex items-center gap-2 text-xs text-slate-500">
                <span className="size-2 rounded-full bg-[#ff7043]" /> POST /api/v1/messages
              </div>
              <p><span className="text-[#ff9b6d]">Authorization:</span> Bearer wooapi_live_...</p>
              <p><span className="text-[#ff9b6d]">Content-Type:</span> application/json</p>
              <p className="mt-4 text-slate-500">{'{'} </p>
              <p className="pl-4"><span className="text-[#8ed1c7]">&quot;to&quot;</span>: <span className="text-amber-200">&quot;+5511999999999&quot;</span>,</p>
              <p className="pl-4"><span className="text-[#8ed1c7]">&quot;type&quot;</span>: <span className="text-amber-200">&quot;text&quot;</span>,</p>
              <p className="pl-4"><span className="text-[#8ed1c7]">&quot;text&quot;</span>: <span className="text-amber-200">&quot;Olá!&quot;</span></p>
              <p className="text-slate-500">{'}'}</p>
            </div>
            <div className="mt-5 grid grid-cols-3 gap-3 text-center text-xs text-slate-400">
              <div><strong className="block text-lg text-white">REST</strong>API simples</div>
              <div><strong className="block text-lg text-white">HMAC</strong>Webhooks seguros</div>
              <div><strong className="block text-lg text-white">24/7</strong>Infraestrutura</div>
            </div>
          </div>
        </section>

        <section id="documentation" className="border-t border-white/10 py-16">
          <div className="grid gap-8 md:grid-cols-3">
            {[
              ['Integre em minutos', 'Use cURL, Node.js, PHP, Python ou qualquer aplicação HTTP.'],
              ['Eventos em tempo real', 'Receba mensagens, status e conversas por webhooks assinados.'],
              ['Controle no painel', 'Gerencie chaves, conexões, limites e consumo em um único lugar.'],
            ].map(([title, description]) => (
              <article key={title}>
                <h2 className="text-lg font-semibold">{title}</h2>
                <p className="mt-2 leading-7 text-slate-400">{description}</p>
              </article>
            ))}
          </div>
        </section>

        <footer className="border-t border-white/10 py-6 text-sm text-slate-500">
          WooAPI é um serviço da Wootech. API, webhooks e conexão WhatsApp em um produto dedicado.
        </footer>
      </div>
    </main>
  );
}

export default async function RootPage() {
  const host = (await headers()).get('host')?.split(':')[0].toLowerCase();
  if (host === API_HOST) return <WooApiLanding />;
  redirect('/dashboard');
}
