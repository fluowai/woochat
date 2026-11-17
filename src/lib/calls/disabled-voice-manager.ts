/** Voice calls remain disabled until a provider-agnostic voice integration is selected. */
export class DisabledVoiceManager {
  private static instance = new DisabledVoiceManager();

  static getInstance() {
    return DisabledVoiceManager.instance;
  }

  async startCall(_phone?: string, _name?: string): Promise<void> {
    throw new Error('Voice calls are unavailable during the WhatsApp provider transition.');
  }
}
