import { safeFetch, SsrfBlockedError } from '@/lib/net/ssrf-guard';

export interface WebsiteSummary {
  url: string;
  title?: string;
  description?: string;
  extractedEmails: string[];
  extractedPhones: string[];
  cleanTextSample: string;
  isAccessible: boolean;
  error?: string;
}

const MAX_BYTES = 512 * 1024;
const TIMEOUT_MS = 5000;

function normalizeTargetUrl(targetUrl: string): string {
  const raw = targetUrl.trim();
  if (!raw) throw new Error('URL vazia.');
  const hasScheme = /^[a-z][a-z0-9+.-]*:/i.test(raw);
  if (hasScheme && !/^https?:\/\//i.test(raw)) {
    throw new Error('Esquema não permitido (use http ou https).');
  }
  try {
    return new URL(hasScheme ? raw : `https://${raw}`).toString();
  } catch {
    throw new Error('URL inválida.');
  }
}

async function readLimitedHtml(res: Response): Promise<string> {
  const declaredLength = Number(res.headers.get('content-length'));
  if (Number.isFinite(declaredLength) && declaredLength > MAX_BYTES) {
    throw new Error(`Resposta excede o limite de ${MAX_BYTES} bytes.`);
  }

  const reader = res.body?.getReader();
  if (!reader) {
    const text = await res.text();
    if (Buffer.byteLength(text, 'utf8') > MAX_BYTES) {
      throw new Error(`Resposta excede o limite de ${MAX_BYTES} bytes.`);
    }
    return text;
  }

  const chunks: Buffer[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      const chunk = Buffer.from(value);
      total += chunk.byteLength;
      if (total > MAX_BYTES) {
        await reader.cancel().catch(() => undefined);
        throw new Error(`Resposta excede o limite de ${MAX_BYTES} bytes.`);
      }
      chunks.push(chunk);
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks).toString('utf8');
}

export async function crawlWebsiteSummary(targetUrl: string): Promise<WebsiteSummary> {
  let displayUrl = targetUrl.trim();

  try {
    const normalized = normalizeTargetUrl(targetUrl);
    displayUrl = normalized;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

    try {
      const res = await safeFetch(normalized, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; WooTechProspectingBot/1.0; +https://wootech.com.br)',
          Accept: 'text/html,application/xhtml+xml',
        },
        signal: controller.signal,
      });

      if (!res.ok) {
        return {
          url: normalized,
          extractedEmails: [],
          extractedPhones: [],
          cleanTextSample: '',
          isAccessible: false,
          error: `HTTP ${res.status}`,
        };
      }

      const html = await readLimitedHtml(res);

      // 1. Extract Title
      const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
      const title = titleMatch ? titleMatch[1].trim() : undefined;

      // 2. Extract Meta Description
      const metaDescMatch = html.match(/<meta\s+name=["']description["']\s+content=["']([^"']+)["']/i);
      const description = metaDescMatch ? metaDescMatch[1].trim() : undefined;

      // 3. Extract Emails
      const emailMatches = html.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g) || [];
      const extractedEmails = Array.from(new Set(emailMatches.map((e) => e.toLowerCase()))).slice(0, 5);

      // 4. Extract Phones (BR format)
      const phoneMatches = html.match(/(?:\(?\d{2}\)?\s*)?(?:9\s*)?\d{4}[-\s]?\d{4}/g) || [];
      const extractedPhones = Array.from(new Set(phoneMatches.map((p) => p.replace(/\s+/g, ' ')))).slice(0, 5);

      // 5. Clean text sample (strip tags, scripts, styles)
      const textWithoutScripts = html
        .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, ' ')
        .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, ' ')
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

      return {
        url: normalized,
        title,
        description,
        extractedEmails,
        extractedPhones,
        cleanTextSample: textWithoutScripts.slice(0, 2000),
        isAccessible: true,
      };
    } finally {
      clearTimeout(timer);
    }
  } catch (err: unknown) {
    const msg = err instanceof SsrfBlockedError
      ? `URL bloqueada pelo guard de SSRF (${err.code}).`
      : err instanceof Error
        ? err.message
        : String(err);
    return {
      url: displayUrl,
      extractedEmails: [],
      extractedPhones: [],
      cleanTextSample: '',
      isAccessible: false,
      error: msg,
    };
  }
}
