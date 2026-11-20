"use client";

import { useEffect, useState, useCallback } from "react";
import { toast } from "sonner";
import {
  Activity,
  Bot,
  ExternalLink,
  Layers,
  MapPin,
  Play,
  RefreshCw,
  Save,
  Server,
  Settings,
  ShieldCheck,
  Sparkles,
  Zap,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { EngineFlow, EngineHealthStatus } from "@/lib/engine/types";

export default function WoodeskEngineHubPage() {
  const [loading, setLoading] = useState(true);
  const [testingHealth, setTestingHealth] = useState(false);
  const [savingConfig, setSavingConfig] = useState(false);
  const [syncingPlaces, setSyncingPlaces] = useState(false);

  // Status e Dados do Motor
  const [health, setHealth] = useState<EngineHealthStatus | null>(null);
  const [flows, setFlows] = useState<EngineFlow[]>([]);
  const [engineUrl, setEngineUrl] = useState("http://localhost:3123");
  const [apiToken, setApiToken] = useState("");
  const [workspaceId, setWorkspaceId] = useState("");
  const [webhookSecret, setWebhookSecret] = useState("");
  const [isEnabled, setIsEnabled] = useState(true);

  // Modal de Disparo de Teste
  const [testModalOpen, setTestModalOpen] = useState(false);
  const [testWebhookToken, setTestWebhookToken] = useState("");
  const [testPhone, setTestPhone] = useState("");
  const [testMessage, setTestMessage] = useState("");
  const [triggering, setTriggering] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      // 1. Carrega Status
      const statusRes = await fetch("/api/engine/status");
      if (statusRes.ok) {
        const statusData = await statusRes.json();
        setHealth(statusData);
        if (statusData.engineUrl) {
          setEngineUrl(statusData.engineUrl);
        }
      }

      // 2. Carrega Configuração
      const configRes = await fetch("/api/engine/config");
      if (configRes.ok) {
        const { config } = await configRes.json();
        if (config) {
          setEngineUrl(config.engine_url || "http://localhost:3123");
          setApiToken(config.api_token || "");
          setWorkspaceId(config.workspace_id || "");
          setWebhookSecret(config.webhook_secret || "");
          setIsEnabled(config.is_enabled ?? true);
        }
      }

      // 3. Carrega Fluxos
      const flowsRes = await fetch("/api/engine/flows");
      if (flowsRes.ok) {
        const flowsData = await flowsRes.json();
        setFlows(flowsData.flows || []);
      }
    } catch (err) {
      console.error("Erro ao carregar dados do Woodesk Engine:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleRefreshHealth() {
    setTestingHealth(true);
    try {
      const res = await fetch("/api/engine/status");
      const data = await res.json();
      setHealth(data);
      if (data.status === "healthy") {
        toast.success("Woodesk Automation Engine está online e operacional!");
      } else if (data.status === "degraded") {
        toast.warning("Woodesk Engine respondeu com degradação parcial.");
      } else {
        toast.error("Motor de automação não está acessível no endpoint informado.");
      }
    } catch {
      toast.error("Falha ao comunicar com o Woodesk Engine.");
    } finally {
      setTestingHealth(false);
    }
  }

  async function handleSaveConfig(e: React.FormEvent) {
    e.preventDefault();
    setSavingConfig(true);
    try {
      const res = await fetch("/api/engine/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          engine_url: engineUrl,
          api_token: apiToken,
          workspace_id: workspaceId,
          webhook_secret: webhookSecret,
          is_enabled: isEnabled,
        }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Erro ao salvar configuração");
      }

      toast.success("Configurações do Woodesk Engine salvas com sucesso!");
      loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao salvar");
    } finally {
      setSavingConfig(false);
    }
  }

  async function handleTriggerTest(e: React.FormEvent) {
    e.preventDefault();
    if (!testWebhookToken) {
      toast.error("Informe o Inbound Webhook Token.");
      return;
    }

    setTriggering(true);
    try {
      const res = await fetch("/api/engine/trigger", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          webhook_token: testWebhookToken,
          phone: testPhone || undefined,
          message: testMessage || undefined,
        }),
      });

      const data = await res.json();
      if (data.result?.accepted) {
        toast.success("Disparo de automação aceito pelo Woodesk Engine com sucesso!");
        setTestModalOpen(false);
        setTestWebhookToken("");
        setTestMessage("");
      } else {
        toast.error(data.result?.message || data.error || "Disparo não aceito pelo motor");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Falha ao disparar automação");
    } finally {
      setTriggering(false);
    }
  }

  async function handleSyncPlaces() {
    setSyncingPlaces(true);
    try {
      const locRes = await fetch("/api/google-business/locations");
      if (!locRes.ok) throw new Error("Falha ao buscar locais do Google Meu Negócio");
      const { locations } = await locRes.json();

      if (!locations || locations.length === 0) {
        toast.info("Nenhum local cadastrado no Google Meu Negócio para sincronizar.");
        return;
      }

      toast.success(`${locations.length} locais do Google Meu Negócio prontos para o motor!`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro na sincronização");
    } finally {
      setSyncingPlaces(false);
    }
  }

  const isHealthy = health?.status === "healthy";

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">Woodesk Automation Engine</h1>
            <Badge variant="outline" className="border-emerald-500/40 bg-emerald-500/10 text-emerald-500">
              <ShieldCheck className="mr-1 h-3.5 w-3.5" />
              Enterprise Unlocked
            </Badge>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Motor avançado de fluxos visuais, nós lógicos, IA e inteligência de geolocalização.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handleRefreshHealth}
            disabled={testingHealth}
          >
            <RefreshCw className={`mr-2 h-4 w-4 ${testingHealth ? "animate-spin" : ""}`} />
            Verificar Motor
          </Button>

          <Button
            size="sm"
            className="bg-primary text-primary-foreground hover:bg-primary/90"
            onClick={() => window.open(engineUrl, "_blank")}
          >
            <ExternalLink className="mr-2 h-4 w-4" />
            Abrir Visual Flow Builder
          </Button>
        </div>
      </div>

      {/* Banner de Recursos Desbloqueados */}
      <Card className="border-primary/20 bg-gradient-to-r from-primary/5 via-primary/10 to-transparent">
        <CardContent className="p-4 sm:p-6">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            <div className="flex flex-col items-center justify-center p-3 text-center">
              <Zap className="h-6 w-6 text-primary" />
              <span className="mt-2 text-xs font-semibold">Workspaces</span>
              <span className="text-[11px] text-muted-foreground">Ilimitados</span>
            </div>
            <div className="flex flex-col items-center justify-center p-3 text-center">
              <Bot className="h-6 w-6 text-primary" />
              <span className="mt-2 text-xs font-semibold">Agentes IA & MCP</span>
              <span className="text-[11px] text-muted-foreground">Totalmente Ativos</span>
            </div>
            <div className="flex flex-col items-center justify-center p-3 text-center">
              <Layers className="h-6 w-6 text-primary" />
              <span className="mt-2 text-xs font-semibold">Canvas Visual</span>
              <span className="text-[11px] text-muted-foreground">Execução Isolada</span>
            </div>
            <div className="flex flex-col items-center justify-center p-3 text-center">
              <MapPin className="h-6 w-6 text-primary" />
              <span className="mt-2 text-xs font-semibold">Google Meu Negócio</span>
              <span className="text-[11px] text-muted-foreground">Places Near Me</span>
            </div>
            <div className="flex flex-col items-center justify-center p-3 text-center">
              <Server className="h-6 w-6 text-primary" />
              <span className="mt-2 text-xs font-semibold">BullMQ Worker</span>
              <span className="text-[11px] text-muted-foreground">Fila Assíncrona</span>
            </div>
            <div className="flex flex-col items-center justify-center p-3 text-center">
              <Sparkles className="h-6 w-6 text-primary" />
              <span className="mt-2 text-xs font-semibold">Marca Branca</span>
              <span className="text-[11px] text-muted-foreground">Wootech Oficial</span>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Status da Conexão */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Status do Serviço</CardTitle>
            <Activity className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2">
              <div
                className={`h-2.5 w-2.5 rounded-full ${
                  isHealthy ? "bg-emerald-500 animate-pulse" : "bg-rose-500"
                }`}
              />
              <span className="text-xl font-bold">
                {isHealthy ? "Online" : loading ? "Conectando..." : "Desconectado"}
              </span>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {isHealthy ? `Latência: ${health?.latencyMs ?? 0}ms` : "Inicie o container com docker compose"}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Fluxos Sincronizados</CardTitle>
            <Layers className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-xl font-bold">{flows.length}</div>
            <p className="mt-1 text-xs text-muted-foreground">
              Fluxos visuais disponíveis no canvas do motor
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Google Meu Negócio</CardTitle>
            <MapPin className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between">
              <span className="text-xl font-bold">Places Near Me</span>
              <Button
                variant="outline"
                size="sm"
                onClick={handleSyncPlaces}
                disabled={syncingPlaces}
              >
                <RefreshCw className={`mr-1 h-3.5 w-3.5 ${syncingPlaces ? "animate-spin" : ""}`} />
                Sincronizar
              </Button>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Integração com cálculo de rota e busca de lojas próximas
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Tabs Principais */}
      <Tabs defaultValue="flows" className="space-y-4">
        <TabsList>
          <TabsTrigger value="flows">
            <Layers className="mr-2 h-4 w-4" />
            Fluxos do Motor
          </TabsTrigger>
          <TabsTrigger value="config">
            <Settings className="mr-2 h-4 w-4" />
            Configuração da Conexão
          </TabsTrigger>
        </TabsList>

        {/* Tab 1: Fluxos */}
        <TabsContent value="flows" className="space-y-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>Fluxos Ativos no Woodesk Engine</CardTitle>
                <CardDescription>
                  Fluxos mapeados e prontos para execução a partir do WhatsApp ou gatilhos do CRM.
                </CardDescription>
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setTestModalOpen(true)}
              >
                <Play className="mr-2 h-4 w-4" />
                Testar Disparo de Automação
              </Button>
            </CardHeader>
            <CardContent>
              {flows.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-center text-muted-foreground">
                  <Layers className="h-10 w-10 text-muted-foreground/40 mb-3" />
                  <p className="text-sm font-medium">Nenhum fluxo encontrado ou motor desconectado.</p>
                  <p className="text-xs text-muted-foreground mt-1">
                    Crie fluxos diretamente no Visual Flow Builder do Woodesk Engine.
                  </p>
                  <Button
                    size="sm"
                    className="mt-4"
                    onClick={() => window.open(`${engineUrl}/flows/new`, "_blank")}
                  >
                    Criar Novo Fluxo no Builder
                  </Button>
                </div>
              ) : (
                <div className="divide-y divide-border rounded-md border border-border">
                  {flows.map((flow) => (
                    <div key={flow.id} className="flex items-center justify-between p-4">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-sm">{flow.name}</span>
                          {flow.active ? (
                            <Badge variant="outline" className="bg-emerald-500/10 text-emerald-500 border-emerald-500/30 text-[10px]">
                              Ativo
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="text-muted-foreground text-[10px]">
                              Inativo
                            </Badge>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground">ID do Fluxo: {flow.id}</p>
                      </div>

                      <div className="flex items-center gap-2">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            setTestWebhookToken(flow.id);
                            setTestModalOpen(true);
                          }}
                        >
                          <Play className="mr-1 h-3.5 w-3.5" />
                          Testar
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => window.open(`${engineUrl}/flows/${flow.id}`, "_blank")}
                        >
                          <ExternalLink className="mr-1 h-3.5 w-3.5" />
                          Editar no Canvas
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 2: Configuração */}
        <TabsContent value="config" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Configurações de Conexão com o Motor</CardTitle>
              <CardDescription>
                Defina os parâmetros de comunicação entre o Woodesk Comercial e a instância do Woodesk Automation Engine.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSaveConfig} className="space-y-4 max-w-2xl">
                <div className="space-y-2">
                  <label className="text-sm font-medium">URL do Motor (Woodesk Engine)</label>
                  <Input
                    type="url"
                    value={engineUrl}
                    onChange={(e) => setEngineUrl(e.target.value)}
                    placeholder="http://localhost:3123 ou http://woodesk-builder:3000"
                    required
                  />
                  <p className="text-xs text-muted-foreground">
                    URL base do serviço Builder. Em produção no Docker Swarm, use a URL da rede interna ou domínio público.
                  </p>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium">API Token (Opcional)</label>
                  <Input
                    type="password"
                    value={apiToken}
                    onChange={(e) => setApiToken(e.target.value)}
                    placeholder="Token de autenticação do workspace"
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium">ID do Workspace Padrão</label>
                  <Input
                    value={workspaceId}
                    onChange={(e) => setWorkspaceId(e.target.value)}
                    placeholder="ID do workspace no Woodesk Engine"
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium">Segredo do Webhook (Assinatura HMAC)</label>
                  <Input
                    type="password"
                    value={webhookSecret}
                    onChange={(e) => setWebhookSecret(e.target.value)}
                    placeholder="Segredo para validação de integridade dos callbacks"
                  />
                </div>

                <div className="flex items-center justify-between rounded-lg border border-border p-3">
                  <div className="space-y-0.5">
                    <span className="text-sm font-medium">Ativar Integração do Motor</span>
                    <p className="text-xs text-muted-foreground">
                      Habilita o roteamento de eventos do WhatsApp para os fluxos do motor
                    </p>
                  </div>
                  <Switch
                    checked={isEnabled}
                    onCheckedChange={setIsEnabled}
                  />
                </div>

                <Button
                  type="submit"
                  disabled={savingConfig}
                  className="bg-primary text-primary-foreground hover:bg-primary/90"
                >
                  <Save className="mr-2 h-4 w-4" />
                  {savingConfig ? "Salvando..." : "Salvar Configurações"}
                </Button>
              </form>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Modal de Disparo de Teste */}
      <Dialog open={testModalOpen} onOpenChange={setTestModalOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Disparar Automação no Woodesk Engine</DialogTitle>
            <DialogDescription>
              Envie um gatilho de teste para validar a execução do fluxo e dos nós lógicos.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleTriggerTest} className="space-y-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">Inbound Webhook Token / ID do Fluxo</label>
              <Input
                value={testWebhookToken}
                onChange={(e) => setTestWebhookToken(e.target.value)}
                placeholder="Ex: hw_xyz123 ou id_do_fluxo"
                required
              />
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">Telefone do Contato (WhatsApp)</label>
              <Input
                value={testPhone}
                onChange={(e) => setTestPhone(e.target.value)}
                placeholder="Ex: +5511999999999"
              />
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">Mensagem Simulada</label>
              <Input
                value={testMessage}
                onChange={(e) => setTestMessage(e.target.value)}
                placeholder="Ex: Quero saber a filial mais próxima"
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setTestModalOpen(false)}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={triggering}
                className="bg-primary text-primary-foreground hover:bg-primary/90"
              >
                <Play className="mr-2 h-4 w-4" />
                {triggering ? "Disparando..." : "Executar Disparo"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
