import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createAdminClient } from '@/lib/supabase/admin';
import { bridgeUnauthorized } from '@/lib/sms/bridge-auth';
import { recordOwnText } from '@/lib/sms/service';

export const dynamic = 'force-dynamic';
const schema = z.object({ phone: z.string().max(40), body: z.string().max(4000), guid: z.string().min(1).max(200), sentAt: z.string().max(40).optional() });

/**
 * A text sent by hand from the Mac's Messages (or the iPhone on the same Apple ID). Logged on the lead and the
 * automatic texts stop; numbers HomeQuote never texted are ignored and not stored. Safe to repeat: the guid de-duplicates.
 */
export async function POST(request: Request) {
  const denied = bridgeUnauthorized(request);
  if (denied) return denied;
  const body = schema.safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: 'Invalid' }, { status: 400 });
  try { return NextResponse.json(await recordOwnText(createAdminClient(), { phone: body.data.phone, body: body.data.body, guid: body.data.guid, receivedAt: body.data.sentAt })); }
  catch { return NextResponse.json({ error: 'Unavailable' }, { status: 503 }); }
}
