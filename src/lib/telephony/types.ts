// ============================================================
// Telephony & Softphone Type Contracts (Wootech CRM)
// ============================================================

export type CallStatus =
  | "idle"
  | "initiated"
  | "ringing"
  | "answered"
  | "held"
  | "transferring"
  | "ended"
  | "failed";

export type CallDirection = "inbound" | "outbound";

export type TelephonyProviderType = "sip" | "wacalls" | "meta";

export interface ActiveCall {
  id: string;
  number: string;
  contactName?: string;
  direction: CallDirection;
  provider: TelephonyProviderType;
  status: CallStatus;
  startedAt?: Date;
  answeredAt?: Date;
  durationSeconds: number;
  isMuted: boolean;
  isHeld: boolean;
  recordingEnabled: boolean;
}

export interface TelephonyCapabilities {
  canCall: boolean;
  canHold: boolean;
  canTransfer: boolean;
  canConference: boolean;
  canRecord: boolean;
  canStreamAudio: boolean;
}
