export type VoiceProviderId = 'twilio' | 'zenvia' | 'nvoip' | 'vonage' | 'plivo' | 'custom';

export interface CreateVoiceCallInput {
  to: string;
  from: string;
  callbackUrl: string;
  statusCallbackUrl: string;
  recordingCallbackUrl?: string;
  metadata?: Record<string, string>;
}

export interface VoiceCallResult { providerCallId: string; status?: string; raw?: unknown }
export interface VoiceProvider {
  readonly id: VoiceProviderId;
  createCall(input: CreateVoiceCallInput): Promise<VoiceCallResult>;
  hangupCall(providerCallId: string): Promise<void>;
  transferCall(providerCallId: string, destination: string): Promise<void>;
  validateNumber(phone: string): Promise<{ reachable?: boolean; type?: string }>;
}

class ConfiguredHttpVoiceProvider implements VoiceProvider {
  constructor(public readonly id: VoiceProviderId, private readonly baseUrl: string, private readonly token: string) {}
  private async request(path: string, body: unknown) {
    const response = await fetch(`${this.baseUrl.replace(/\/+$/, '')}${path}`, { method: 'POST', headers: { Authorization: `Bearer ${this.token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (!response.ok) throw new Error(`Provedor de voz ${this.id} retornou HTTP ${response.status}.`);
    return response.json().catch(() => ({}));
  }
  async createCall(input: CreateVoiceCallInput): Promise<VoiceCallResult> {
    const data = await this.request('/calls', input) as { id?: string; call_id?: string; status?: string };
    const providerCallId = data.id || data.call_id;
    if (!providerCallId) throw new Error(`Provedor ${this.id} não retornou identificador da chamada.`);
    return { providerCallId, status: data.status, raw: data };
  }
  async hangupCall(providerCallId: string) { await this.request(`/calls/${encodeURIComponent(providerCallId)}/hangup`, {}); }
  async transferCall(providerCallId: string, destination: string) { await this.request(`/calls/${encodeURIComponent(providerCallId)}/transfer`, { destination }); }
  async validateNumber() { return {}; }
}

export function createVoiceProvider(id: VoiceProviderId, config: { baseUrl?: string; token?: string }): VoiceProvider {
  if (!config.baseUrl || !config.token) throw new Error(`Credenciais do provedor ${id} não configuradas.`);
  return new ConfiguredHttpVoiceProvider(id, config.baseUrl, config.token);
}
