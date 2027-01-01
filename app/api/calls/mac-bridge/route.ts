import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createAdminClient } from '@/lib/supabase/admin';
import { bridgeUnauthorized } from '@/lib/sms/bridge-auth';
import { callsToHangUp, claimCall, macCallPass, moveCall } from '@/lib/calls/mac-line.server';

/**
 * The Mac bridge's side of "Call via Mac" (same token as the SMS bridge).
 *   { op: 'pull' }  → { call: { id, to, pass } | null, hangups: [id] }
 *   { op: 'status', id, status: 'live' | 'ended' | 'failed', error? }
 */
export const dynamic = 'force-dynamic';

const bodySchema = z.discriminatedUnion('op', [
  z.object({ op: z.literal('pull') }),
  z.object({ op: z.literal('status'), id: z.string().uuid(), status: z.enum(['live', 'ended', 'failed']), error: z.string().max(300).optional().nullable() }),
]);

export async function POST(request: Request) {
  const denied = bridgeUnauthorized(request);
  if (denied) return denied;
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  try {
    const admin = createAdminClient();
    if (parsed.data.op === 'status') {
      const call = await moveCall(admin, parsed.data.id, parsed.data.status, parsed.data.error);
      return NextResponse.json({ ok: Boolean(call) });
    }
    const hangups = await callsToHangUp(admin);
    const call = await claimCall(admin);
    if (!call) return NextResponse.json({ call: null, hangups });
    const pass = await macCallPass(call.id, { identity: `line-${call.id.slice(0, 8)}`, name: 'Mac phone line', line: true });
    if (!pass) {
      await moveCall(admin, call.id, 'failed', 'LiveKit is not set up.');
      return NextResponse.json({ call: null, hangups });
    }
    return NextResponse.json({ call: { id: call.id, to: call.to_number, pass }, hangups });
  } catch {
    return NextResponse.json({ error: 'Unavailable' }, { status: 503 });
  }
}
