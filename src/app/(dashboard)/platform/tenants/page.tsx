"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { createClient } from "@/lib/supabase/client";
import { ShieldAlert, Clock, ArrowLeft, Building, Building2, Users, Search, RefreshCw, Smartphone, KeyRound } from "lucide-react";
import Link from "next/link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

interface TenantItem {
  id: string;
  name: string;
  slug?: string;
  segment?: string;
  resellerName?: string;
  channelsCount: number;
  usersCount: number;
  createdAt: string;
}

export default function PlatformTenantsPage() {
  const { isMegaAdmin, loading: authLoading, enterTenant } = useAuth();
  const supabase = createClient();
  const [loading, setLoading] = useState(true);
  const [tenants, setTenants] = useState<TenantItem[]>([]);
  const [search, setSearch] = useState("");
  const [enteringId, setEnteringId] = useState<string | null>(null);

  const handleEnterTenant = async (id: string, name: string) => {
    try {
      setEnteringId(id);
      await enterTenant(id, name);
    } catch (err) {
      console.error("[PlatformTenantsPage] enterTenant error:", err);
    } finally {
      setEnteringId(null);
    }
  };

  const loadTenants = async () => {
    setLoading(true);
    try {
      const { data: accountsData } = await supabase
        .from("accounts")
        .select("id, name, slug, segment, created_at, reseller_id, resellers(name)")
        .order("created_at", { ascending: false });

      if (accountsData) {
        type RawAccount = {
          id: string;
          name: string;
          slug?: string;
          segment?: string;
          created_at: string;
          reseller_id?: string;
          resellers?: { name?: string } | null;
        };

        const formatted = (accountsData as unknown as RawAccount[]).map((a) => ({
          id: a.id,
          name: a.name,
          slug: a.slug,
          segment: a.segment ?? "Geral",
          resellerName: a.resellers?.name ?? "Direto / Wootech",
          channelsCount: 1,
          usersCount: 1,
          createdAt: new Date(a.created_at).toLocaleDateString("pt-BR"),
        }));

        setTenants(formatted);
      }
    } catch (err) {
      console.error("[PlatformTenantsPage] error:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTenants();
  }, [supabase]);

  const filteredTenants = tenants.filter(
    (t) =>
      t.name.toLowerCase().includes(search.toLowerCase()) ||
      t.resellerName?.toLowerCase().includes(search.toLowerCase()) ||
      t.segment?.toLowerCase().includes(search.toLowerCase())
  );

  if (authLoading) {
    return (
      <div className="flex h-96 items-center justify-center">
        <Clock className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!isMegaAdmin) {
    return (
      <div className="mx-auto max-w-2xl py-16 px-4 text-center">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-destructive/10 text-destructive">
          <ShieldAlert className="h-7 w-7" />
        </div>
        <h1 className="text-2xl font-bold text-foreground">Acesso Restrito ao Mega Admin</h1>
        <p className="mt-2 text-muted-foreground">
          Esta área é restrita a administradores globais da infraestrutura SaaS Wootech.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground mb-1">
            <Link href="/platform" className="hover:text-foreground transition-colors flex items-center gap-1">
              <ArrowLeft className="h-3 w-3" />
              <span>Visão Geral</span>
            </Link>
            <span>/</span>
            <span className="text-foreground font-medium">Empresas & Tenants</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Todas as Empresas Cadastradas (Tenants)
          </h1>
          <p className="text-sm text-muted-foreground">
            Visão consolidada de todas as organizações corporativas ativas no ecossistema.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={loadTenants} className="gap-2 shrink-0">
          <RefreshCw className="h-4 w-4" />
          <span>Atualizar</span>
        </Button>
      </div>

      <Card className="border-border bg-card">
        <CardHeader className="pb-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <Building className="h-5 w-5 text-primary" />
              <CardTitle className="text-base font-semibold">Organizações Ativas ({tenants.length})</CardTitle>
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Buscar por nome, revenda..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9 h-9 text-xs"
              />
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="py-12 text-center text-muted-foreground">
              <Clock className="h-6 w-6 animate-spin mx-auto mb-2" />
              <p className="text-xs">Carregando tenants da plataforma...</p>
            </div>
          ) : filteredTenants.length === 0 ? (
            <div className="py-12 text-center text-muted-foreground">
              <p className="text-sm">Nenhum tenant encontrado para a busca.</p>
            </div>
          ) : (
            <div className="divide-y divide-border/60">
              {filteredTenants.map((t) => (
                <div key={t.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <h4 className="font-semibold text-sm text-foreground">{t.name}</h4>
                      <Badge variant="outline" className="text-[10px] uppercase font-mono">
                        {t.segment}
                      </Badge>
                      <Badge className="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20 text-[10px]">
                        Ativa
                      </Badge>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                      <span className="flex items-center gap-1">
                        <Building2 className="h-3 w-3 text-muted-foreground" />
                        Revenda: <strong className="text-foreground font-medium">{t.resellerName}</strong>
                      </span>
                      <span>Criada em: {t.createdAt}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-4 shrink-0">
                    <div className="hidden sm:flex items-center gap-4 text-xs text-muted-foreground">
                      <span className="flex items-center gap-1">
                        <Smartphone className="h-3.5 w-3.5 text-primary" />
                        {t.channelsCount} canal
                      </span>
                      <span className="flex items-center gap-1">
                        <Users className="h-3.5 w-3.5 text-blue-500" />
                        {t.usersCount} usuário
                      </span>
                    </div>
                    <Button
                      size="sm"
                      onClick={() => handleEnterTenant(t.id, t.name)}
                      disabled={enteringId === t.id}
                      className="h-8 gap-1.5 bg-amber-500 hover:bg-amber-600 text-white font-medium text-xs px-3 shadow-xs cursor-pointer"
                      title={`Entrar na conta de ${t.name} (Chave de Acesso Administrativo)`}
                    >
                      {enteringId === t.id ? (
                        <Clock className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <KeyRound className="h-3.5 w-3.5" />
                      )}
                      <span>Acessar</span>
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
