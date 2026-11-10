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

const MAX_BYTES = 512 * 1024; // 512 KB

export async function crawlWebsiteSummary(targetUrl: string): Promise<WebsiteSummary> {
  let normalized = targetUrl.trim();
  if (!normalized.startsWith('http://') && !normalized.startsWith('https://')) {
    normalized = `https://${normalized}`;
  }

  try {
    const res = await fetch(normalized, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; WooTechProspectingBot/1.0; +https://wootech.com.br)',
        Accept: 'text/html,application/xhtml+xml',
      },
      signal: AbortSignal.timeout(5000),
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

    const html = await res.text();
    const truncatedHtml = html.slice(0, MAX_BYTES);

    // 1. Extract Title
    const titleMatch = truncatedHtml.match(/<title[^>]*>([^<]+)<\/title>/i);
    const title = titleMatch ? titleMatch[1].trim() : undefined;

    // 2. Extract Meta Description
    const metaDescMatch = truncatedHtml.match(/<meta\s+name=["']description["']\s+content=["']([^"']+)["']/i);
    const description = metaDescMatch ? metaDescMatch[1].trim() : undefined;

    // 3. Extract Emails
    const emailMatches = truncatedHtml.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g) || [];
    const extractedEmails = Array.from(new Set(emailMatches.map((e) => e.toLowerCase()))).slice(0, 5);

    // 4. Extract Phones (BR format)
    const phoneMatches = truncatedHtml.match(/(?:\(?\d{2}\)?\s*)?(?:9\s*)?\d{4}[-\s]?\d{4}/g) || [];
    const extractedPhones = Array.from(new Set(phoneMatches.map((p) => p.replace(/\s+/g, ' ')))).slice(0, 5);

    // 5. Clean text sample (strip tags, scripts, styles)
    const textWithoutScripts = truncatedHtml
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
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      url: normalized,
      extractedEmails: [],
      extractedPhones: [],
      cleanTextSample: '',
      isAccessible: false,
      error: msg,
    };
  }
}
