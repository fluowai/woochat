// ============================================================
// Voicebox Engine Client (Local AI Voice Studio / Whisper STT / TTS)
//
// Communicates with the self-hosted Voicebox REST API
// (https://github.com/jamiepine/voicebox) for zero-shot voice
// cloning, humanized speech synthesis, and audio transcription.
// ============================================================

export interface VoiceProfile {
  id: string;
  name: string;
  description: string;
  gender: 'male' | 'female' | 'neutral';
  isCloned?: boolean;
}

export const DEFAULT_VOICE_PROFILES: VoiceProfile[] = [
  {
    id: 'wootech-consultant-pt',
    name: 'Wootech Consultor (Masculino)',
    description: 'Voz comercial firme, amigável e persuasiva.',
    gender: 'male',
  },
  {
    id: 'wootech-specialist-pt',
    name: 'Wootech Especialista (Feminino)',
    description: 'Voz clara, acolhedora e com alta naturalidade.',
    gender: 'female',
  },
  {
    id: 'cloned-agent-default',
    name: 'Voz Clonada do Corretor',
    description: 'Modelo zero-shot gerado a partir de amostra de áudio.',
    gender: 'neutral',
    isCloned: true,
  },
];

function getBaseUrl(): string {
  const url =
    process.env.VOICEBOX_BASE_URL ||
    process.env.VOICEBOX_TTS_URL ||
    'http://woocrm-voicebox:17493';
  return url.replace(/\/+$/, '');
}

function getApiKey(): string {
  return process.env.VOICEBOX_API_KEY || '';
}

/**
 * Transcribes audio via Voicebox Whisper STT engine or Cloud fallbacks (Groq/OpenAI).
 */
export async function transcribeAudio(mediaUrl: string): Promise<string> {
  const baseUrl = getBaseUrl();
  const apiKey = getApiKey();

  // 1. Try local Voicebox REST API
  try {
    const endpoints = ['/api/stt', '/transcribe', '/captures'];
    for (const ep of endpoints) {
      try {
        const res = await fetch(`${baseUrl}${ep}`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
          },
          body: JSON.stringify({
            audio_url: mediaUrl,
            url: mediaUrl,
            language: 'pt',
            model: 'whisper-large-v3-turbo',
          }),
        });

        if (res.ok) {
          const data = await res.json();
          if (data.text || data.transcript) {
            return (data.text || data.transcript).trim();
          }
        }
      } catch {
        // try next endpoint
      }
    }
  } catch {
    // Local Voicebox unavailable, try cloud fallbacks
  }

  // 2. Fallback to Groq / OpenAI Whisper if mediaUrl is fetchable
  try {
    const groqKey = process.env.GROQ_API_KEY;
    const openaiKey = process.env.OPENAI_API_KEY;

    if (groqKey || openaiKey) {
      const audioRes = await fetch(mediaUrl);
      if (audioRes.ok) {
        const audioBlob = await audioRes.blob();
        const formData = new FormData();
        formData.append('file', audioBlob, 'audio.ogg');
        formData.append('model', groqKey ? 'whisper-large-v3' : 'whisper-1');
        formData.append('language', 'pt');

        const endpoint = groqKey
          ? 'https://api.groq.com/openai/v1/audio/transcriptions'
          : 'https://api.openai.com/v1/audio/transcriptions';

        const token = groqKey || openaiKey;
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
          body: formData,
        });

        if (res.ok) {
          const data = await res.json();
          if (data.text) {
            return data.text.trim();
          }
        }
      }
    }
  } catch (err) {
    console.warn('[voicebox-client] Cloud Whisper fallback error:', err);
  }

  return `[Áudio]: Mensagem de voz recebida.`;
}

/**
 * Synthesizes text to speech with voice cloning (Kokoro / Chatterbox / Qwen3-TTS).
 */
export async function synthesizeSpeech(
  text: string,
  voiceId: string = 'wootech-consultant-pt'
): Promise<{ audioUrl: string; duration: number }> {
  const baseUrl = getBaseUrl();
  const apiKey = getApiKey();

  // Try Voicebox endpoints (/generate and /api/tts)
  const endpoints = ['/generate', '/api/tts', '/synthesize'];
  let lastError: unknown = null;

  for (const ep of endpoints) {
    try {
      const res = await fetch(`${baseUrl}${ep}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
        },
        body: JSON.stringify({
          text,
          voice_id: voiceId,
          profile_id: voiceId,
          format: 'opus', // native WhatsApp voice note codec
          speed: 1.0,
        }),
      });

      if (res.ok) {
        const contentType = res.headers.get('content-type') || '';
        if (contentType.includes('audio/') || contentType.includes('application/octet-stream')) {
          const arrayBuffer = await res.arrayBuffer();
          const base64 = Buffer.from(arrayBuffer).toString('base64');
          const mime = contentType.split(';')[0].trim() || 'audio/ogg';
          return {
            audioUrl: `data:${mime};base64,${base64}`,
            duration: Math.max(3, Math.round(text.split(' ').length * 0.4)),
          };
        }

        const data = await res.json();
        return {
          audioUrl: data.audio_url || data.url || data.audioUrl || '',
          duration: data.duration || Math.max(3, Math.round(text.split(' ').length * 0.4)),
        };
      }
    } catch (err) {
      lastError = err;
    }
  }

  console.warn('[voicebox-client] Voice synthesis error from all endpoints, last error:', lastError);
  throw lastError instanceof Error ? lastError : new Error('Voicebox TTS unavailable');
}
