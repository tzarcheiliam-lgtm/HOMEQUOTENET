import { timingSafeEqual } from 'node:crypto';
import { getCallerFeed } from '@/lib/data/caller-feed';

/**
 * GET /api/calls/stats-feed/<token> — read-only cold-calling stats for a
 * phone widget: today and this week (America/Los_Angeles), per caller (first
 * names only), aggregates only. See lib/calls/caller-feed.ts for definitions.
 *
 * Protection is the unguessable path segment, compared in constant time to
 * the CALLER_STATS_FEED_TOKEN environment variable. Anyone holding the URL can
 * read these counts (no personal data). Wrong token, or no token configured,
 * answers 404 so the route's existence is not confirmed. Rotate by changing the
 * env var and redeploying.
 *
 * Cached 60 s at the edge per URL, so a widget refreshing often costs one
 * database read a minute.
 */
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function tokenMatches(given: string): boolean {
  const expected = process.env.CALLER_STATS_FEED_TOKEN?.trim();
  if (!expected || expected.length < 24) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function GET(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!tokenMatches(token)) {
    return new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } });
  }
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
    // No details: the error text could name tables or columns.
    return Response.json({ error: 'unavailable' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}
