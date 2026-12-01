import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { getProfile } from '@/lib/auth';
import { runRefresh, MAX_PER_CALLER, type ProgressEvent } from '@/lib/prospecting/run';
import { MARKETS } from '@/lib/prospecting/catalog';

/**
 * POST /api/calls/refresh — "Find New Prospects".
 *
 * Streams newline-delimited JSON progress events while the run works, then a
 * final `done` / `not_configured` / `error` event. Admin only: the handler
 * checks the profile itself, and every write inside goes through the user's
 * RLS-scoped client, so a non-admin gets 403 here and would be refused by
 * the database anyway.
 */
export const dynamic = 'force-dynamic';
// Searching stops at SEARCH_BUDGET_MS (230 s) so saving always fits inside this.
export const maxDuration = 300;

const bodySchema = z.object({
  nicheSlug: z.string().min(1),
  customNiche: z.string().max(80).optional().nullable(),
  callerIds: z.array(z.string().uuid()).min(1).max(10),
  perCaller: z.number().int().min(1).max(MAX_PER_CALLER),
  sources: z.array(z.enum(['google_places', 'yelp'])).max(5).optional(),
  markets: z.array(z.enum(MARKETS.map((m) => m.slug) as [string, ...string[]])).max(MARKETS.length).optional(),
});

export async function POST(request: NextRequest) {
  const me = await getProfile();
  if (!me || !me.is_active) return NextResponse.json({ error: 'Sign in required' }, { status: 401 });
  if (me.role !== 'admin') return NextResponse.json({ error: 'Admin only' }, { status: 403 });

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.errors[0]?.message ?? 'Invalid request' }, { status: 400 });
  }

  const supabase = await createClient();
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const emit = (e: ProgressEvent) => {
        controller.enqueue(encoder.encode(`${JSON.stringify(e)}\n`));
      };
      try {
        await runRefresh(supabase, me, parsed.data, emit);
      } catch (e) {
        emit({ type: 'error', message: (e as Error).message });
      } finally {
        controller.close();
      }
    },
    cancel() {
      /* client went away; the run row keeps whatever was written */
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'application/x-ndjson; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Accel-Buffering': 'no',
    },
  });
}
