import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { getProfile } from '@/lib/auth';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import { activeCall, e164, macCallPass, queueCall } from '@/lib/calls/mac-line.server';
import { videoRoomsEnabled } from '@/lib/video/livekit.server';

/**
 * "Call via Mac" (§7). POST queues a FaceTime Audio call on the owner's Mac and returns the
 * caller's pass into the call's audio room. GET says whether the Mac line is free.
 * Admins only for now.
 */
export const dynamic = 'force-dynamic';

// Admins only for now (Liam, 2026-12-21); widen to callers/setters when the team starts using it.
const CALL_ROLES = new Set(['admin']);

async function staff() {
  const me = await getProfile();
  if (!me || !me.is_active) return { error: NextResponse.json({ error: 'Sign in required' }, { status: 401 }) };
  if (!CALL_ROLES.has(me.role)) return { error: NextResponse.json({ error: 'Not allowed' }, { status: 403 }) };
  return { me };
}

export async function GET() {
  const { me, error } = await staff();
  if (error) return error;
  const call = await activeCall(createAdminClient());
  return NextResponse.json({
    enabled: videoRoomsEnabled(),
    busy: Boolean(call),
    mine: call ? call.requested_by === me.id : false,
    call: call && call.requested_by === me.id ? call : null,
  });
}

const bodySchema = z.object({
  prospectId: z.string().uuid().optional().nullable(),
  phone: z.string().max(40).optional().nullable(),
});

export async function POST(request: NextRequest) {
  const { me, error } = await staff();
  if (error) return error;
  if (!videoRoomsEnabled()) return NextResponse.json({ error: 'Calling through the Mac needs LiveKit, which is not set up.' }, { status: 503 });
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Invalid request' }, { status: 400 });

  let phone = parsed.data.phone ?? null;
  const prospectId = parsed.data.prospectId ?? null;
  if (prospectId) {
    // The caller's own client: RLS decides whether they may see (and so call) this prospect.
    const supabase = await createClient();
    const { data: prospect } = await supabase.from('contractor_prospects').select('id, phone, do_not_call_at').eq('id', prospectId).maybeSingle();
    if (!prospect) return NextResponse.json({ error: 'Prospect not found' }, { status: 404 });
    if ((prospect as { do_not_call_at: string | null }).do_not_call_at) return NextResponse.json({ error: 'This prospect is on the do-not-call list.' }, { status: 409 });
    phone = phone ?? (prospect as { phone: string | null }).phone;
  } else if (me.role !== 'admin') {
    return NextResponse.json({ error: 'Pick a prospect to call.' }, { status: 400 });
  }
  const to = e164(phone);
  if (!to) return NextResponse.json({ error: 'No usable phone number' }, { status: 400 });

  const admin = createAdminClient();
  const queued = await queueCall(admin, { to, prospectId, requestedBy: me.id });
  if (!queued.ok) return NextResponse.json({ error: 'The Mac is on another call. Try again when it ends.', busy: true }, { status: 409 });
  const pass = await macCallPass(queued.call.id, { identity: `caller-${me.id}`, name: me.full_name ?? 'Caller' });
  return NextResponse.json({ call: queued.call, pass });
}
