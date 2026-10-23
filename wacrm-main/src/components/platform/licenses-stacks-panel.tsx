'use client';

import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import {
  Copy,
  Download,
  KeyRound,
  Loader2,
  Plus,
  Rocket,
  Server,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { useTranslations } from 'next-intl';

import { RelativeTime } from '@/components/licensing/relative-time';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  normalizeLicenseStatus,
  shortJti,
  type LicenseDisplayStatus,
} from '@/lib/licensing/license-status';
import { createClient } from '@/lib/supabase/client';

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const MAX_INSTALLATION_LEN = 128;
const MAX_GRACE_DAYS = 365;

type LicenseMode = 'hosted' | 'self_hosted';

interface LicenseRow {
  id: string;
  reseller_id: string;
  installation_id: string;
  jti: string;
  license_key?: string;
  mode: string;
  valid_until: string;
  grace_period_days: number;
  status: string;
  issued_at: string;
  revoked_at: string | null;
  status_calculated?: string;
}

interface StackRow {
  installation_id: string;
  reseller_id: string;
  mode: string;
  app_version: string | null;
  host: string | null;
  last_seen: string;
  status: string;
}

interface ResellerOption {
  id: string;
  name: string;
}

interface IssuedLicense {
  license_key: string;
  jti: string;
  installation_id: string;
  valid_until: string;
  domain?: string | null;
  publicKeyB64?: string;
}

