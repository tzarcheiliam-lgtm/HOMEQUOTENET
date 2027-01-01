import { getCallerFeed } from '@/lib/data/caller-feed';

/**
 * GET /api/calls/stats-feed/public — the same read-only feed as
 * /api/calls/stats-feed/<token>, with no token, for the Claude iPhone widget
 * (a widget's code is readable, so it cannot hold a secret). Owner decision
 * 2026-12-16: the aggregates and callers' first names may be public. It
 * carries no phone numbers, prospect or lead names, addresses, notes or
 * recordings. To close it, delete this route; the token route stays.
 * A static segment, so Next.js matches it before the [token] route.
 */
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET() {
  try {
    const feed = await getCallerFeed();
    return new Response(JSON.stringify(feed), {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'public, max-age=60, s-maxage=60',
        'X-Robots-Tag': 'noindex',
      },
    });
  } catch {
    return Response.json({ error: 'unavailable' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}
