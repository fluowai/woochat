'use client';

import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Loader2, Pencil, Trash2 } from 'lucide-react';
import type { ResellerManagedCompany } from '@/lib/resellers/types';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { listSegments } from '@/lib/segments';

export function EditCompanyDialog({ company, open, onOpenChange, onSaved }: { company: ResellerManagedCompany | null; open: boolean; onOpenChange: (open: boolean) => void; onSaved: () => void }) {
  const [name, setName] = useState('');
  const [segment, setSegment] = useState('generico');
  const [status, setStatus] = useState('active');
  const [loading, setLoading] = useState(false);
  useEffect(() => { if (company) { setName(company.name); setSegment(company.segment); setStatus(company.subscriptionStatus === 'suspended' ? 'suspended' : company.subscriptionStatus === 'trial' ? 'trial' : 'active'); } }, [company]);
  const save = async () => {
    if (!company || !name.trim()) return toast.error('Informe o nome da empresa.');
    setLoading(true);
    try { const res = await fetch(`/api/reseller/companies/${company.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: name.trim(), segment, status }) }); const data = await res.json().catch(() => ({})); if (!res.ok) throw new Error(data.error || 'Não foi possível salvar.'); toast.success('Empresa atualizada.'); onOpenChange(false); onSaved(); } catch (e) { toast.error(e instanceof Error ? e.message : 'Não foi possível salvar.'); } finally { setLoading(false); }
  };
  const remove = async () => { if (!company || !window.confirm(`Excluir a empresa “${company.name}”? Essa ação remove os dados vinculados e não pode ser desfeita.`)) return; setLoading(true); try { const res = await fetch(`/api/reseller/companies/${company.id}`, { method: 'DELETE' }); const data = await res.json().catch(() => ({})); if (!res.ok) throw new Error(data.error || 'Não foi possível excluir.'); toast.success('Empresa excluída.'); onOpenChange(false); onSaved(); } catch (e) { toast.error(e instanceof Error ? e.message : 'Não foi possível excluir.'); } finally { setLoading(false); } };
  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent className="sm:max-w-[480px]"><DialogHeader><DialogTitle className="flex items-center gap-2"><Pencil className="size-5 text-primary" />Gerenciar empresa cliente</DialogTitle><DialogDescription>Atualize os dados comerciais, o status de acesso ou remova esta empresa da revenda.</DialogDescription></DialogHeader><div className="grid gap-4 py-4"><div className="grid gap-2"><Label htmlFor="edit-company-name">Nome da empresa</Label><Input id="edit-company-name" value={name} onChange={(e) => setName(e.target.value)} disabled={loading} /></div><div className="grid gap-2"><Label>Segmento</Label><Select value={segment} onValueChange={(value) => value && setSegment(value)} disabled={loading}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{listSegments().map((item) => <SelectItem key={item.id} value={item.id}>{item.name}</SelectItem>)}</SelectContent></Select></div><div className="grid gap-2"><Label>Status da conta</Label><Select value={status} onValueChange={(value) => value && setStatus(value)} disabled={loading}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="active">Ativo</SelectItem><SelectItem value="suspended">Suspenso</SelectItem><SelectItem value="trial">Período de teste</SelectItem></SelectContent></Select></div></div><DialogFooter className="flex-col gap-2 sm:flex-row sm:justify-between"><Button type="button" variant="destructive" onClick={remove} disabled={loading} className="gap-2 sm:mr-auto"><Trash2 className="size-4" />Excluir empresa</Button><div className="flex gap-2"><Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={loading}>Cancelar</Button><Button type="button" onClick={save} disabled={loading} className="gap-2">{loading && <Loader2 className="size-4 animate-spin" />}Salvar alterações</Button></div></DialogFooter></DialogContent></Dialog>;
}