function shortId(id: string): string {
  const value = id.trim();
  if (value.length <= 12) return value;
  return `${value.slice(0, 8)}…`;
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function statusTone(status: LicenseDisplayStatus): string {
  if (status === 'active') return 'border-emerald-500/20 bg-emerald-500/10 text-emerald-500';
  if (status === 'grace') return 'border-amber-500/20 bg-amber-500/10 text-amber-500';
  if (status === 'revoked') return 'border-red-500/20 bg-red-500/10 text-red-500';
  return 'border-border bg-muted text-muted-foreground';
}

function stackStatusTone(status: string): string {
  if (status === 'active') return 'border-emerald-500/20 bg-emerald-500/10 text-emerald-500';
  if (status === 'locked') return 'border-red-500/20 bg-red-500/10 text-red-500';
  return 'border-border bg-muted text-muted-foreground';
}

function extractLicenseDomain(licenseKey?: string): string | null {
  if (!licenseKey) return null;
  const separator = licenseKey.lastIndexOf('.');
  if (separator <= 0) return null;
  try {
    const claims = JSON.parse(licenseKey.slice(0, separator)) as { domain?: string };
    return claims.domain ?? null;
  } catch {
    return null;
  }
}

function downloadFile(name: string, content: string, type: string): void {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function buildPortainerCompose(params: {
  installationId: string;
  domain: string;
  licenseKey: string;
  licensePublicKey?: string;
}): string {
  const host = params.domain.trim() || 'woochat.wootech.com.br';
  const pubKey = params.licensePublicKey || '${LICENSE_PUBLIC_KEY}';

  return `# ==============================================================================
# WooChat / Wootech CRM — Stack Oficial Autorizada (Docker Swarm / Portainer)
# Instalação: ${params.installationId}
# Domínio Restrito (Lock Anti-Pirataria): ${host}
# Imagens: Distribuídas exclusivamente via hub.wootech.com.br (privadas)
# ==============================================================================

version: '3.8'

services:
  woocrm-app:
    image: hub.wootech.com.br/fluowai/woochat:latest
    container_name: woocrm-app
    restart: unless-stopped
    networks:
      - woo-network
    depends_on:
      - woocrm-redis
    environment:
      - NODE_ENV=production
      - PORT=3000
      - HOSTNAME=0.0.0.0

      # Trava Anti-Pirataria Estrita (O container encerra com exit 1 se o domínio divergir)
      - INSTALLATION_ID=${params.installationId}
      - LICENSE_KEY=${params.licenseKey}
      - LICENSE_PUBLIC_KEY=${pubKey}
      - NEXT_PUBLIC_SITE_URL=https://${host}
      - NEXT_PUBLIC_APP_LOCALE=pt
      - NEXT_PUBLIC_BRAND_NAME=Wootech CRM
      - NEXT_PUBLIC_BRAND_SHORT=WooChat
      - NEXT_PUBLIC_BRAND_ORG=Wootech
      - NEXT_PUBLIC_BRAND_URL=https://${host}

      # Banco de Dados Supabase (AWS sa-east-1)
      - NEXT_PUBLIC_SUPABASE_URL=https://tmcwacoaxkjfmlilmolz.supabase.co
      - NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRtY3dhY29heGtqZm1saWxtb2x6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTE4NDIxMTYsImV4cCI6MjEwNzQxODExNn0.TP6YSPoAUgJGWGLE8BWjP6OVME3gBsG8uFXZEl6fQtQ
      - SUPABASE_SERVICE_ROLE_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRtY3dhY29heGtqZm1saWxtb2x6Iiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc5MTg0MjExNiwiZXhwIjoyMTA3NDE4MTE2fQ.UleTkEcUpyX53QSVAej_gA9xMjRTw62veTfOzkYyvHM
      - DATABASE_URL=postgresql://postgres.tmcwacoaxkjfmlilmolz:VrtYoeNB5apKoaQV@aws-1-sa-east-1.pooler.supabase.com:6543/postgres

      # Motores Conectados (WhatsApp & Chamadas)
      - WA_AKG_BASE_URL=http://woocrm-wa-akg:3001
      - WA_AKG_API_KEY=wootech-akg-secret-key-123
      - WACALLS_BASE_URL=http://woocrm-wacalls:8080
      - WACALLS_API_KEY=wootech-calls-secret-2026
      - WACALLS_WS_URL=wss://${host}/calls/ws
      - NEXT_PUBLIC_WACALLS_WS_URL=wss://${host}/calls/ws
      - REDIS_URL=redis://woocrm-redis:6379
    deploy:
      replicas: 1
      restart_policy:
        condition: on-failure
      labels:
        - "traefik.enable=true"
        - "traefik.docker.network=woo-network"
        - "traefik.http.routers.woocrm.rule=Host(\`${host}\`)"
        - "traefik.http.routers.woocrm.entrypoints=websecure"
        - "traefik.http.routers.woocrm.tls=true"
        - "traefik.http.routers.woocrm.tls.certresolver=letsencrypt"
        - "traefik.http.services.woocrm.loadbalancer.server.port=3000"

  woocrm-wa-akg:
    image: hub.wootech.com.br/fluowai/woohubapi2:latest
    container_name: woocrm-wa-akg
    restart: unless-stopped
    networks:
      - woo-network
    environment:
      - DATABASE_URL=postgresql://postgres.tmcwacoaxkjfmlilmolz:VrtYoeNB5apKoaQV@aws-1-sa-east-1.pooler.supabase.com:5432/postgres?schema=woohub
      - AUTH_SECRET=wootech-wa-akg-secret-2026-auth-32chars
      - BASE_URL=https://${host}/wa-api
      - NODE_ENV=production
      - PORT=3001
      - API_KEY=wootech-akg-secret-key-123
      - WEBHOOK_URL=http://woocrm-app:3000/api/whatsapp/webhooks/wa-akg
      - BAILEYS_LOG_LEVEL=error
    deploy:
      replicas: 1
      labels:
        - "traefik.enable=true"
        - "traefik.docker.network=woo-network"
        - "traefik.http.routers.wa-akg.rule=Host(\`${host}\`) && PathPrefix(\`/wa-api\`)"
        - "traefik.http.routers.wa-akg.entrypoints=websecure"
        - "traefik.http.routers.wa-akg.tls=true"
        - "traefik.http.routers.wa-akg.tls.certresolver=letsencrypt"
        - "traefik.http.services.wa-akg.loadbalancer.server.port=3001"

  woocrm-wacalls:
    image: hub.wootech.com.br/fluowai/woocalls:latest
    container_name: woocrm-wacalls
    restart: unless-stopped
    networks:
      - woo-network
    environment:
      - PORT=8080
      - API_KEY=wootech-calls-secret-2026
      - WA_AKG_URL=http://woocrm-wa-akg:3001
      - CRM_WEBHOOK_URL=http://woocrm-app:3000/api/whatsapp/calls
    deploy:
      replicas: 1
      labels:
        - "traefik.enable=true"
        - "traefik.docker.network=woo-network"
        - "traefik.http.routers.wacalls.rule=Host(\`${host}\`) && (PathPrefix(\`/calls/ws\`) || PathPrefix(\`/wacalls\`))"
        - "traefik.http.routers.wacalls.entrypoints=websecure"
        - "traefik.http.routers.wacalls.tls=true"
        - "traefik.http.routers.wacalls.tls.certresolver=letsencrypt"
        - "traefik.http.services.wacalls.loadbalancer.server.port=8080"

  woocrm-redis:
    image: redis:7-alpine
    container_name: woocrm-redis
    restart: unless-stopped
    networks:
      - woo-network
    command: ["redis-server", "--appendonly", "yes"]

networks:
  woo-network:
    external: true
`;
}

export function LicensesStacksPanel({ canIssue }: { canIssue: boolean }) {
  const t = useTranslations('Platform.licenses');
  const tStacks = useTranslations('Platform.stacks');
  const tLicense = useTranslations('License');
  const tStack = useTranslations('Stacks');

  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);
  const [licenses, setLicenses] = useState<LicenseRow[]>([]);
  const [publicKeyB64, setPublicKeyB64] = useState<string>('');
  const [stacks, setStacks] = useState<StackRow[]>([]);
  const [resellers, setResellers] = useState<ResellerOption[]>([]);
  const [pendingRevoke, setPendingRevoke] = useState<LicenseRow | null>(null);
  const [revoking, setRevoking] = useState(false);

  // Stack Generator Modal state
  const [stackModalLicense, setStackModalLicense] = useState<LicenseRow | null>(null);
  const [stackCustomDomain, setStackCustomDomain] = useState<string>('');

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const [licensesRes, stacksRes] = await Promise.all([
          fetch('/api/platform/licenses', { cache: 'no-store' }),
          fetch('/api/platform/stacks', { cache: 'no-store' }),
        ]);

        if (licensesRes.ok) {
          const payload = (await licensesRes.json()) as {
            licenses: LicenseRow[];
            publicKeyB64?: string;
          };
          if (!cancelled) {
            setLicenses(payload.licenses);
            if (payload.publicKeyB64) setPublicKeyB64(payload.publicKeyB64);
          }
        } else {
          const payload = (await licensesRes.json().catch(() => ({}))) as {
            error?: string;
          };
          toast.error(t('loadFailed'), { description: payload.error });
        }

        if (stacksRes.ok) {
          const payload = (await stacksRes.json()) as { stacks: StackRow[] };
          if (!cancelled) setStacks(payload.stacks);
        } else {
          const payload = (await stacksRes.json().catch(() => ({}))) as {
            error?: string;
          };
          toast.error(tStacks('loadFailed'), { description: payload.error });
        }
      } catch (err) {
        console.error('[LicensesStacksPanel] load error:', err);
        toast.error(t('networkError'));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [reloadKey, t, tStacks]);

  useEffect(() => {
    let cancelled = false;

    async function loadResellers() {
      try {
        const supabase = createClient();
        const { data, error } = await supabase
          .from('resellers')
          .select('id, name')
          .order('name', { ascending: true });
        if (error) {
          console.error('[LicensesStacksPanel] resellers error:', error);
          return;
        }
        if (!cancelled && data) setResellers(data as ResellerOption[]);
      } catch (err) {
        console.error('[LicensesStacksPanel] resellers error:', err);
      }
    }

    void loadResellers();
    return () => {
      cancelled = true;
    };
  }, []);

  function resellerLabel(resellerId: string): string {
    const match = resellers.find((option) => option.id === resellerId);
    return match ? match.name : shortId(resellerId);
  }

  async function handleRevoke() {
    const target = pendingRevoke;
    if (!target) return;

    setRevoking(true);
    try {
      const res = await fetch('/api/platform/licenses/revoke', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jti: target.jti }),
      });
      const payload = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        toast.error(t('revokeFailed'), { description: payload.error });
        return;
      }
      toast.success(t('revokeSuccess'));
      setPendingRevoke(null);
      setReloadKey((key) => key + 1);
    } catch (err) {
      console.error('[LicensesStacksPanel] revoke error:', err);
      toast.error(t('networkError'));
    } finally {
      setRevoking(false);
    }
  }

  return (
    <Card className="border-border bg-card">
      <CardHeader>
        <div className="flex items-center gap-2">
          <KeyRound className="h-5 w-5 text-primary" />
          <CardTitle className="text-lg">{t('title')}</CardTitle>
        </div>
        <CardDescription>{t('description')}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {canIssue ? (
          <IssueForm
            resellers={resellers}
            defaultPublicKey={publicKeyB64}
            onIssued={() => setReloadKey((key) => key + 1)}
          />
        ) : (
          <p className="text-muted-foreground rounded-lg border border-border bg-background/50 p-3 text-xs">
            {t('issueForbidden')}
          </p>
        )}

        {loading ? (
          <div className="flex items-center justify-center py-10">
            <Loader2 className="text-primary size-6 animate-spin" />
          </div>
        ) : licenses.length === 0 ? (
          <div className="py-8 text-center text-sm text-muted-foreground">{t('empty')}</div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-border">
            <Table>
              <TableHeader>
                <TableRow className="border-border hover:bg-transparent">
                  <TableHead className="text-muted-foreground">
                    {t('columns.reseller')}
                  </TableHead>
                  <TableHead className="text-muted-foreground">
                    {t('columns.installation')}
                  </TableHead>
                  <TableHead className="hidden text-muted-foreground md:table-cell">
                    {t('columns.mode')}
                  </TableHead>
                  <TableHead className="hidden text-muted-foreground lg:table-cell">
                    {t('columns.validUntil')}
                  </TableHead>
                  <TableHead className="hidden text-muted-foreground lg:table-cell">
                    {t('columns.grace')}
                  </TableHead>
                  <TableHead className="text-muted-foreground">{t('columns.status')}</TableHead>
                  <TableHead className="hidden text-muted-foreground xl:table-cell">
                    {t('columns.jti')}
                  </TableHead>
                  <TableHead className="text-right text-muted-foreground">
                    {t('columns.actions')}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {licenses.map((license) => {
                  const status = normalizeLicenseStatus(
                    license.status_calculated ?? license.status,
                  );
                  const revokable = canIssue && status !== 'revoked';
                  const domainLock = extractLicenseDomain(license.license_key);

                  return (
                    <TableRow key={license.id} className="border-border">
                      <TableCell className="font-medium text-foreground">
                        <span className="block max-w-[160px] truncate">
                          {resellerLabel(license.reseller_id)}
                        </span>
                      </TableCell>
                      <TableCell className="font-mono text-xs text-foreground/80">
                        <div className="font-semibold">{license.installation_id}</div>
                        {domainLock ? (
                          <div className="text-[11px] text-emerald-500 font-sans mt-0.5 flex items-center gap-1">
                            <ShieldCheck className="size-3 shrink-0" />
                            <span>{domainLock}</span>
                          </div>
                        ) : (
                          <div className="text-[10px] text-muted-foreground font-sans mt-0.5">
                            Sem lock de domínio
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="hidden md:table-cell">
                        <Badge
                          variant="outline"
                          className="border-border bg-muted text-muted-foreground text-[10px] uppercase"
                        >
                          {license.mode === 'self_hosted'
                            ? tLicense('modeSelfHosted')
                            : tLicense('modeHosted')}
                        </Badge>
                      </TableCell>
                      <TableCell className="hidden text-muted-foreground lg:table-cell">
                        {formatDate(license.valid_until)}
                      </TableCell>
                      <TableCell className="hidden text-muted-foreground lg:table-cell">
                        {tLicense('graceDays', { days: license.grace_period_days })}
                      </TableCell>
                      <TableCell>
                        <Badge className={`text-[10px] uppercase ${statusTone(status)}`}>
                          {status === 'active'
                            ? tLicense('statusActive')
                            : status === 'grace'
                              ? tLicense('statusGrace')
                              : status === 'revoked'
                                ? tLicense('statusRevoked')
                                : status === 'expired'
                                  ? tLicense('statusExpired')
                                  : tLicense('statusInvalid')}
                        </Badge>
                      </TableCell>
                      <TableCell className="hidden font-mono text-xs text-muted-foreground xl:table-cell">
                        <span title={license.jti}>{shortJti(license.jti)}</span>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {license.license_key ? (
                            <Button
                              variant="outline"
                              size="sm"
                              className="border-primary/30 bg-primary/10 text-primary hover:border-primary/50 hover:bg-primary/20 text-xs gap-1"
                              onClick={() => {
                                setStackModalLicense(license);
                                setStackCustomDomain(domainLock || '');
                              }}
                              title="Gerar Stack Portainer Oficial"
                            >
                              <Rocket className="size-3.5" />
                              <span className="hidden sm:inline">Stack</span>
                            </Button>
                          ) : null}
                          {revokable ? (
                            <Button
                              variant="outline"
                              size="sm"
                              className="border-red-500/40 bg-red-500/10 text-red-500 hover:border-red-500/60 hover:bg-red-500/20 hover:text-red-400"
                              onClick={() => setPendingRevoke(license)}
                            >
                              {t('revoke')}
                            </Button>
                          ) : (
                            <span className="text-muted-foreground text-xs">-</span>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}

        <div className="space-y-3 border-t border-border pt-6">
          <div className="flex items-center gap-2">
            <Server className="h-4 w-4 text-primary" />
            <h3 className="text-sm font-semibold text-foreground">{tStacks('title')}</h3>
          </div>
          <p className="text-muted-foreground text-xs">{tStacks('description')}</p>

          {loading ? (
            <div className="flex items-center justify-center py-6">
              <Loader2 className="text-primary size-5 animate-spin" />
            </div>
          ) : stacks.length === 0 ? (
            <div className="py-6 text-center text-sm text-muted-foreground">
              {tStacks('empty')}
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-border">
              <Table>
                <TableHeader>
                  <TableRow className="border-border hover:bg-transparent">
                    <TableHead className="text-muted-foreground">
                      {tStack('columns.installation')}
                    </TableHead>
                    <TableHead className="hidden text-muted-foreground md:table-cell">
                      {tStack('columns.reseller')}
                    </TableHead>
                    <TableHead className="hidden text-muted-foreground lg:table-cell">
                      {tStack('columns.mode')}
                    </TableHead>
                    <TableHead className="hidden text-muted-foreground xl:table-cell">
                      {tStack('columns.version')}
                    </TableHead>
                    <TableHead className="hidden text-muted-foreground xl:table-cell">
                      {tStack('columns.host')}
                    </TableHead>
                    <TableHead className="text-muted-foreground">
                      {tStack('columns.lastSeen')}
                    </TableHead>
                    <TableHead className="text-muted-foreground">
                      {tStack('columns.status')}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {stacks.map((stack) => (
                    <TableRow key={stack.installation_id} className="border-border">
                      <TableCell className="font-mono text-xs text-foreground">
                        {stack.installation_id}
                      </TableCell>
                      <TableCell className="hidden md:table-cell">
                        <span className="block max-w-[160px] truncate text-foreground/80">
                          {resellerLabel(stack.reseller_id)}
                        </span>
                      </TableCell>
                      <TableCell className="hidden text-muted-foreground lg:table-cell">
                        {stack.mode === 'self_hosted'
                          ? tLicense('modeSelfHosted')
                          : tLicense('modeHosted')}
                      </TableCell>
                      <TableCell className="hidden font-mono text-xs text-muted-foreground xl:table-cell">
                        {stack.app_version ?? '-'}
                      </TableCell>
                      <TableCell className="hidden max-w-[200px] truncate font-mono text-xs text-muted-foreground xl:table-cell">
                        {stack.host ?? '-'}
                      </TableCell>
                      <TableCell className="text-muted-foreground text-xs">
                        <RelativeTime value={stack.last_seen} />
                      </TableCell>
                      <TableCell>
                        <Badge
                          className={`text-[10px] uppercase ${stackStatusTone(stack.status)}`}
                        >
                          {stack.status === 'active'
                            ? tStack('status.active')
                            : stack.status === 'locked'
                              ? tStack('status.locked')
                              : tStack('status.unknown')}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </div>
      </CardContent>

      {/* Revoke Dialog */}
      <Dialog open={!!pendingRevoke} onOpenChange={(open) => !open && setPendingRevoke(null)}>
        <DialogContent className="border-border bg-popover sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-popover-foreground">{t('revokeTitle')}</DialogTitle>
            <DialogDescription className="text-muted-foreground">
              {t('revokeDesc', { installation: pendingRevoke?.installation_id ?? '' })}
            </DialogDescription>
          </DialogHeader>
          <div className="flex items-start gap-2 rounded-lg border border-red-500/30 bg-red-500/10 p-3">
            <ShieldAlert className="mt-0.5 size-4 shrink-0 text-red-500" />
            <p className="text-xs text-red-500">{t('revokeWarning')}</p>
          </div>
          <DialogFooter>
            <Button
              variant="ghost"
              onClick={() => setPendingRevoke(null)}
              disabled={revoking}
            >
              {t('cancel')}
            </Button>
            <Button
              variant="destructive"
              onClick={() => void handleRevoke()}
              disabled={revoking}
            >
              {revoking ? <Loader2 className="size-4 animate-spin" /> : null}
              {t('revokeConfirm')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Portainer Stack Modal Dialog */}
      <Dialog
        open={!!stackModalLicense}
        onOpenChange={(open) => !open && setStackModalLicense(null)}
      >
        <DialogContent className="border-border bg-popover sm:max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <div className="flex items-center gap-2">
              <Rocket className="size-5 text-primary" />
              <DialogTitle className="text-popover-foreground">
                Stack Portainer Oficial (Docker Swarm)
              </DialogTitle>
            </div>
            <DialogDescription className="text-muted-foreground text-xs">
              Instalação:{' '}
              <span className="font-mono text-foreground font-semibold">
                {stackModalLicense?.installation_id}
              </span>{' '}
              · Imagens via proxy seguro <code className="text-primary font-mono">hub.wootech.com.br</code>
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="flex items-start gap-2.5 rounded-lg border border-primary/20 bg-primary/5 p-3">
              <ShieldCheck className="size-4 shrink-0 text-primary mt-0.5" />
              <div className="text-xs space-y-1">
                <p className="font-semibold text-foreground">
                  Trava Anti-Pirataria de Domínio Ativa
                </p>
                <p className="text-muted-foreground">
                  Esta stack só iniciará com sucesso se o domínio configurado corresponder ao domínio da licença assinada. Caso tentem subir em outro host ou IP, o container será abortado no boot (<code>process.exit(1)</code>).
                </p>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Domínio da Instalação (Host Traefik)</Label>
              <Input
                value={stackCustomDomain}
                onChange={(e) => setStackCustomDomain(e.target.value)}
                placeholder="ex: crm.cliente.com.br"
                className="font-mono text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label className="text-xs text-muted-foreground">docker-compose.yml (Portainer Web Editor)</Label>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs gap-1"
                    onClick={() => {
                      if (!stackModalLicense?.license_key) return;
                      const yaml = buildPortainerCompose({
                        installationId: stackModalLicense.installation_id,
                        domain: stackCustomDomain,
                        licenseKey: stackModalLicense.license_key,
                        licensePublicKey: publicKeyB64,
                      });
                      downloadFile(
                        `docker-compose-${stackModalLicense.installation_id}.yml`,
                        yaml,
                        'text/yaml',
                      );
                      toast.success('Arquivo docker-compose.yml baixado com sucesso!');
                    }}
                  >
                    <Download className="size-3.5" />
                    <span>Baixar</span>
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    className="h-7 text-xs gap-1"
                    onClick={() => {
                      if (!stackModalLicense?.license_key) return;
                      const yaml = buildPortainerCompose({
                        installationId: stackModalLicense.installation_id,
                        domain: stackCustomDomain,
                        licenseKey: stackModalLicense.license_key,
                        licensePublicKey: publicKeyB64,
                      });
                      void navigator.clipboard.writeText(yaml);
                      toast.success('Stack Portainer copiada para a área de transferência!');
                    }}
                  >
                    <Copy className="size-3.5" />
                    <span>Copiar Stack</span>
                  </Button>
                </div>
              </div>
              <textarea
                readOnly
                value={
                  stackModalLicense?.license_key
                    ? buildPortainerCompose({
                        installationId: stackModalLicense.installation_id,
                        domain: stackCustomDomain,
                        licenseKey: stackModalLicense.license_key,
                        licensePublicKey: publicKeyB64,
                      })
                    : ''
                }
                rows={13}
                className="w-full rounded-lg border border-border bg-muted/60 p-3 font-mono text-[11px] text-foreground leading-relaxed resize-none focus:outline-none"
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="ghost" onClick={() => setStackModalLicense(null)}>
              Fechar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

function IssueForm({
  resellers,
  defaultPublicKey,
  onIssued,
}: {
  resellers: ResellerOption[];
  defaultPublicKey?: string;
  onIssued: () => void;
}) {
  const t = useTranslations('Platform.licenses');
  const tLicense = useTranslations('License');

  const [resellerId, setResellerId] = useState('');
  const [installationId, setInstallationId] = useState('');
  const [domain, setDomain] = useState('');
  const [mode, setMode] = useState<LicenseMode>('hosted');
  const [validUntil, setValidUntil] = useState('');
  const [grace, setGrace] = useState('7');
  const [issuing, setIssuing] = useState(false);
  const [issued, setIssued] = useState<IssuedLicense | null>(null);

  const today = new Date().toISOString().slice(0, 10);

  function reset() {
    setResellerId('');
    setInstallationId('');
    setDomain('');
    setMode('hosted');
    setValidUntil('');
    setGrace('7');
    setIssued(null);
  }

  async function handleSubmit() {
    const installation = installationId.trim();
    if (resellers.length > 0) {
      if (!resellerId) {
        toast.error(t('resellerRequired'));
        return;
      }
    } else if (!UUID_PATTERN.test(resellerId.trim())) {
      toast.error(t('resellerInvalidUuid'));
      return;
    }

    if (!installation) {
      toast.error(t('installationRequired'));
      return;
    }
    if (installation.length > MAX_INSTALLATION_LEN) {
      toast.error(t('installationTooLong', { max: MAX_INSTALLATION_LEN }));
      return;
    }

    if (!validUntil) {
      toast.error(t('validUntilRequired'));
      return;
    }

    const validUntilDate = new Date(`${validUntil}T23:59:59`);
    if (Number.isNaN(validUntilDate.getTime()) || validUntilDate.getTime() <= Date.now()) {
      toast.error(t('validUntilFuture'));
      return;
    }

    const graceDays = Number(grace);
    if (!Number.isInteger(graceDays) || graceDays < 0 || graceDays > MAX_GRACE_DAYS) {
      toast.error(t('graceInvalid', { max: MAX_GRACE_DAYS }));
      return;
    }

    setIssuing(true);
    try {
      const res = await fetch('/api/platform/licenses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reseller_id: resellerId.trim(),
          installation_id: installation,
          domain: domain.trim() || undefined,
          mode,
          valid_until: validUntilDate.toISOString(),
          grace_period_days: graceDays,
        }),
      });
      const payload = (await res.json().catch(() => ({}))) as {
        error?: string;
        license_key?: string;
        jti?: string;
        installation_id?: string;
        valid_until?: string;
        domain?: string | null;
        publicKeyB64?: string;
      };
      if (!res.ok || !payload.license_key) {
        toast.error(t('issueFailed'), { description: payload.error });
        return;
      }
      setIssued({
        license_key: payload.license_key,
        jti: payload.jti ?? '',
        installation_id: payload.installation_id ?? installation,
        valid_until: payload.valid_until ?? validUntilDate.toISOString(),
        domain: payload.domain ?? (domain.trim() || null),
        publicKeyB64: payload.publicKeyB64 ?? defaultPublicKey,
      });
      setInstallationId('');
      setDomain('');
      setValidUntil('');
      toast.success(t('issuedSuccess'));
      onIssued();
    } catch (err) {
      console.error('[IssueForm] issue error:', err);
      toast.error(t('networkError'));
    } finally {
      setIssuing(false);
    }
  }

  async function handleCopy(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`${label} copiada com sucesso!`);
    } catch {
      toast.error(t('copyFailed'));
    }
  }

  if (issued) {
    const composeContent = buildPortainerCompose({
      installationId: issued.installation_id,
      domain: issued.domain || '',
      licenseKey: issued.license_key,
      licensePublicKey: issued.publicKeyB64 || defaultPublicKey,
    });

    return (
      <div className="space-y-4 rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <ShieldCheck className="size-5 text-emerald-500" />
              <h3 className="text-base font-semibold text-foreground">
                Licença Emitida & Stack Pronta para Portainer
              </h3>
            </div>
            <p className="text-xs text-muted-foreground">
              A licença Ed25519 foi assinada e vinculada. As imagens privadas são baixadas de{' '}
              <code className="text-primary font-mono font-semibold">hub.wootech.com.br</code>.
            </p>
          </div>
          <Badge className="w-fit bg-emerald-500/20 text-emerald-500 border-emerald-500/30 text-xs py-1">
            {issued.domain ? `Lock: ${issued.domain}` : 'Sem restrição de domínio'}
          </Badge>
        </div>

        <div className="space-y-1.5">
          <Label className="text-xs text-muted-foreground" htmlFor="issued-license-key">
            Chave da Licença (JWT Ed25519 Assinado)
          </Label>
          <div className="flex gap-2">
            <Input
              id="issued-license-key"
              readOnly
              value={issued.license_key}
              className="font-mono text-xs bg-background/80"
              onFocus={(event) => event.currentTarget.select()}
            />
            <Button
              type="button"
              variant="outline"
              onClick={() => void handleCopy(issued.license_key, 'Chave da licença')}
            >
              <Copy className="size-4" />
              {t('copy')}
            </Button>
          </div>
        </div>

        <div className="space-y-2 border-t border-border/80 pt-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h4 className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                <Rocket className="size-3.5 text-primary" />
                <span>Stack Portainer (docker-compose.yml)</span>
              </h4>
              <p className="text-[11px] text-muted-foreground">
                Copie e cole diretamente no Portainer Web Editor (Stacks → Add Stack).
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-8 text-xs gap-1"
                onClick={() => {
                  downloadFile(
                    `docker-compose-${issued.installation_id}.yml`,
                    composeContent,
                    'text/yaml',
                  );
                  toast.success('Arquivo docker-compose.yml baixado com sucesso!');
                }}
              >
                <Download className="size-3.5" />
                <span>Baixar Compose</span>
              </Button>
              <Button
                type="button"
                size="sm"
                className="h-8 text-xs gap-1 bg-primary text-primary-foreground hover:bg-primary/90"
                onClick={() => void handleCopy(composeContent, 'Stack Portainer')}
              >
                <Copy className="size-3.5" />
                <span>Copiar Stack Portainer</span>
              </Button>
            </div>
          </div>

          <textarea
            readOnly
            value={composeContent}
            rows={12}
            className="w-full rounded-lg border border-border bg-muted/60 p-3 font-mono text-[11px] text-foreground leading-relaxed resize-none focus:outline-none"
          />
        </div>

        <div className="flex items-center justify-between pt-2">
          <p className="text-muted-foreground font-mono text-xs">
            {`${issued.installation_id} · Válida até ${formatDate(issued.valid_until)}`}
          </p>
          <Button type="button" variant="outline" size="sm" onClick={reset}>
            <Plus className="size-4" />
            {t('issueAnother')}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 rounded-lg border border-border bg-background/50 p-4">
      <div className="space-y-1">
        <h3 className="text-sm font-semibold text-foreground">{t('issueTitle')}</h3>
        <p className="text-muted-foreground text-xs">{t('issueDesc')}</p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-1.5">
          <Label className="text-muted-foreground">{t('resellerLabel')}</Label>
          {resellers.length > 0 ? (
            <Select
              value={resellerId || null}
              onValueChange={(value) => setResellerId(value ?? '')}
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder={t('resellerPlaceholder')} />
              </SelectTrigger>
              <SelectContent>
                {resellers.map((reseller) => (
                  <SelectItem key={reseller.id} value={reseller.id}>
                    {reseller.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : (
            <Input
              value={resellerId}
              placeholder={t('resellerUuidPlaceholder')}
              className="font-mono text-xs"
              onChange={(event) => setResellerId(event.target.value)}
            />
          )}
        </div>

        <div className="space-y-1.5">
          <Label className="text-muted-foreground" htmlFor="license-installation">
            {t('installationLabel')}
          </Label>
          <Input
            id="license-installation"
            value={installationId}
            maxLength={MAX_INSTALLATION_LEN}
            placeholder={t('installationPlaceholder')}
            onChange={(event) => setInstallationId(event.target.value)}
          />
        </div>

        <div className="space-y-1.5">
          <Label className="text-muted-foreground" htmlFor="license-domain">
            Domínio Autorizado (Lock de Domínio)
          </Label>
          <Input
            id="license-domain"
            value={domain}
            placeholder="ex.: crm.cliente.com.br ou woochat.wootech.com.br"
            className="font-mono text-xs"
            onChange={(event) => setDomain(event.target.value)}
          />
          <p className="text-[10px] text-muted-foreground">
            A stack só iniciará se configurada neste domínio. Em qualquer outro host ou IP o container sai com erro.
          </p>
        </div>

        <div className="space-y-1.5">
          <Label className="text-muted-foreground">{t('modeLabel')}</Label>
          <Select
            value={mode}
            onValueChange={(value) => setMode((value ?? 'hosted') as LicenseMode)}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="hosted">{tLicense('modeHosted')}</SelectItem>
              <SelectItem value="self_hosted">{tLicense('modeSelfHosted')}</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label className="text-muted-foreground" htmlFor="license-valid-until">
            {t('validUntilLabel')}
          </Label>
          <Input
            id="license-valid-until"
            type="date"
            value={validUntil}
            min={today}
            onChange={(event) => setValidUntil(event.target.value)}
          />
        </div>

        <div className="space-y-1.5">
          <Label className="text-muted-foreground" htmlFor="license-grace">
            {t('graceLabel')}
          </Label>
          <Input
            id="license-grace"
            type="number"
            min={0}
            max={MAX_GRACE_DAYS}
            step={1}
            value={grace}
            onChange={(event) => setGrace(event.target.value)}
          />
        </div>
      </div>

      <Button type="button" onClick={() => void handleSubmit()} disabled={issuing}>
        {issuing ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}
        {issuing ? t('issuing') : t('issue')}
      </Button>
    </div>
  );
}
