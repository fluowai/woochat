// ============================================================
// Audio Synthesis Engine (TTS / Voice Cloning / Voicebox Inspired)
//
// Converts text responses into natural-sounding speech audio
// formatted for WhatsApp Voice Notes (PTT Opus/Ogg).
// Supports OpenAI TTS, ElevenLabs, or self-hosted Kokoro / Voicebox.
// ============================================================

export interface VoiceSynthesisOptions {
  voice?: string;
  speed?: number;
  format?: 'opus' | 'mp3' | 'aac';
}

export interface VoiceSynthesisResult {
  buffer: Buffer;
  contentType: string;
  format: string;
}

/**
 * Synthesizes text into speech audio.
 */
export async function synthesizeVoice(
  text: string,
  options?: VoiceSynthesisOptions
): Promise<VoiceSynthesisResult | null> {
  const cleanText = text.trim();
  if (!cleanText) return null;

  // 1. Self-hosted Kokoro / Voicebox TTS endpoint
  const voiceboxUrl = process.env.VOICEBOX_TTS_URL || process.env.KOKORO_TTS_URL;
  if (voiceboxUrl) {
    try {
      const res = await fetch(`${voiceboxUrl.replace(/\/+$/, '')}/synthesize`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: cleanText,
          voice: options?.voice || 'pt_female_1',
          speed: options?.speed || 1.0,
          format: options?.format || 'opus',
        }),
      });

      if (res.ok) {
        const arrayBuf = await res.arrayBuffer();
        const contentType = res.headers.get('content-type') || 'audio/ogg; codecs=opus';
        return {
          buffer: Buffer.from(arrayBuf),
          contentType,
          format: options?.format || 'opus',
        };
      }
    } catch (err) {
      console.warn('[synthesizeVoice] Voicebox TTS failed, falling back:', err);
    }
  }

  // 2. OpenAI TTS API
  const openaiApiKey = process.env.OPENAI_API_KEY;
  if (openaiApiKey) {
    try {
      const res = await fetch('https://api.openai.com/v1/audio/speech', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${openaiApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: 'tts-1',
          input: cleanText,
          voice: options?.voice || 'alloy',
          response_format: options?.format || 'opus',
          speed: options?.speed || 1.0,
        }),
      });

      if (res.ok) {
        const arrayBuf = await res.arrayBuffer();
        return {
          buffer: Buffer.from(arrayBuf),
          contentType: 'audio/ogg; codecs=opus',
          format: 'opus',
        };
      }
    } catch (err) {
      console.warn('[synthesizeVoice] OpenAI TTS failed:', err);
    }
  }

  return null;
}
