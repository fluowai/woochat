// ============================================================
// Audio Transcription Engine (Whisper STT / Voicebox Inspired)
//
// Automatically transcribes inbound WhatsApp audio messages / voice
// notes into text. Supports OpenAI Whisper API, Groq Whisper (ultra-fast),
// or a self-hosted Whisper / Voicebox endpoint.
// ============================================================

export interface TranscriptionResult {
  text: string;
  language?: string;
  durationSeconds?: number;
}

/**
 * Transcribes an audio file or stream to text.
 * Falls back gracefully if services are unavailable without breaking inbound webhooks.
 */
export async function transcribeAudio(
  audioBuffer: Buffer,
  fileName: string = 'audio.ogg',
  mimeType: string = 'audio/ogg'
): Promise<TranscriptionResult | null> {
  // 1. Check for Groq API (preferred for ultra-fast, low-cost Whisper-large-v3)
  const groqApiKey = process.env.GROQ_API_KEY;
  if (groqApiKey) {
    try {
      const formData = new FormData();
      const blob = new Blob([new Uint8Array(audioBuffer)], { type: mimeType });
      formData.append('file', blob, fileName);
      formData.append('model', 'whisper-large-v3');
      formData.append('language', 'pt');
      formData.append('response_format', 'json');

      const res = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${groqApiKey}`,
        },
        body: formData,
      });

      if (res.ok) {
        const data = await res.json();
        if (data.text) {
          return { text: data.text.trim(), language: 'pt' };
        }
      }
    } catch (err) {
      console.warn('[transcribeAudio] Groq Whisper failed, trying fallback:', err);
    }
  }

  // 2. Check for OpenAI Whisper API
  const openaiApiKey = process.env.OPENAI_API_KEY;
  if (openaiApiKey) {
    try {
      const formData = new FormData();
      const blob = new Blob([new Uint8Array(audioBuffer)], { type: mimeType });
      formData.append('file', blob, fileName);
      formData.append('model', 'whisper-1');
      formData.append('language', 'pt');

      const res = await fetch('https://api.openai.com/v1/audio/transcriptions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${openaiApiKey}`,
        },
        body: formData,
      });

      if (res.ok) {
        const data = await res.json();
        if (data.text) {
          return { text: data.text.trim(), language: 'pt' };
        }
      }
    } catch (err) {
      console.warn('[transcribeAudio] OpenAI Whisper failed, trying fallback:', err);
    }
  }

  // 3. Check for Self-Hosted Whisper / Voicebox HTTP Endpoint
  const localWhisperUrl =
    process.env.VOICEBOX_STT_URL ||
    process.env.VOICEBOX_BASE_URL ||
    process.env.WHISPER_API_URL;
  if (localWhisperUrl) {
    try {
      const formData = new FormData();
      const blob = new Blob([new Uint8Array(audioBuffer)], { type: mimeType });
      formData.append('file', blob, fileName);

      const res = await fetch(`${localWhisperUrl.replace(/\/+$/, '')}/transcribe`, {
        method: 'POST',
        body: formData,
      });

      if (res.ok) {
        const data = await res.json();
        if (data.text) {
          return { text: data.text.trim(), language: data.language || 'pt' };
        }
      }
    } catch (err) {
      console.warn('[transcribeAudio] Local Whisper endpoint failed:', err);
    }
  }

  return null;
}
