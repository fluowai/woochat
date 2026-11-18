import { NextRequest } from 'next/server';
import { getWaCallsBaseUrl } from '@/lib/calls/wacalls-events';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * GET /api/woocalls/events
 * Streams real-time Server-Sent Events (SSE) from the isolated WaCalls engine
 * to the browser client (for instant QR code updates, call state, and pairing events).
 */
export async function GET(req: NextRequest) {
  const baseUrl = getWaCallsBaseUrl();
  const clientId = req.nextUrl.searchParams.get('clientId') || `crm-browser-${Date.now()}`;

  try {
    const upstream = await fetch(`${baseUrl}/api/events?clientId=${encodeURIComponent(clientId)}`, {
      headers: { Accept: 'text/event-stream' },
      cache: 'no-store',
    });

    if (!upstream.ok || !upstream.body) {
      return new Response(JSON.stringify({ error: 'WaCalls events unavailable' }), {
        status: 502,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    return new Response(upstream.body, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
      },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: 'Failed to connect to WaCalls event stream' }), {
      status: 502,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}

