import { afterEach, describe, expect, it, vi } from 'vitest';
import { crawlWebsiteSummary } from './site-crawler';

vi.mock('node:dns/promises', () => ({
  lookup: vi.fn(async () => [{ address: '93.184.216.34', family: 4 }]),
}));

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('crawlWebsiteSummary', () => {
  it('bloqueia IPs privados e metadados sem fazer fetch', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const res = await crawlWebsiteSummary('http://169.254.169.254/latest/meta-data');
    expect(res.isAccessible).toBe(false);
    expect(res.error).toMatch(/SSRF|bloqueada/i);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('bloqueia esquemas não-http(s)', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const res = await crawlWebsiteSummary('file:///etc/passwd');
    expect(res.isAccessible).toBe(false);
    expect(res.error).toMatch(/Esquema não permitido/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rejeita content-length acima do limite antes de ler o corpo', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response('', {
        status: 200,
        headers: { 'content-length': String(600 * 1024) },
      })
    );
    vi.stubGlobal('fetch', fetchMock);

    const res = await crawlWebsiteSummary('https://93.184.216.34/');
    expect(res.isAccessible).toBe(false);
    expect(res.error).toMatch(/excede o limite/);
  });

  it('interrompe o stream quando o corpo excede 512 KB', async () => {
    const chunk = new Uint8Array(300 * 1024).fill(65);
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(chunk);
        controller.enqueue(chunk);
        controller.enqueue(chunk);
        controller.close();
      },
    });
    const fetchMock = vi.fn().mockResolvedValue(new Response(body, { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const res = await crawlWebsiteSummary('https://93.184.216.34/');
    expect(res.isAccessible).toBe(false);
    expect(res.error).toMatch(/excede o limite/);
  });
});
