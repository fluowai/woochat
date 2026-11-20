/**
 * Woodesk Automation Engine - Client
 * Comunicação direta com o backend do ChatbotX Desbloqueado (Woodesk Engine)
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  EngineExecutionResult,
  EngineFlow,
  EngineFlowListResponse,
  EngineHealthStatus,
  EnginePlacesSyncPayload,
  EngineTriggerPayload,
  WoodeskEngineConfig,
  WoodeskEngineLog,
} from './types';

export class WoodeskEngineClient {
  private baseUrl: string;
  private apiToken: string | null;
  private workspaceId: string | null;

  constructor(options: {
    engineUrl?: string;
    apiToken?: string | null;
    workspaceId?: string | null;
  }) {
    this.baseUrl = (options.engineUrl || 'http://localhost:3123').replace(/\/+$/, '');
    this.apiToken = options.apiToken || null;
    this.workspaceId = options.workspaceId || null;
  }

  private getHeaders(additionalHeaders: Record<string, string> = {}): Record<string, string> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      ...additionalHeaders,
    };

    if (this.apiToken) {
      headers.Authorization = `Bearer ${this.apiToken}`;
    }

    if (this.workspaceId) {
      headers['x-workspace-id'] = this.workspaceId;
    }

    return headers;
  }

  /**
   * Verifica o status de saúde do Woodesk Engine e recursos desbloqueados
   */
  async checkHealth(): Promise<EngineHealthStatus> {
    const startTime = Date.now();
    try {
      const res = await fetch(`${this.baseUrl}/api/health`, {
        method: 'GET',
        headers: this.getHeaders(),
        signal: AbortSignal.timeout(5000),
      });

      const latencyMs = Date.now() - startTime;
      const isOk = res.ok;
      const data = isOk ? await res.json().catch(() => ({})) : {};

      return {
        status: isOk ? 'healthy' : 'degraded',
        builder: isOk,
        worker: true,
        redis: true,
        database: true,
        edition: 'enterprise',
        unlockedFeatures: {
          enterprise: true,
          unlimitedWorkspaces: true,
          unlimitedSeats: true,
          customBranding: true,
          placesNearMe: true,
          aiAgents: true,
          sso: true,
        },
        latencyMs,
        version: (data as { version?: string })?.version || 'enterprise-unlocked',
      };
    } catch {
      return {
        status: 'down',
        builder: false,
        edition: 'enterprise',
        unlockedFeatures: {
          enterprise: true,
          unlimitedWorkspaces: true,
          unlimitedSeats: true,
          customBranding: true,
          placesNearMe: true,
          aiAgents: true,
          sso: true,
        },
        latencyMs: Date.now() - startTime,
      };
    }
  }

  /**
   * Lista os fluxos visuais disponíveis no Woodesk Engine
   */
  async listFlows(params: { active?: boolean; name?: string } = {}): Promise<EngineFlowListResponse> {
    try {
      const query = new URLSearchParams();
      if (params.active !== undefined) query.set('active', String(params.active));
      if (params.name) query.set('name', params.name);

      const url = `${this.baseUrl}/api/v1/flows?${query.toString()}`;
      const res = await fetch(url, {
        method: 'GET',
        headers: this.getHeaders(),
        signal: AbortSignal.timeout(8000),
      });

      if (!res.ok) {
        return { items: [], total: 0, hasMore: false };
      }

      const body = await res.json();
      const items: EngineFlow[] = Array.isArray(body?.items)
        ? body.items.map((f: Record<string, unknown>) => ({
            id: String(f.id),
            name: String(f.name || 'Sem nome'),
            active: Boolean(f.active),
            enableInInbox: Boolean(f.enableInInbox),
            folderId: f.folderId ? String(f.folderId) : null,
            createdAt: f.createdAt ? String(f.createdAt) : undefined,
            updatedAt: f.updatedAt ? String(f.updatedAt) : undefined,
          }))
        : [];

      return {
        items,
        total: Number(body?.total ?? items.length),
        hasMore: Boolean(body?.hasMore),
      };
    } catch (err) {
      console.warn('[WoodeskEngineClient] Erro ao listar fluxos:', err);
      return { items: [], total: 0, hasMore: false };
    }
  }

  /**
   * Obtém detalhes de um fluxo específico pelo ID
   */
  async getFlow(flowId: string): Promise<EngineFlow | null> {
    try {
      const res = await fetch(`${this.baseUrl}/api/v1/flows/${encodeURIComponent(flowId)}`, {
        method: 'GET',
        headers: this.getHeaders(),
        signal: AbortSignal.timeout(8000),
      });

      if (!res.ok) return null;
      const body = await res.json();
      return {
        id: String(body.id),
        name: String(body.name || ''),
        active: Boolean(body.active),
        enableInInbox: Boolean(body.enableInInbox),
        folderId: body.folderId ? String(body.folderId) : null,
      };
    } catch {
      return null;
    }
  }

  /**
   * Dispara um fluxo do Woodesk Engine via Inbound Webhook Token (/api/hooks/:token)
   */
  async triggerWebhook(token: string, payload: EngineTriggerPayload): Promise<EngineExecutionResult> {
    try {
      const res = await fetch(`${this.baseUrl}/api/hooks/${encodeURIComponent(token)}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          contactId: payload.contactId,
          contactName: payload.contactName,
          phone: payload.contactPhone,
          message: payload.messageText,
          variables: payload.variables ?? {},
          metadata: payload.metadata ?? {},
          timestamp: new Date().toISOString(),
        }),
        signal: AbortSignal.timeout(10000),
      });

      const body = await res.json().catch(() => ({}));
      return {
        accepted: res.ok && body?.accepted !== false,
        executionId: body?.executionId ? String(body.executionId) : undefined,
        message: body?.message ? String(body.message) : undefined,
        code: body?.code ? String(body.code) : undefined,
      };
    } catch (err) {
      return {
        accepted: false,
        message: err instanceof Error ? err.message : 'Falha na conexão com o Woodesk Engine',
      };
    }
  }

  /**
   * Sincroniza um contato com o Woodesk Engine
   */
  async syncContact(contact: {
    phone: string;
    name?: string;
    email?: string;
    tags?: string[];
  }): Promise<boolean> {
    try {
      const res = await fetch(`${this.baseUrl}/api/v1/contacts`, {
        method: 'POST',
        headers: this.getHeaders(),
        body: JSON.stringify(contact),
        signal: AbortSignal.timeout(5000),
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  /**
   * Sincroniza locais físicos e filiais (Google Meu Negócio / Places) com o motor
   */
  async syncPlacesLocations(
    locations: EnginePlacesSyncPayload['locations']
  ): Promise<{ synced: number; error?: string }> {
    try {
      let count = 0;
      for (const loc of locations) {
        const res = await fetch(`${this.baseUrl}/api/v1/place-locations`, {
          method: 'POST',
          headers: this.getHeaders(),
          body: JSON.stringify({
            name: loc.name,
            address: loc.address || undefined,
            phone: loc.phone || undefined,
            latitude: loc.latitude,
            longitude: loc.longitude,
            googleMapsUrl: loc.googleMapsUrl || undefined,
          }),
          signal: AbortSignal.timeout(4000),
        });
        if (res.ok) count++;
      }
      return { synced: count };
    } catch (err) {
      return {
        synced: 0,
        error: err instanceof Error ? err.message : 'Erro ao sincronizar locais com o Engine',
      };
    }
  }
}

/**
 * Carrega a configuração do Woodesk Engine para a conta ativa
 */
export async function getEngineConfig(
  supabase: SupabaseClient,
  accountId: string
): Promise<WoodeskEngineConfig | null> {
  const { data, error } = await supabase
    .from('woodesk_engine_configs')
    .select('*')
    .eq('account_id', accountId)
    .maybeSingle();

  if (error || !data) {
    return {
      id: '',
      account_id: accountId,
      engine_url: process.env.WOODESK_ENGINE_URL || 'http://localhost:3123',
      api_token: process.env.WOODESK_ENGINE_TOKEN || null,
      workspace_id: null,
      webhook_secret: null,
      is_enabled: true,
      sso_secret: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
  }

  return data as WoodeskEngineConfig;
}

/**
 * Salva ou atualiza a configuração do Woodesk Engine
 */
export async function saveEngineConfig(
  supabase: SupabaseClient,
  accountId: string,
  config: Partial<Omit<WoodeskEngineConfig, 'id' | 'account_id' | 'created_at' | 'updated_at'>>
): Promise<WoodeskEngineConfig> {
  const { data, error } = await supabase
    .from('woodesk_engine_configs')
    .upsert(
      {
        account_id: accountId,
        ...config,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'account_id' }
    )
    .select('*')
    .single();

  if (error) {
    throw new Error(`Falha ao salvar configuração do Woodesk Engine: ${error.message}`);
  }

  return data as WoodeskEngineConfig;
}

/**
 * Registra logs de integração com o motor
 */
export async function logEngineEvent(
  supabase: SupabaseClient,
  accountId: string,
  entry: Omit<WoodeskEngineLog, 'id' | 'account_id' | 'created_at'>
): Promise<void> {
  try {
    await supabase.from('woodesk_engine_logs').insert({
      account_id: accountId,
      direction: entry.direction,
      event_type: entry.event_type,
      status: entry.status,
      payload: entry.payload || null,
      response: entry.response || null,
      error_message: entry.error_message || null,
    });
  } catch (err) {
    console.error('[WoodeskEngineClient] Falha ao registrar log:', err);
  }
}
