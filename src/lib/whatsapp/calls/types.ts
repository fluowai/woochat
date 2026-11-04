// ============================================================
// WhatsApp VoIP Call Types (WaCalls / WebRTC Inspired)
// ============================================================

export type CallStatus =
  | 'idle'
  | 'initiating'
  | 'ringing'
  | 'in_progress'
  | 'ended'
  | 'declined'
  | 'failed';

export type CallDirection = 'inbound' | 'outbound';

export interface WhatsAppCall {
  id: string;
  contactId?: string;
  contactName: string;
  contactPhone: string;
  direction: CallDirection;
  status: CallStatus;
  startedAt?: string;
  durationSeconds: number;
  isMuted: boolean;
}

export interface CallSignalPayload {
  action: 'initiate' | 'answer' | 'hangup' | 'mute' | 'status';
  callId?: string;
  phone?: string;
  contactName?: string;
  muted?: boolean;
}
