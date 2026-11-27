'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, CreditCard, Loader2, Plus, ShieldAlert, CheckCircle2 } from 'lucide-react';
import { useAuth } from '@/hooks/use-auth';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';

type Connection = { id: string; scope_type: 'platform' | 'reseller'; reseller_id: string | null; provider: string; environment: string; status: string; last_tested_at: string | null; resellers?: { name?: string } | null };
type Reseller = { id: string; name: string };

export default function PaymentConnectionsPage() {
  const { isMegaAdmin, loading: authLoading } = useAuth();
  const [connections, setConnections] = useState<Connection[]>([]);
  const [resellers, setResellers] = useState<Reseller[]>([]);
  const [loading, setLoading] = useState(true);
  const [scope, setScope] = useState<'platform' | 'reseller'>('platform');
  const [resellerId, setResellerId] = useState('');
  const [provider, setProvider] = useState('mercadopago');
  const [environment, setEnvironment] = useState<'sandbox' | 'production'>('sandbox');
  const [token, setToken] = useState('');

  async function load() {
    setLoading(true);
    const [connectionResponse, resellerResponse] = await Promise.all([fetch('/api/platform/payment-connections', { cache: 'no-store' }), fetch('/api/platform/resellers', { cache: 'no-store' })]);
    const connectionPayload = await connectionResponse.json().catch(() => ({}));
    const resellerPayload = await resellerResponse.json().catch(() => ({}));
    if (connectionResponse.ok) setConnections(connectionPayload.connections ?? []); else toast.error(connectionPayload.error ?? 'Não foi possível carregar as conexões.');
    if (resellerResponse.ok) setResellers((resellerPayload.resellers ?? []).map((r: { id: string; name?: string; companyName?: string }) => ({ id: r.id, name: r.name ?? r.companyName ?? 'Revenda sem nome' })));
    setLoading(false);
  }
  useEffect(() => { if (!authLoading && isMegaAdmin) void load(); }, [authLoading, isMegaAdmin]);

  async function save() {
    if (scope === 'reseller' && !resellerId) return toast.error('Selecione uma revenda.');
    if (!token.trim()) return toast.error('Informe o token do provedor.');
    const response = await fetch('/api/platform/payment-connections', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ scope, resellerId: scope === 'reseller' ? resellerId : null, provider, environment, credentials: { accessToken: token } }) });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) return toast.error(payload.error ?? 'Não foi possível salvar.');
    toast.success('Conexão salva. Teste-a antes de ativar a cobrança.'); setToken(''); void load();
  }

  if (authLoading || loading) return <div className="flex h-96 items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>;
  if (!isMegaAdmin) return <div className="mx-auto max-w-2xl py-16 text-center"><ShieldAlert className="mx-auto mb-4 h-10 w-10 text-destructive" /><h1 className="text-2xl font-bold">Acesso Restrito ao Mega Admin</h1></div>;
  return <div className="space-y-6">
    <div><div className="mb-1 flex items-center gap-2 text-xs text-muted-foreground"><Link href="/platform" className="flex items-center gap-1 hover:text-foreground"><ArrowLeft className="h-3 w-3" /> Visão Geral</Link><span>/</span><span className="text-foreground">Meios de Pagamento</span></div><h1 className="flex items-center gap-2 text-2xl font-bold"><CreditCard className="h-6 w-6 text-primary" /> Conexões de pagamento</h1><p className="text-sm text-muted-foreground">Governe a cobrança da plataforma e das revendas sem misturar credenciais ou escopos.</p></div>
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
      <Card><CardHeader><CardTitle className="text-base">Nova conexão</CardTitle><CardDescription>As credenciais são criptografadas e nunca reapresentadas.</CardDescription></CardHeader><CardContent className="space-y-3"><select className="w-full rounded-md border bg-background p-2 text-sm" value={scope} onChange={(e) => setScope(e.target.value as 'platform' | 'reseller')}><option value="platform">Dono da plataforma</option><option value="reseller">Revenda</option></select>{scope === 'reseller' && <select className="w-full rounded-md border bg-background p-2 text-sm" value={resellerId} onChange={(e) => setResellerId(e.target.value)}><option value="">Selecione a revenda</option>{resellers.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select>}<select className="w-full rounded-md border bg-background p-2 text-sm" value={provider} onChange={(e) => setProvider(e.target.value)}><option value="mercadopago">Mercado Pago</option><option value="pagbank">PagBank / PagSeguro</option><option value="stone_infinity_pay">Stone / Infinito Pay</option></select><select className="w-full rounded-md border bg-background p-2 text-sm" value={environment} onChange={(e) => setEnvironment(e.target.value as 'sandbox' | 'production')}><option value="sandbox">Sandbox / teste</option><option value="production">Produção</option></select><input className="w-full rounded-md border bg-background p-2 text-sm" type="password" value={token} onChange={(e) => setToken(e.target.value)} placeholder="Access Token / API Key" /><Button onClick={save} className="w-full gap-2"><Plus className="h-4 w-4" /> Salvar conexão</Button></CardContent></Card>
      <Card><CardHeader><CardTitle className="text-base">Conexões cadastradas</CardTitle><CardDescription>Uma conexão por plataforma ou por revenda.</CardDescription></CardHeader><CardContent className="space-y-2">{connections.length === 0 ? <p className="py-8 text-center text-sm text-muted-foreground">Nenhuma conexão cadastrada.</p> : connections.map((connection) => <div key={connection.id} className="flex flex-col gap-2 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between"><div><p className="font-medium">{connection.scope_type === 'platform' ? 'Dono da plataforma' : connection.resellers?.name ?? 'Revenda'}</p><p className="text-xs text-muted-foreground">{connection.provider} · {connection.environment}</p></div><Badge variant={connection.status === 'active' ? 'default' : 'outline'} className="w-fit gap-1">{connection.status === 'active' && <CheckCircle2 className="h-3 w-3" />}{connection.status}</Badge></div>)}</CardContent></Card>
    </div>
  </div>;
}
